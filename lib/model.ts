import { z } from "zod";
export const title = process.env.NEXT_PUBLIC_APP_NAME || "Vehitra";
export const today = () =>
	new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo" }).format(
		new Date(),
	);
export const standard = ["Revenue licence", "Insurance"] as const;
export const types = [...standard, "Emission certificate", "Custom"] as const;
export const tasks = [
	"Engine oil",
	"Oil filter",
	"Air filter",
	"Coolant",
	"Transmission oil",
	"Brake fluid",
	"Brake pads",
	"Tyres",
	"Wheel alignment",
	"Battery",
	"Spark plugs",
];
const id = z.uuid(),
	name = z.string().trim().min(1).max(100),
	optional = z.string().trim().max(500).default(""),
	date = z.iso.date(),
	past = date.refine((d) => d <= today(), "Choose today or an earlier date"),
	km = z.number().int().min(0).max(2147483647),
	cost = z
		.string()
		.regex(/^([0-9]{1,10}(\.[0-9]{1,2})?)?$/)
		.default(""),
	role = z.enum(["Editor", "Viewer"]);
const profile = z.object({
	name,
	registration: name.regex(/[\p{L}\d]/u),
	make: optional,
	model: optional,
	year: z.number().int().min(1886).max(2100).optional(),
	kind: optional,
	fuel: optional,
});
const target = z
	.object({ name, date: date.optional(), km: km.optional(), id: id.optional() })
	.refine((t) => t.date || t.km != null, "Add a date or mileage target");
const document = z
	.object({
		type: z.enum(types),
		custom: optional,
		expiry: date,
		renewed: date.optional(),
		ref: optional,
		cost,
		notes: optional,
	})
	.refine((d) => d.type !== "Custom" || d.custom, "Name the document");
const item = z.object({ name, notes: optional });
const service = z.object({
	date: past,
	km,
	garage: optional,
	cost,
	notes: optional,
	items: z.array(item).min(1).max(75),
	targets: z.array(target).max(75),
});
export const command = z.object({
	key: id,
	vehicle: id,
	revision: z.number().int().nonnegative(),
	action: z.discriminatedUnion("op", [
		z.object({
			op: z.literal("add"),
			profile,
			km: km.optional(),
			dates: z.array(date.nullable()).max(3),
			date: past,
		}),
		z.object({ op: z.literal("edit"), profile }),
		z.object({ op: z.literal("read"), id: id.optional(), km, date: past }),
		z.object({ op: z.literal("doc"), id: id.optional(), doc: document }),
		z.object({ op: z.literal("service"), id: id.optional(), service }),
		z.object({ op: z.literal("schedule"), target }),
		z.object({ op: z.literal("remove"), id }),
		z.object({ op: z.literal("invite"), email: z.email().toLowerCase(), role }),
		z.object({ op: z.literal("role"), id, role }),
		z.object({ op: z.literal("revoke"), id }),
		z.object({ op: z.literal("accept"), id }),
		z.object({ op: z.literal("delete") }),
	]),
});
export type Command = z.infer<typeof command>;
export type Action = Command["action"];
export type Person = { id: string; name: string; email: string };
export type Target = z.infer<typeof target> & { id: string; link?: string };
export type Doc = z.infer<typeof document> & { id: string; old?: boolean };
export type Service = Omit<z.infer<typeof service>, "targets" | "km"> & {
	id: string;
};
export type Vehicle = z.infer<typeof profile> & {
	id: string;
	revision: number;
	role: string;
	docs: Doc[];
	services: Service[];
	targets: Target[];
	readings: { date: string; km: number; id: string; link?: string }[];
	members: { id: string; email: string; role: string; status: string }[];
};
export type Garage = {
	user: Person;
	cars: Vehicle[];
	invites: { id: string; name: string; vehicle: string; role: string }[];
};
export class GarageError extends Error {}
export function check(ok: unknown, message = "Record unavailable"): asserts ok {
	if (!ok) throw new GarageError(message);
}
export function latest(v: Vehicle) {
	return [...v.readings].sort(
		(a, b) => b.date.localeCompare(a.date) || b.km - a.km,
	)[0];
}
export function alerts(v: Vehicle, now = today()) {
	const reading = latest(v);
	function status(
		name: string,
		date?: string,
		km?: number,
		doc?: Doc,
		target?: Target,
	) {
		const days = date
			? (Date.parse(date) - Date.parse(now)) / 86400000
			: Infinity;
		const left = km != null && reading ? km - reading.km : Infinity;
		const rank =
			days < 0 || left < 0
				? 0
				: days === 0 || left === 0
					? 1
					: days <= 30 || left <= 500
						? 2
						: !date && (km == null || !reading)
							? 3
							: 4;
		const label = [
			target ? "Overdue" : "Expired",
			days === 0 ? "Due today" : "Due now",
			days === 1
				? "Tomorrow"
				: days === 7
					? "In 7 days"
					: target
						? "Due soon"
						: "Expiring soon",
			target ? "Update mileage" : "Date missing",
			target ? "On track" : "Valid",
		][rank];
		return { v, name, date, km, doc, target, rank, label, left, days };
	}
	const active = v.docs.filter((d) => !d.old);
	return [
		...active.map((d) => status(d.custom || d.type, d.expiry, undefined, d)),
		...standard
			.filter((n) => !active.some((d) => d.type === n))
			.map((n) => status(n)),
		...v.targets.map((t) => status(t.name, t.date, t.km, undefined, t)),
	].sort(urgent);
}
export function urgent(
	a: { rank: number; days: number; left: number },
	b: typeof a,
) {
	return (
		a.rank - b.rank ||
		Math.min(a.days, a.left * 0.06) - Math.min(b.days, b.left * 0.06)
	);
}
export function apply(g: Garage, c: Command) {
	const { action: a, vehicle: id, key } = c;
	if (a.op === "add") {
		check(!g.cars.some((v) => v.id === id));
		g.cars.unshift({
			...a.profile,
			id,
			revision: 1,
			role: "Owner",
			members: [],
			targets: [],
			services: [],
			readings: a.km == null ? [] : [{ id: key, date: a.date, km: a.km }],
			docs: a.dates.flatMap((expiry, i) =>
				expiry
					? [
							{
								id: child(key, i + 1),
								type: types[i],
								expiry,
								custom: "",
								ref: "",
								notes: "",
								cost: "",
							},
						]
					: [],
			),
		});
		return;
	}
	const v = g.cars.find((x) => x.id === id);
	check(v && v.role !== "Viewer", "You no longer have edit access");
	check(
		v.revision === c.revision,
		"Vehicle changed. Review your saved edit against the latest version.",
	);
	v.revision++;
	function put<T extends { id: string }>(
		list: T[],
		value: T,
		existing?: string,
	) {
		if (!existing) {
			list.unshift(value);
			return;
		}
		const i = list.findIndex((x) => x.id === existing);
		check(i >= 0);
		list[i] = value;
	}
	function schedule(t: z.infer<typeof target>, link?: string, index = 0) {
		const current = v!.targets.find((x) => x.id === t.id);
		if (link && current?.link && current.link !== link) {
			const last = v!.services.find((s) => s.id === current.link);
			check(
				!last || last.date <= v!.services.find((s) => s.id === link)!.date,
				"A newer service owns this target. Leave it unselected.",
			);
		}
		check(
			!v!.targets.some(
				(x) => x.id !== t.id && x.name.toLowerCase() === t.name.toLowerCase(),
			),
			"Select the existing schedule instead",
		);
		put(v!.targets, { ...t, id: t.id || child(key, index), link }, t.id);
	}
	switch (a.op) {
		case "edit":
			Object.assign(v, a.profile);
			v.year = a.profile.year;
			break;
		case "read":
			check(!v.readings.some((r) => r.id === a.id && r.link));
			put(v.readings, { id: a.id || key, date: a.date, km: a.km }, a.id);
			break;
		case "doc": {
			const d = {
				...a.doc,
				custom: a.doc.type === "Custom" ? a.doc.custom : "",
			};
			const old = v.docs.find((x) => x.id === a.id)?.old;
			const current = v.docs.find(
				(x) =>
					!x.old &&
					x.type === d.type &&
					x.custom.toLowerCase() === d.custom.toLowerCase(),
			);
			if (!a.id && current) current.old = true;
			else
				check(
					old || !current || current.id === a.id,
					"That document already exists. Use Renew.",
				);
			put(v.docs, { ...d, id: a.id || key, old }, a.id);
			break;
		}
		case "schedule":
			schedule(a.target);
			break;
		case "remove":
			check(v.targets.some((t) => t.id === a.id));
			v.targets = v.targets.filter((t) => t.id !== a.id);
			break;
		case "service": {
			const { targets, km, ...s } = a.service,
				link = a.id || key;
			put(v.services, { ...s, id: link }, a.id);
			const r = v.readings.find((x) => x.link === link);
			put(v.readings, { id: r?.id || key, link, date: s.date, km }, r?.id);
			for (const [i, t] of targets.entries()) schedule(t, link, i);
			break;
		}
		default:
			check(v.role === "Owner", "Owner access required");
	}
	const sorted = [...v.readings].sort(
		(a, b) => a.date.localeCompare(b.date) || a.km - b.km,
	);
	sorted.forEach((r, i) => {
		if (i)
			check(
				r.km >= sorted[i - 1].km,
				`${r.date} must be at least ${sorted[i - 1].km} km (recorded ${sorted[i - 1].date}).`,
			);
	});
}
function child(key: string, i: number) {
	return (
		key.slice(0, -2) +
		((Number.parseInt(key.slice(-2), 16) + i) % 256)
			.toString(16)
			.padStart(2, "0")
	);
}
