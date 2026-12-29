import { expect, test } from "@playwright/test";

test("the public home page completes the Neon OAuth callback", async ({
	request,
}) => {
	test.skip(
		process.env.NEON_AUTH_BASE_URL !== "http://127.0.0.1:3028/neondb/auth",
		"Requires the isolated CI Auth fixture",
	);
	const response = await request.get("/?neon_auth_session_verifier=fixture", {
		headers: { cookie: "__Secure-neon-auth.session_challenge=fixture" },
		maxRedirects: 0,
	});
	expect(response.status()).toBe(307);
	expect(new URL(response.headers().location, response.url()).href).toBe(
		new URL("/", response.url()).href,
	);
	expect(response.headers()["set-cookie"]).toContain(
		"__Secure-neon-auth.session_token=fixture",
	);
	const cookie = response.headers()["set-cookie"].split(";")[0];
	const garage = await request.get("/api/garage", { headers: { cookie } });
	expect(garage.status()).toBe(200);
	expect((await garage.json()).user.name).toBe("Fixture");
});
