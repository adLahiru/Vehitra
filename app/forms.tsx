import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import {
	today,
	tasks,
	types,
	type Vehicle,
	type Doc,
	type Service,
	type Target,
} from "../lib/model";
import { uuid } from "../lib/local";
export type Form = {
	op: "add" | "edit" | "read" | "doc" | "service" | "schedule" | "invite";
	v?: Vehicle;
	doc?: Doc;
	service?: Service;
	target?: Target;
	reading?: Vehicle["readings"][number];
	type?: string;
	custom?: string;
};
export function Sheet({
	form,
	close,
	save,
}: {
	form: Form;
	close: () => void;
	save: (a: unknown, id?: string, rev?: number) => Promise<void>;
}) {
	const { op, v, reading, doc, service, target } = form;
	const [error, fail] = useState(""),
		[busy, lock] = useState(false),
		[type, change] = useState(doc?.type || form.type || types[0]);
	const [items, list] = useState(
		() => service?.items.map((i) => ({ ...i, key: uuid() })) || [],
	);
	const [targets, plan] = useState<(Target & { key: string })[]>([]);
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		dialog.current?.showModal();
	}, []);
	const heading = {
		add: "Add vehicle",
		edit: "Edit vehicle",
		read: reading ? "Edit mileage" : "Update mileage",
		doc: doc ? "Edit document" : form.type ? "Renew document" : "Add document",
		service: service ? "Edit service" : "Log service",
		schedule: target ? "Edit schedule" : "Add schedule",
		invite: "Share vehicle",
	}[op];
	function field(
		label: string,
		key: string,
		value?: string | number,
		t = "text",
		required = false,
	) {
		return (
			<label>
				{label}
				<input
					name={key}
					type={t}
					defaultValue={value}
					required={required}
					min={t === "number" ? 0 : undefined}
					step={key === "cost" ? "0.01" : undefined}
					max={key === "date" && op !== "schedule" ? today() : undefined}
				/>
			</label>
		);
	}
	function due(t?: Partial<Target>, k = "") {
		return (
			<>
				<div className="pair">
					{field("Due date", k + "date", t?.date, "date")}
					{field("Due at (km)", k + "km", t?.km, "number")}
				</div>
			</>
		);
	}
	const extra = (x?: Doc | Service) => (
		<>
			{field("Cost (LKR)", "cost", x?.cost, "number")}
			{field("Notes", "notes", x?.notes)}
		</>
	);
	async function submit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const data = new FormData(e.currentTarget);
		const s = (k: string) => String(data.get(k) || "").trim() || undefined;
		const n = (k: string) => (s(k) ? Number(s(k)) : undefined);
		const goal = (k = "", id?: string) => ({
			id,
			name: s(k + "name"),
			date: s(k + "date"),
			km: n(k + "km"),
		});
		const common = {
			date: s("date"),
			km: n("km"),
			notes: s("notes"),
			cost: s("cost"),
		};
		let a: unknown;
		switch (op) {
			case "add":
			case "edit":
				a = {
					op,
					profile: {
						name: s("name"),
						registration: s("reg"),
						make: s("make"),
						model: s("model"),
						year: n("year"),
						kind: s("kind"),
						fuel: s("fuel"),
					},
					km: n("km"),
					date: today(),
					dates: types.slice(0, 3).map((k) => s(k) || null),
				};
				break;
			case "read":
				a = { op, id: reading?.id, ...common };
				break;
			case "doc":
				a = {
					op,
					id: doc?.id,
					doc: {
						...common,
						type,
						custom: s("custom"),
						expiry: s("expiry"),
						renewed: s("renewed"),
						ref: s("ref"),
					},
				};
				break;
			case "schedule":
				a = { op, target: goal("", target?.id) };
				break;
			case "invite":
				a = { op, email: s("email"), role: s("role") };
				break;
			case "service":
				if (!items.length) {
					fail("Select at least one task.");
					return;
				}
				if (
					targets.some((t) => t.id) &&
					!confirm("Replace the selected schedule targets with these values?")
				)
					return;
				a = {
					op,
					id: service?.id,
					service: {
						...common,
						garage: s("garage"),
						items: items.map((i) => ({
							name: s(i.key),
							notes: s(i.key + "notes"),
						})),
						targets: targets.map((t, i) => goal("t" + i, t.id || undefined)),
					},
				};
		}
		lock(true);
		fail("");
		try {
			await save(a, v?.id, v?.revision);
			close();
		} catch (e) {
			fail((e as Error).message);
			lock(false);
		}
	}
	return (
		<dialog
			ref={dialog}
			aria-label={heading}
			onCancel={(e) => {
				e.preventDefault();
				if (!busy) close();
			}}
		>
			<form onSubmit={submit}>
				<header>
					<h2>{heading}</h2>
					<button
						className="icon"
						aria-label="Close"
						type="button"
						disabled={busy}
						onClick={close}
					>
						<X />
					</button>
				</header>
				{(op === "add" || op === "edit") && (
					<>
						{field("Vehicle name", "name", v?.name, "text", true)}
						{field("Registration number", "reg", v?.registration, "text", true)}
						{op === "add" &&
							field("Current mileage (km)", "km", undefined, "number")}
						<details>
							<summary>More vehicle details</summary>
							<div className="pair">
								{field("Make", "make", v?.make)}
								{field("Model", "model", v?.model)}
								{field("Year", "year", v?.year, "number")}
								{field("Vehicle type", "kind", v?.kind)}
								{field("Fuel type", "fuel", v?.fuel)}
							</div>
						</details>
						{op === "add" && (
							<details>
								<summary>Document expiry dates</summary>
								{types.slice(0, 3).map((k) => (
									<div key={k}>{field(k, k, undefined, "date")}</div>
								))}
							</details>
						)}
					</>
				)}
				{(op === "read" || op === "service") && (
					<div className="pair">
						{field(
							op === "read" ? "Reading date" : "Service date",
							"date",
							reading?.date || service?.date || today(),
							"date",
							true,
						)}
						{field(
							"Odometer (km)",
							"km",
							reading?.km ??
								(service
									? v?.readings.find((x) => x.link === service.id)?.km
									: undefined),
							"number",
							true,
						)}
					</div>
				)}
				{op === "doc" && (
					<>
						<label>
							Document type
							<select value={type} onChange={(e) => change(e.target.value)}>
								{types.map((x) => (
									<option key={x}>{x}</option>
								))}
							</select>
						</label>
						{type === "Custom" &&
							field(
								"Document name",
								"custom",
								doc?.custom || form.custom,
								"text",
								true,
							)}
						{field("Expiry date", "expiry", doc?.expiry, "date", true)}
						<details>
							<summary>Renewal details</summary>
							{field("Renewal date", "renewed", doc?.renewed, "date")}
							{field("Reference number", "ref", doc?.ref)}
							{extra(doc)}
						</details>
					</>
				)}
				{op === "invite" && (
					<>
						{field("Google account email", "email", undefined, "email", true)}
						<label>
							Access
							<select name="role">
								<option>Viewer</option>
								<option>Editor</option>
							</select>
						</label>
						<p>
							The invitation appears in their garage after sign-in. Send them
							the app link.
						</p>
					</>
				)}
				{op === "schedule" && (
					<>
						{field("Schedule name", "name", target?.name, "text", true)}
						<p>Set a date, mileage, or both.</p>
						{due(target)}
					</>
				)}
				{op === "service" && (
					<>
						<h3>Work performed</h3>
						<div className="chips">
							{[...tasks, "Custom"].map((x) => (
								<button
									type="button"
									key={x}
									onClick={() =>
										list([
											...items,
											{ key: uuid(), name: x === "Custom" ? "" : x, notes: "" },
										])
									}
								>
									<Plus />
									{x}
								</button>
							))}
						</div>
						{items.map((i) => (
							<div className="row" key={i.key}>
								{field("Task", i.key, i.name, "text", true)}
								{field("Item notes", i.key + "notes", i.notes)}
								<button
									type="button"
									className="icon"
									aria-label="Remove task"
									onClick={() => list(items.filter((x) => x !== i))}
								>
									<Trash2 />
								</button>
							</div>
						))}
						<details>
							<summary>Garage, cost & notes</summary>
							{field("Garage", "garage", service?.garage)}
							{extra(service)}
						</details>
						<details>
							<summary>Next service & task reminders</summary>
							<p>Only selected schedules will change.</p>
							<div className="chips">
								{[
									...(v?.targets || []),
									...Array.from(
										new Set(["General service", ...items.map((i) => i.name)]),
									)
										.filter((n) => n && !v?.targets.some((x) => x.name === n))
										.map((name) => ({ name, id: "" })),
								].map((t) => (
									<button
										type="button"
										key={t.name}
										onClick={() => plan([...targets, { ...t, key: uuid() }])}
									>
										<Plus />
										{t.name}
									</button>
								))}
								<button
									type="button"
									onClick={() =>
										plan([...targets, { id: "", name: "", key: uuid() }])
									}
								>
									Custom
								</button>
							</div>
							{targets.map((t, i) => (
								<section key={t.key}>
									{field("Schedule", "t" + i + "name", t.name, "text", true)}
									{due(t, "t" + i)}
									<button
										type="button"
										onClick={() => plan(targets.filter((_, j) => j !== i))}
									>
										Remove
									</button>
								</section>
							))}
						</details>
					</>
				)}
				<footer>
					{error && <p role="alert">{error}</p>}
					<button disabled={busy} type="submit" className="primary">
						{busy
							? "Saving…"
							: op === "invite"
								? "Invite member"
								: op === "add"
									? "Add vehicle"
									: "Save changes"}
					</button>
				</footer>
			</form>
		</dialog>
	);
}
