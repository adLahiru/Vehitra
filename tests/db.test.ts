import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, load, save } from "../lib/db";
import { command, latest, alerts } from "../lib/model";
const uuid = () => crypto.randomUUID();
it("persists history, protects membership and rolls back failed writes", async () => {
	if (!process.env.DATABASE_URL?.includes("localhost"))
		throw Error("Use a local test database");
	const [owner, other, stranger] = ["one", "two", "three"].map((name) => ({
		name,
		id: uuid(),
		email: uuid() + "@example.org",
	}));
	for (const u of [owner, other, stranger])
		await db.execute(sql`insert into neon_auth."user"(id) values(${u.id})`);
	const a = uuid(),
		b = uuid();
	const car = async (id = a) =>
		(await load(owner)).cars.find((x) => x.id === id)!;
	async function send(action: unknown, vehicle = a, u = owner, key = uuid()) {
		const revision = (await car(vehicle))?.revision || 0;
		await save(u, command.parse({ vehicle, revision, key, action }));
	}
	for (const id of [a, b])
		await send(
			{
				op: "add",
				date: "2025-01-01",
				km: 500,
				profile: { name: id, registration: id },
				dates: [null, "2025-02-01"],
			},
			id,
		);
	await send({ op: "doc", doc: { type: "Insurance", expiry: "2030-01-01" } });
	expect((await car()).docs).toHaveLength(2);
	expect(alerts(await car()).find((x) => x.doc)?.date).toBe("2030-01-01");
	expect((await car(b)).docs).toHaveLength(1);
	await expect(
		send({
			op: "doc",
			id: (await car(b)).docs[0].id,
			doc: { type: "Insurance", expiry: "2028-01-01" },
		}),
	).rejects.toThrow();
	const service = {
		date: "2025-05-01",
		km: 900,
		items: [{ name: "Custom repair" }],
		targets: [{ name: "Oil", km: 2000 }],
	};
	await send({ op: "service", service });
	const id = (await car()).services[0].id;
	await send({
		op: "service",
		id,
		service: { ...service, km: 950, targets: [] },
	});
	await send({
		op: "service",
		service: { ...service, date: "2025-02-01", km: 600, targets: [] },
	});
	const v = await car();
	expect(latest(v).km).toBe(950);
	expect(v.readings).toHaveLength(3);
	expect(v.targets[0].km).toBe(2000);
	await expect(
		send({
			op: "service",
			service: {
				...service,
				km: 1000,
				targets: [{ id: uuid(), name: "Other", km: 20 }],
			},
		}),
	).rejects.toThrow();
	expect((await car()).services).toHaveLength(2);
	await send({ op: "invite", email: other.email, role: "Viewer" });
	const invite = (await load(other)).invites[0];
	const accept = { op: "accept", id: invite.id };
	await expect(send(accept, a, stranger)).rejects.toThrow();
	await send(accept, a, other);
	expect((await load(other)).cars[0].members).toEqual([]);
	const read = { op: "read", km: 1100, date: "2025-06-01" };
	await expect(send(read, a, other)).rejects.toThrow();
	await send({ op: "role", id: invite.id, role: "Editor" });
	const key = uuid();
	await send(read, a, other, key);
	await send(read, a, other, key);
	expect((await car()).readings).toHaveLength(4);
	await expect(send({ op: "delete" }, a, other)).rejects.toThrow();
	await send({ op: "revoke", id: invite.id });
	await expect(send(read, a, other)).rejects.toThrow();
	expect((await load(other)).cars).toHaveLength(0);
	await send({ op: "delete" });
	expect((await load(owner)).cars).toHaveLength(1);
});
