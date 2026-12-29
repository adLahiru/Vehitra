import { useEffect, useState, useRef, useEffectEvent } from "react";
import { createAuthClient } from "@neon/auth/next";
import { apply, check, command, type Garage, type Command } from "../lib/model";
import {
	preview,
	read,
	RemoteError,
	request,
	sample,
	storage,
	uuid,
	write,
	type Local,
} from "../lib/local";
export const client = createAuthClient();
const onlineOnly = ["invite", "role", "revoke", "accept", "delete"];
export function useGarage() {
	const [g, set] = useState<Garage | null>(),
		[pending, count] = useState(0),
		[offline, off] = useState(false),
		[error, fail] = useState(""),
		[busy, lock] = useState(false),
		[conflict, flag] = useState<Command[]>();
	const demo = useRef(false);
	function show(s: Local) {
		set(preview(s));
		count(s.queue.length);
	}
	async function sync(newEntry?: Command, discard = false) {
		return navigator.locks.request("vehitra-save", async () => {
			if (demo.current) return;
			lock(true);
			fail("");
			flag(undefined);
			let id = localStorage.getItem("vehitra-user") || "";
			let local: Local | null = null;
			try {
				local = read(id);
				if (newEntry)
					check(id === g?.user.id, "Account changed. Refresh first.");
				if (discard && local) {
					local.queue = [];
					write(local);
					show(local);
				}
				if (local && local.queue.length === 0 && !navigator.onLine) off(true);
				if (!navigator.onLine) throw new TypeError("Offline");
				let server = await request();
				if (id !== server.user.id) {
					check(!newEntry, "Sign in again before saving");
					id = server.user.id;
					local = read(id);
				}
				off(false);
				const state: Local = local || { base: server, queue: [] };
				while (state.queue.length) {
					try {
						server = await request(state.queue[0], id);
					} catch (e) {
						if (
							e instanceof RemoteError &&
							[400, 403, 409].includes(e.status)
						) {
							set(server);
							count(state.queue.length);
							flag([...state.queue]);
							fail(e.message);
							if (newEntry) throw new Error(e.message);
							return;
						}
						throw e;
					}
					state.queue.shift();
					state.base = server;
					write(state);
				}
				if (newEntry) {
					set(server);
					server = await request(newEntry, id);
				}
				write({ base: server, queue: [] });
				set(server);
				count(0);
			} catch (e) {
				if (
					e instanceof RemoteError &&
					(e.status === 401 || e.status === 403)
				) {
					set(null);
					count(0);
					if (e.status === 403) fail(e.message);
					localStorage.removeItem("vehitra-user");
					if (newEntry) throw e;
					return;
				}
				if (
					e instanceof TypeError ||
					(e instanceof RemoteError && e.status >= 500)
				) {
					off(true);
					if (local) {
						if (newEntry) {
							check(
								!onlineOnly.includes(newEntry.action.op),
								"Reconnect to manage access or delete.",
							);
							local.queue.push(newEntry);
							preview(local);
							write(local);
						}
						show(local);
						return;
					}
				}
				if (newEntry) throw e;
				fail((e as Error).message);
				set((x) => x || null);
			} finally {
				lock(false);
			}
		});
	}
	const refresh = useEffectEvent(() => void sync());
	useEffect(() => {
		const run = () => refresh();
		const offline = () => off(true);
		run();
		window.addEventListener("online", run);
		window.addEventListener("offline", offline);
		window.addEventListener("focus", run);
		const changed = (e: StorageEvent) => {
			if (e.key === "vehitra-user") location.reload();
		};
		window.addEventListener("storage", changed);
		const timer = setInterval(() => {
			if (
				navigator.onLine &&
				read(localStorage.getItem("vehitra-user") || "")?.queue.length
			)
				run();
		}, 20000);
		return () => {
			clearInterval(timer);
			window.removeEventListener("storage", changed);
			window.removeEventListener("online", run);
			window.removeEventListener("offline", offline);
			window.removeEventListener("focus", run);
		};
	}, []);
	async function save(action: unknown, vehicle = uuid(), revision = 0) {
		const parsed = command.safeParse({
			action,
			vehicle,
			revision,
			key: uuid(),
		});
		if (!parsed.success) {
			const i = parsed.error.issues[0];
			throw new Error(i.path.slice(1).join(" ") + " · " + i.message);
		}
		const c = parsed.data;
		if (demo.current) {
			check(
				!onlineOnly.includes(c.action.op),
				"Sign in to manage access or delete.",
			);
			const copy = structuredClone(g!);
			apply(copy, c);
			set(copy);
			return;
		}
		check(!conflict, "Resolve the pending changes first.");
		await sync(c);
	}
	return {
		g,
		busy,
		error,
		fail,
		pending,
		offline,
		conflict,
		sync,
		save,
		tryDemo() {
			demo.current = true;
			fail("");
			set(sample());
		},
		async logout() {
			if (!demo.current) {
				check(
					!pending && !read(g!.user.id)?.queue.length && navigator.onLine,
					"Reconnect and finish syncing before signing out.",
				);
				const result = await client.signOut();
				check(!result.error, "Could not sign out. Retry.");
				localStorage.removeItem(storage(g!.user.id));
				localStorage.removeItem("vehitra-user");
			}
			location.replace("/");
		},
	};
}
