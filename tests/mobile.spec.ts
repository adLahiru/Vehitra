import { test, expect } from "@playwright/test";
test("mobile garage", async ({ page, request }) => {
	expect((await request.get("/api/garage")).status()).toBe(401);
	expect((await request.get("/api/health")).ok()).toBe(true);
	await page.goto("/");
	await expect(page.getByText("Continue with Google")).toBeVisible();
	if (!process.env.CI)
		await page.screenshot({
			path:
				"test-results/" +
				page.context().browser()?.browserType().name() +
				"-login.png",
		});
	await page.getByText("Explore a sample garage").click();
	if (!process.env.CI)
		await page.screenshot({
			path:
				"test-results/" +
				page.context().browser()?.browserType().name() +
				"-garage.png",
		});
	await page.getByText("Toyota RAV4").click();
	await page.getByText("Log service").click();
	await page.getByLabel("Odometer (km)").fill("89700");
	await page.getByText("Tyres", { exact: true }).click();
	await page.getByText("Save changes").click();
	await expect(page.getByText("Service · 89,700 km")).toBeVisible();
	await expect(page.getByText("300 km remaining")).toBeVisible();
	await page.getByText("Renew", { exact: true }).first().click();
	await page.getByLabel("Expiry date").fill("2035-09-10");
	await page.getByText("Save changes").click();
	await expect(page.getByText("Insurance · Previous")).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(375);
});
test("offline save survives reload and reconnects once", async ({
	page,
	context,
}) => {
	const user = {
		id: crypto.randomUUID(),
		email: "tester@example.org",
		name: "Test",
	};
	// Keep the simulated API inside the page. WebKit can bypass Playwright route
	// interception once the service worker controls a page after an offline reload.
	await page.addInitScript((user) => {
		const original = window.fetch.bind(window);
		window.fetch = async (input, options) => {
			if (input !== "/api/garage") return original(input, options);
			if (!navigator.onLine) throw new TypeError("Offline");
			if (options?.method === "POST") {
				const c = JSON.parse(String(options.body));
				if (c.actor !== user.id)
					return Response.json({ error: "Wrong actor" }, { status: 403 });
				sessionStorage.setItem(
					"posts",
					String(Number(sessionStorage.getItem("posts")) + 1),
				);
				sessionStorage.setItem(
					"cars",
					JSON.stringify([
						{
							...c.action.profile,
							id: c.vehicle,
							revision: 1,
							role: "Owner",
							members: [],
							docs: [],
							readings: [],
							services: [],
							targets: [],
						},
					]),
				);
			}
			return Response.json({
				user,
				cars: JSON.parse(sessionStorage.getItem("cars") || "[]"),
				invites: [],
			});
		};
	}, user);
	await page.goto("/");
	await page.getByText("Add vehicle", { exact: true }).click();
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await context.setOffline(true);
	await page.getByLabel("Vehicle name").fill("Offline vehicle");
	await page.getByLabel("Registration number").fill("TEST-42");
	await page
		.getByRole("dialog")
		.getByText("Add vehicle", { exact: true })
		.last()
		.click();
	await expect(page.getByText(/1 pending/)).toBeVisible();
	await page.reload();
	await expect(page.getByText("Offline vehicle")).toBeVisible();
	await context.setOffline(false);
	await expect(page.getByText(/1 pending/)).toHaveCount(0);
	await expect(page.getByText("Offline vehicle")).toBeVisible();
	expect(await page.evaluate(() => sessionStorage.getItem("posts"))).toBe("1");
});
