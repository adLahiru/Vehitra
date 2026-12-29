import { apply, command, today, type Command, type Garage } from "./model";
export const uuid = () => crypto.randomUUID();
export function sample() {
	const g: Garage = {
		user: { name: "Alex Silva", email: "Sample garage", id: "demo" },
		cars: [],
		invites: [],
	};
	const day = (n: number) =>
		new Date(Date.parse(today()) + 86400000 * n).toISOString().slice(0, 10);
	for (const [name, registration, km, days] of [
		["Honda Fit", "WP CAB 4820", 42650, 23],
		["Toyota RAV4", "WP CBA 2194", 89600, 7],
	] as const) {
		const vehicle = uuid();
		apply(
			g,
			command.parse({
				key: uuid(),
				vehicle,
				revision: 0,
				action: {
					op: "add",
					profile: { name, registration },
					km,
					date: day(-2),
					dates: [day(125), day(days)],
				},
			}),
		);
		apply(
			g,
			command.parse({
				key: uuid(),
				vehicle,
				revision: 1,
				action: {
					op: "schedule",
					target: { name: "Engine oil", km: km === 89600 ? 90000 : 48000 },
				},
			}),
		);
	}
	return g;
}
export type Local = { base: Garage; queue: Command[] };
export function preview(local: Local) {
	const g = structuredClone(local.base);
	for (const c of local.queue) apply(g, c);
	return g;
}
export const storage = (id: string) => "vehitra/" + id;
export function read(id: string): Local | null {
	return JSON.parse(localStorage.getItem(storage(id)) || "null");
}
export function write(s: Local) {
	localStorage.setItem(storage(s.base.user.id), JSON.stringify(s));
	localStorage.setItem("vehitra-user", s.base.user.id);
}
export async function request(c?: Command, actor?: string) {
	const res = await fetch(
		"/api/garage",
		c
			? {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ ...c, actor }),
				}
			: { cache: "no-store" },
	);
	const data = await res.json();
	if (!res.ok) throw new RemoteError(data.error, res.status);
	return data as Garage;
}
export class RemoteError extends Error {
	constructor(
		message: string,
		public status: number,
	) {
		super(message);
	}
}
