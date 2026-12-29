// CI has no Neon credentials. Emulate the browser handoff without any real accounts.
import { createServer } from "node:http";

createServer((request, response) => {
	const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
	if (request.method !== "GET" || pathname !== "/neondb/auth/get-session") {
		response.writeHead(404).end();
		return;
	}
	if (searchParams.get("neon_auth_session_verifier") === "fixture") {
		response.setHeader(
			"Set-Cookie",
			"__Secure-neon-auth.session_token=fixture; Path=/; HttpOnly; Secure; SameSite=Lax",
		);
	}
	response.writeHead(200, { "Content-Type": "application/json" });
	if (
		request.headers.cookie?.includes("__Secure-neon-auth.session_token=fixture")
	) {
		const now = new Date().toISOString();
		const dates = { createdAt: now, updatedAt: now };
		const id = "11111111-1111-4111-8111-111111111111";
		response.end(
			JSON.stringify({
				user: {
					...dates,
					id,
					email: "fixture@example.invalid",
					name: "Fixture",
					emailVerified: true,
				},
				session: {
					...dates,
					id: "fixture",
					userId: id,
					token: "fixture",
					expiresAt: new Date(Date.now() + 60000).toISOString(),
				},
			}),
		);
		return;
	}
	response.end("null");
}).listen(3028, "127.0.0.1");
