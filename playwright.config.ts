import { defineConfig } from "@playwright/test";
export default defineConfig({
	testDir: "tests",
	testMatch: "**/*.spec.ts",
	use: {
		baseURL: "http://localhost:3027",
		viewport: { width: 375, height: 780 },
	},
	projects: [
		{ name: "chromium", use: { browserName: "chromium" } },
		{ name: "webkit", use: { browserName: "webkit" } },
	],
});
