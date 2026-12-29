import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import {
	apply,
	check,
	type Command,
	type Garage,
	type Person,
	type Vehicle,
} from "./model";
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
if (process.env.VERCEL) attachDatabasePool(pool);
export const db = drizzle(pool);
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function cars(tx: Tx, user: Person, id?: string) {
	const rows = await tx.execute(sql`
select v.id,v.name,v.registration_number registration,v.make,v.model,v.year,v.vehicle_type kind,v.fuel_type fuel,v.revision,
case when v.owner_id=${user.id} then 'Owner' else m.role end role,
case when v.owner_id=${user.id} then coalesce((select json_agg(json_build_object('id',id,'email',invited_email,'role',role,'status',status)) from vehicle_members where vehicle_id=v.id),'[]') else '[]' end members,
coalesce((select json_agg(json_strip_nulls(json_build_object('id',id,'type',type,'custom',coalesce(custom_name,''),'expiry',expires_on,'renewed',renewed_on,'ref',reference_number,'cost',coalesce(cost::text,''),'notes',notes,'old',superseded_at is not null)) order by created_at desc) from vehicle_documents where vehicle_id=v.id),'[]') docs,
coalesce((select json_agg(json_strip_nulls(json_build_object('id',id,'date',reading_date,'km',odometer_km,'link',service_id)) order by reading_date desc,odometer_km desc) from odometer_readings where vehicle_id=v.id),'[]') readings,
coalesce((select json_agg(json_strip_nulls(json_build_object('id',id,'date',due_date,'km',due_odometer_km,'link',last_service_id,'name',name))) from maintenance_schedules where vehicle_id=v.id),'[]') targets,
coalesce((select json_agg(json_build_object('id',s.id,'date',service_date,'garage',garage,'cost',coalesce(cost::text,''),'notes',notes,'items',(select json_agg(json_build_object('name',name,'notes',notes) order by position) from service_items where service_id=s.id)) order by service_date desc,s.created_at desc) from service_records s where s.vehicle_id=v.id),'[]') services
from vehicles v left join vehicle_members m on m.vehicle_id=v.id and m.user_id=${user.id} and m.status='Accepted'
where (v.owner_id=${user.id} or m.id is not null) ${id ? sql`and v.id=${id}` : sql``} order by v.created_at desc`);
	return rows.rows as Vehicle[];
}
export async function load(user: Person): Promise<Garage> {
	return db.transaction(async (tx) => ({
		user,
		cars: await cars(tx, user),
		invites: (
			await tx.execute(
				sql`select m.id,m.role,v.name,v.id vehicle from vehicle_members m join vehicles v on v.id=m.vehicle_id where m.user_id is null and m.invited_email=${user.email.toLowerCase()}`,
			)
		).rows as Garage["invites"],
	}));
}
export async function save(user: Person, c: Command) {
	await db.transaction(async (tx) => {
		const { vehicle: id, action: a, key } = c;
		const run = (query: ReturnType<typeof sql>) => tx.execute(query);
		const receipt = await run(
			sql`insert into sync_receipts(id,actor) values(${key},${user.id}) on conflict do nothing returning id`,
		);
		if (!receipt.rowCount) {
			check(
				(
					await run(
						sql`select id from sync_receipts where id=${key} and actor=${user.id}`,
					)
				).rowCount,
			);
			return;
		}
		if (a.op !== "add")
			await run(sql`select id from vehicles where id=${id} for update`);
		if (a.op === "accept") {
			check(
				(
					await run(
						sql`update vehicle_members set user_id=${user.id},status='Accepted' where id=${a.id} and vehicle_id=${id} and user_id is null and invited_email=${user.email.toLowerCase()}`,
					)
				).rowCount,
				"Invitation unavailable",
			);
			return;
		}
		const g: Garage = {
			user,
			cars: a.op === "add" ? [] : await cars(tx, user, id),
			invites: [],
		};
		const before = structuredClone(g.cars[0]);
		apply(g, c);
		const v = g.cars[0];
		if (a.op === "delete") {
			await run(sql`delete from vehicles where id=${id}`);
			return;
		}
		if (a.op === "add")
			await run(
				sql`insert into vehicles(id,owner_id,name,registration_number,make,model,year,vehicle_type,fuel_type) values(${id},${user.id},${v.name},${v.registration},${v.make},${v.model},${v.year ?? null},${v.kind},${v.fuel})`,
			);
		else
			await run(
				sql`update vehicles set revision=revision+1,name=${v.name},registration_number=${v.registration},make=${v.make},model=${v.model},year=${v.year ?? null},vehicle_type=${v.kind},fuel_type=${v.fuel} where id=${id}`,
			);
		if (a.op === "invite") {
			check(
				user.email.toLowerCase() !== a.email,
				"You already own this vehicle",
			);
			await run(
				sql`insert into vehicle_members(id,vehicle_id,invited_email,role,status) values(${key},${id},${a.email},${a.role},'Pending')`,
			);
		}
		if (a.op === "role" || a.op === "revoke") {
			check(v.members.some((m) => m.id === a.id));
			await run(
				a.op === "role"
					? sql`update vehicle_members set role=${a.role} where id=${a.id} and vehicle_id=${id}`
					: sql`delete from vehicle_members where id=${a.id} and vehicle_id=${id}`,
			);
		}
		if (a.op === "remove")
			await run(
				sql`delete from maintenance_schedules where id=${a.id} and vehicle_id=${id}`,
			);
		if (a.op === "doc" || a.op === "add") {
			for (const d of [...v.docs].reverse()) {
				const old = before?.docs.find((x) => x.id === d.id);
				if (old && old.old !== d.old)
					await run(
						sql`update vehicle_documents set superseded_at=now() where vehicle_id=${id} and id=${d.id}`,
					);
				else if (!old)
					await run(
						sql`insert into vehicle_documents(id,vehicle_id,type,custom_name,expires_on,renewed_on,reference_number,cost,notes) values(${d.id},${id},${d.type},${d.custom},${d.expiry},${d.renewed ?? null},${d.ref},${d.cost || null},${d.notes})`,
					);
				else if (a.op === "doc" && a.id === d.id)
					await run(
						sql`update vehicle_documents set type=${d.type},custom_name=${d.custom},expires_on=${d.expiry},renewed_on=${d.renewed ?? null},reference_number=${d.ref},cost=${d.cost || null},notes=${d.notes} where vehicle_id=${id} and id=${d.id}`,
					);
			}
		}
		if (a.op === "service") {
			const s = v.services.find((x) => x.id === (a.id || key))!;
			if (a.id) {
				await run(
					sql`update service_records set service_date=${s.date},garage=${s.garage},cost=${s.cost || null},notes=${s.notes} where vehicle_id=${id} and id=${s.id}`,
				);
				await run(sql`delete from service_items where service_id=${s.id}`);
			} else
				await run(
					sql`insert into service_records(id,vehicle_id,service_date,garage,cost,notes,created_by) values(${s.id},${id},${s.date},${s.garage},${s.cost || null},${s.notes},${user.id})`,
				);
			await run(
				sql`insert into service_items(service_id,name,notes,position) values ${sql.join(
					s.items.map(
						(item, i) => sql`(${s.id},${item.name},${item.notes},${i})`,
					),
					sql`,`,
				)}`,
			);
		}
		for (const r of v.readings) {
			const old = before?.readings.find((x) => x.id === r.id);
			if (!old)
				await run(
					sql`insert into odometer_readings(id,vehicle_id,reading_date,odometer_km,service_id,recorded_by) values(${r.id},${id},${r.date},${r.km},${r.link ?? null},${user.id})`,
				);
			else if (old.date !== r.date || old.km !== r.km)
				await run(
					sql`update odometer_readings set reading_date=${r.date},odometer_km=${r.km} where id=${r.id} and vehicle_id=${id}`,
				);
		}
		for (const t of v.targets) {
			const old = before?.targets.find((x) => x.id === t.id);
			if (!old)
				await run(
					sql`insert into maintenance_schedules(id,vehicle_id,name,due_date,due_odometer_km,last_service_id) values(${t.id},${id},${t.name},${t.date ?? null},${t.km ?? null},${t.link ?? null})`,
				);
			else if (JSON.stringify(t) !== JSON.stringify(old))
				await run(
					sql`update maintenance_schedules set name=${t.name},due_date=${t.date ?? null},due_odometer_km=${t.km ?? null},last_service_id=${t.link ?? null} where vehicle_id=${id} and id=${t.id}`,
				);
		}
	});
}
