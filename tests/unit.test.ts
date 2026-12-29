import { it, expect } from "vitest";
import { sample } from "../lib/local";
import { alerts, apply, command, latest } from "../lib/model";
it("Colombo calendar boundaries and missing mileage", () => {
	const car = sample().cars[0];
	car.readings = [];
	car.docs = [];
	for (const [i, label] of [
		"Expired",
		"Due today",
		"Tomorrow",
		"In 7 days",
		"Expiring soon",
		"Valid",
	].entries()) {
		car.docs = [
			{
				type: "Insurance",
				id: "doc",
				custom: "",
				expiry: new Date(Date.UTC(2026, 0, 2 + [-1, 0, 1, 7, 30, 31][i]))
					.toISOString()
					.slice(0, 10),
				cost: "",
				notes: "",
				ref: "",
			},
		];
		const items = alerts(car, "2026-01-02");
		expect(items.find((x) => x.doc)?.label).toBe(label);
		expect(items.find((x) => x.target)?.label).toBe("Update mileage");
		expect(items.find((x) => x.name === "Revenue licence")?.label).toBe(
			"Date missing",
		);
	}
});
it("uses the first threshold reached", () => {
	const car = sample().cars[0];
	const t = car.targets[0];
	const status = () => alerts(car, "2026-01-01").find((x) => x.target)!;
	for (const [km, rank] of [
		[90101, 4],
		[90100, 2],
		[89600, 1],
		[89599, 0],
	]) {
		t.km = km;
		expect(status().rank).toBe(rank);
	}
	t.km = 100000;
	t.date = "2026-01-01";
	expect(status().rank).toBe(1);
	car.readings = [];
	t.date = "2025-12-31";
	expect(status().rank).toBe(0);
});
it("rejects stale revisions and invalid readings", () => {
	const g = sample(),
		v = g.cars[0];
	const c = command.parse({
		key: crypto.randomUUID(),
		vehicle: v.id,
		revision: v.revision,
		action: { op: "read", date: "2020-01-01", km: 90000 },
	});
	expect(() => apply(structuredClone(g), c)).toThrow("at least");
	expect(() => apply(g, { ...c, revision: 0 })).toThrow("changed");
	expect(latest(v).km).toBe(89600);
});
