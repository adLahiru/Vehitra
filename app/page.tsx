"use client";
import { useState, useEffect } from "react";
import {
	CarFront,
	Bell,
	Settings,
	Plus,
	ArrowLeft,
	ChevronRight,
	ShieldCheck,
	Wrench,
	Gauge,
	CalendarDays,
	LogOut,
	Download,
	Users,
	Trash2,
	ArrowRight,
	RefreshCw,
	CloudOff,
} from "lucide-react";
import { alerts, latest, title, urgent, type Vehicle } from "../lib/model";
import { Sheet, type Form } from "./forms";
import { client, useGarage } from "./useGarage";
type Install = Event & { prompt: () => Promise<void> };
const fmt = (d?: string) =>
	d
		? new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
				month: "short",
				day: "numeric",
				year: "numeric",
			})
		: "";
const distance = (n: number) => n.toLocaleString("en-US") + " km";
const brand = (
	<div className="brand">
		<span className="logo" />
		{title}
	</div>
);
export default function Home() {
	const {
		g,
		busy,
		error,
		fail,
		pending,
		offline,
		conflict,
		sync,
		save,
		tryDemo,
		logout,
	} = useGarage();
	const [tab, go] = useState(0),
		[id, select] = useState(""),
		[form, open] = useState<Form>(),
		[install, offer] = useState<Install>(),
		[standalone, installed] = useState(false),
		[update, ready] = useState<ServiceWorker>();
	useEffect(() => {
		installed(
			matchMedia("(display-mode: standalone)").matches ||
				!!(navigator as Navigator & { standalone: boolean }).standalone,
		);
		const prompt = (e: Event) => {
			e.preventDefault();
			offer(e as Install);
		};
		window.addEventListener("beforeinstallprompt", prompt);
		if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
			navigator.serviceWorker
				.register("/sw.js")
				.then(async (r) => {
					if (r.waiting) ready(r.waiting);
					r.onupdatefound = () => {
						const w = r.installing;
						if (w)
							w.onstatechange = () => {
								if (
									w.state === "installed" &&
									navigator.serviceWorker.controller
								)
									ready(w);
							};
					};
					const cache = await caches.open("vehitra-v1");
					await Promise.allSettled(
						performance
							.getEntriesByType("resource")
							.map((x) => x.name)
							.filter((url) =>
								url.startsWith(location.origin + "/_next/static/"),
							)
							.map((url) => cache.add(url)),
					);
				})
				.catch(() => fail("Offline launch is unavailable in this browser."));
		}
		return () => window.removeEventListener("beforeinstallprompt", prompt);
	}, [fail]);
	const run = (p: Promise<unknown>) => p.catch((e) => fail(e.message));
	const message = error && (
		<div role="alert">
			{error}{" "}
			<button type="button" onClick={() => sync()}>
				Retry
			</button>
		</div>
	);
	if (g === undefined)
		return (
			<main>
				{brand}
				<p>Opening your garage…</p>
			</main>
		);
	if (!g)
		return (
			<main className="welcome">
				<article>
					<div className="art">{brand}</div>
					<div className="intro">
						<h1>
							Your garage,
							<br /> <em>in your pocket.</em>
						</h1>
						<p>
							Keep track of mileage, service history and renewals for every
							vehicle in your family.
						</p>
						{message}
						<button
							type="button"
							className="google"
							onClick={() =>
								run(
									client.signIn
										.social({
											provider: "google",
											callbackURL: location.origin + "/",
										})
										.then((r) => {
											if (r.error) fail(r.error.message || "Sign-in failed");
										}),
								)
							}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path
									fill="#4285f4"
									d="M22.6 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-2 3.2-4.7 3.2-8.1"
								/>
								<path
									fill="#34a853"
									d="M12 23c3 0 5.5-1 7.4-2.6l-3.6-2.8c-3.4 2.2-8.5 1-10.1-3.5H2v2.8A11 11 0 0 0 12 23"
								/>
								<path
									fill="#fbbc05"
									d="M5.7 14.1a7 7 0 0 1 0-4.2V7.1H2a11 11 0 0 0 0 9.8z"
								/>
								<path
									fill="#ea4335"
									d="M12 5.3c1.7 0 3.2.6 4.3 1.7l3.2-3.1A11 11 0 0 0 2 7.1l3.7 2.8A6.6 6.6 0 0 1 12 5.3"
								/>
							</svg>
							Continue with Google
						</button>
						<button type="button" className="link" onClick={tryDemo}>
							Explore a sample garage <ArrowRight />
						</button>
					</div>
				</article>
			</main>
		);
	const demo = g.user.id === "demo";
	const v = g.cars.find((x) => x.id === id);
	const all = g.cars.flatMap((x) => alerts(x)).sort(urgent);
	const due = all.filter((x) => x.rank < 3).length;
	function nav(i: number, vehicle = "") {
		go(i);
		select(vehicle);
		window.scrollTo(0, 0);
	}
	function act(v: Vehicle, action: unknown) {
		run(save(action, v.id, v.revision));
	}
	function line(a: (typeof all)[number], full = false) {
		const { target, doc, name, rank, label, date, km, left, v: car } = a;
		const editable = car.role !== "Viewer";
		const show = () => {
			nav(0, car.id);
			if (editable)
				open(
					target
						? { op: "schedule", v: car, target }
						: {
								op: "doc",
								v: car,
								type: doc?.type || name,
								custom: doc?.custom,
							},
				);
		};
		return (
			<div className="entry" key={car.id + (target?.id || doc?.id || name)}>
				<button
					type="button"
					className="flat"
					onClick={show}
					disabled={!full && !editable}
				>
					<span className="tile">{target ? <Wrench /> : <ShieldCheck />}</span>
					<span className="grow">
						{name}
						{full && <small>{car.name}</small>}
						<small>
							{fmt(date)}
							{date && km != null ? " · " : ""}
							{km != null && distance(km)}
						</small>
						{km != null && (
							<small>
								{Number.isFinite(left)
									? distance(Math.abs(left)) +
										(left < 0 ? " over" : " remaining")
									: "Update mileage"}
							</small>
						)}
					</span>
					<span className={"tag r" + rank}>{label}</span>
				</button>
				{editable && !full && (
					<div className="actions">
						{doc && (
							<button
								type="button"
								onClick={() => open({ op: "doc", v: car, doc })}
							>
								Edit
							</button>
						)}
						<button type="button" onClick={show}>
							{target ? "Edit" : doc ? "Renew" : "Add date"}
						</button>
						{target && (
							<button
								type="button"
								onClick={() => {
									if (confirm("Remove this schedule?"))
										act(car, { op: "remove", id: target.id });
								}}
							>
								Remove
							</button>
						)}
					</div>
				)}
			</div>
		);
	}
	function detail(car: Vehicle) {
		const edit = car.role !== "Viewer",
			owner = car.role === "Owner",
			r = latest(car),
			a = alerts(car);
		return (
			<>
				<button type="button" onClick={() => nav(0)}>
					<ArrowLeft /> My vehicles
				</button>
				<div className="hero">
					<small>
						{car.registration} · {car.role}
					</small>
					<h1>{car.name}</h1>
					<p>
						{[car.year, car.make, car.model, car.kind, car.fuel]
							.filter(Boolean)
							.join(" ")}
					</p>
					<strong>{r ? distance(r.km) : "Update mileage"}</strong>
					<small>{fmt(r?.date)}</small>
					{edit && (
						<div className="chips">
							<button
								type="button"
								onClick={() => open({ op: "read", v: car })}
							>
								<Gauge />
								Update mileage
							</button>
							<button
								type="button"
								onClick={() => open({ op: "service", v: car })}
							>
								<Wrench />
								Log service
							</button>
						</div>
					)}
				</div>
				{edit && (
					<button type="button" onClick={() => open({ op: "edit", v: car })}>
						Edit vehicle
					</button>
				)}
				{(["doc", "schedule"] as const).map((op) => (
					<section key={op}>
						<header>
							<h2>{op === "doc" ? "Documents" : "Maintenance"}</h2>
							{edit && (
								<button type="button" onClick={() => open({ op, v: car })}>
									<Plus />
									Add
								</button>
							)}
						</header>
						{a
							.filter((x) => !!x.target === (op === "schedule"))
							.map((x) => line(x))}
						{op === "schedule" && !car.targets.length && (
							<p>No maintenance scheduled.</p>
						)}
					</section>
				))}
				<h2>History</h2>
				<section>
					{[
						...car.services.map((s) => ({
							id: s.id,
							date: s.date,
							heading:
								"Service · " +
								distance(car.readings.find((r) => r.link === s.id)!.km),
							body: [
								s.garage,
								...s.items.map((i) =>
									[i.name, i.notes].filter(Boolean).join(" – "),
								),
								s.notes,
							],
							cost: s.cost,
							form: { op: "service", service: s },
						})),
						...car.docs.map((d) => ({
							id: d.id,
							date: d.renewed || d.expiry,
							heading: (d.custom || d.type) + (d.old ? " · Previous" : ""),
							body: ["Expires " + fmt(d.expiry), d.ref, d.notes],
							cost: d.cost,
							form: { op: "doc", doc: d },
						})),
						...car.readings
							.filter((x) => !x.link)
							.map((x) => ({
								id: x.id,
								date: x.date,
								heading: distance(x.km),
								body: ["Mileage update"],
								cost: "",
								form: { op: "read", reading: x },
							})),
					]
						.sort((a, b) => b.date.localeCompare(a.date))
						.map((x) => (
							<div className="entry row" key={x.id}>
								<div className="grow">
									<small>{fmt(x.date)}</small>
									<b>{x.heading}</b>
									<p>
										{x.body.filter(Boolean).join(" · ")}{" "}
										{x.cost && "LKR " + x.cost}
									</p>
								</div>
								{edit && (
									<button
										type="button"
										onClick={() => open({ ...x.form, v: car } as Form)}
									>
										Edit
									</button>
								)}
							</div>
						))}
					{!car.readings.length && !car.docs.length && <p>No records yet.</p>}
				</section>
				{owner && (
					<>
						<section>
							<header>
								<h2>Sharing</h2>
								<button
									type="button"
									onClick={() => open({ op: "invite", v: car })}
								>
									<Users />
									Invite
								</button>
							</header>
							{car.members.map((m) => (
								<div key={m.id} className="entry">
									<b>{m.email}</b>
									<small>{m.status}</small>
									<div className="row">
										<select
											aria-label="Access"
											value={m.role}
											onChange={(e) =>
												act(car, { op: "role", id: m.id, role: e.target.value })
											}
										>
											<option>Viewer</option>
											<option>Editor</option>
										</select>
										<button
											type="button"
											onClick={() => {
												if (confirm("Remove access?"))
													act(car, { op: "revoke", id: m.id });
											}}
										>
											{m.status === "Pending" ? "Cancel" : "Revoke"}
										</button>
									</div>
								</div>
							))}
							<button
								type="button"
								onClick={(e) => {
									const b = e.currentTarget;
									run(
										navigator.clipboard.writeText(location.origin).then(() => {
											b.textContent = "Link copied";
										}),
									);
								}}
							>
								Copy app link
							</button>
						</section>
						<button
							type="button"
							className="danger"
							onClick={() => {
								if (confirm("Delete " + car.name + " and its entire history?"))
									act(car, { op: "delete" });
							}}
						>
							<Trash2 />
							Delete vehicle
						</button>
					</>
				)}
			</>
		);
	}
	return (
		<main>
			<header className="top">
				{brand}
				<button type="button" className="avatar" onClick={() => nav(2)}>
					{g.user.name.slice(0, 1)}
				</button>
			</header>
			{demo && (
				<div className="notice">
					Sample garage · Temporary changes
					<button type="button" onClick={() => run(logout())}>
						Exit
					</button>
				</div>
			)}
			{(offline || pending > 0) && !demo && (
				<div className="notice">
					<CloudOff />
					{offline ? "Offline · " : ""}
					{pending} pending{" "}
					<button type="button" onClick={() => sync()}>
						Sync
					</button>
				</div>
			)}
			{update && !form && (
				<button
					type="button"
					onClick={() => {
						navigator.serviceWorker.oncontrollerchange = () =>
							location.reload();
						update.postMessage("activate");
					}}
				>
					Update available · Refresh
				</button>
			)}
			{message}
			{conflict && (
				<section>
					<h3>Sync paused</h3>
					<p>
						Review the server version below. Copy your changes before discarding
						pending edits.
					</p>
					<pre>
						{JSON.stringify(
							conflict.map((c) => c.action),
							null,
							2,
						)}
					</pre>
					<button
						type="button"
						onClick={() => {
							if (confirm("Discard all " + pending + " queued changes?"))
								run(sync(undefined, true));
						}}
					>
						Discard pending edits
					</button>
				</section>
			)}
			{tab === 0 &&
				(v ? (
					detail(v)
				) : (
					<>
						<div className="hero landscape">
							<small>Welcome back, {g.user.name.split(" ")[0]}</small>
							<h1>My vehicles</h1>
							<button type="button" onClick={() => nav(1)}>
								<Bell />
								{due ? due + " due soon or overdue" : "No urgent reminders"}
								<ChevronRight />
							</button>
						</div>
						{g.invites.map((i) => (
							<section key={i.id}>
								{i.name} · {i.role}
								<button
									type="button"
									onClick={() =>
										run(save({ op: "accept", id: i.id }, i.vehicle))
									}
								>
									Accept invitation
								</button>
							</section>
						))}
						<header>
							<h2>Garage ({g.cars.length})</h2>
							<button
								type="button"
								className="primary"
								onClick={() => open({ op: "add" })}
							>
								<Plus />
								Add vehicle
							</button>
						</header>
						{!g.cars.length && (
							<section className="empty">
								<CarFront />
								<h2>Add your first vehicle</h2>
								<p>
									Start with a name and registration number. You can add expiry
									dates later.
								</p>
							</section>
						)}
						{g.cars.map((car) => {
							const r = latest(car),
								a = alerts(car)[0];
							return (
								<button
									type="button"
									className="car"
									key={car.id}
									onClick={() => nav(0, car.id)}
								>
									<span className="row">
										<span className="tile">
											<CarFront />
										</span>
										<span className="grow">
											<strong>{car.name}</strong>
											<small>
												{car.registration} · {car.role}
											</small>
										</span>
										<ChevronRight />
									</span>
									<span className="row meter">
										<Gauge />
										{r ? distance(r.km) : "Update mileage"}
										<small>{fmt(r?.date)}</small>
									</span>
									<span className="row deadline">
										<CalendarDays />
										{a.name}
										<span className={"tag r" + a.rank}>{a.label}</span>
									</span>
								</button>
							);
						})}
					</>
				))}
			{tab === 1 && (
				<>
					<h1>Reminders</h1>
					<p>Checked when you open the app. No push alerts.</p>
					<section>
						{all.length ? (
							all.map((a) => line(a, true))
						) : (
							<p>Add a vehicle to track deadlines.</p>
						)}
					</section>
				</>
			)}
			{tab === 2 && (
				<>
					<h1>Settings</h1>
					<section>
						<h2>{g.user.name}</h2>
						<p>{g.user.email}</p>
						<button type="button" onClick={() => run(logout())}>
							<LogOut />
							{demo ? "Exit sample" : "Sign out"}
						</button>
					</section>
					<section>
						<h2>Offline access</h2>
						<p>
							Your garage is stored on this device. Pending changes sync when
							you reconnect with the app open. Sign out to clear local data.
						</p>
						<button type="button" disabled={busy} onClick={() => sync()}>
							<RefreshCw />
							Sync now
						</button>
					</section>
					{!standalone && (
						<section>
							<h2>Install {title}</h2>
							{install && (
								<button type="button" onClick={() => install.prompt()}>
									<Download />
									Install app
								</button>
							)}
							<h3>iPhone</h3>
							<p>
								In Safari, tap Share → Add to Home Screen → Open as Web App if
								available → Add. Check Edit Actions if missing.
							</p>
							<h3>Android & desktop</h3>
							<p>
								In Chrome, open the menu and choose Install app or Add to Home
								screen.
							</p>
						</section>
					)}
				</>
			)}
			<nav>
				{[CarFront, Bell, Settings].map((Icon, i) => (
					<button
						type="button"
						key={["garage", "reminders", "settings"][i]}
						aria-current={tab === i ? "page" : undefined}
						onClick={() => nav(i)}
					>
						<Icon />
						{["My vehicles", "Reminders", "Settings"][i]}
					</button>
				))}
			</nav>
			{form && <Sheet form={form} close={() => open(undefined)} save={save} />}
		</main>
	);
}
