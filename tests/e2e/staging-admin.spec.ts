import { expect, type Page, test } from "@playwright/test";
import { adminUrl, password, users } from "../../ops/staging.ts";

// S-5-4-01 against deployed staging (pnpm staging:e2e, SEGU-222): the admin on
// https://takebase-staging-admin.pages.dev, real Firebase Auth and the deployed
// Workers. `probe` is tenant A's only admin; alice is an agent there, not an
// admin. Members, roles and invitations moved to the global Worker's /_admin
// (Wave 8.3), and Diagnostics, Secrets and Collections to each tenant Worker's
// (Waves 8.6 and 8.7); both are off on staging until their access mode (Wave
// 11.4). What stays is signing in, picking a tenant and signing out.

const signInAs = async (page: Page, name: "probe" | "alice") => {
	await page.goto(adminUrl());
	const form = page.getByTestId("sign-in");
	await form.getByLabel("Email").fill(users[name].email);
	await form.getByLabel("Password").fill(password(name));
	await form.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByTestId("user")).toHaveText(users[name].email);
};

const selectTenantA = (page: Page) =>
	page.getByTestId("tenants").getByRole("button").filter({ hasText: "Tenant A" }).click();

test("the staging admin picks tenant A and signs out", async ({ page }) => {
	await test.step("sign in and select tenant A", async () => {
		await signInAs(page, "probe");
		await selectTenantA(page);
		await expect(page.getByTestId("tenant")).toHaveAttribute("data-tenant", "tenant-a");
		await expect(page.getByTestId("not-admin")).toHaveCount(0);
	});

	await test.step("a reload goes through the SPA fallback", async () => {
		const response = await page.goto(adminUrl());
		expect(response?.status()).toBe(200);
		await expect(page.getByTestId("user")).toHaveText(users.probe.email);
		// The selected tenant lives in memory only, so the screen asks again.
		await expect(page.getByText("Select a tenant to administer.")).toBeVisible();
	});

	await test.step("sign out leaves nothing behind", async () => {
		await page.getByRole("button", { name: "Sign out" }).click();
		await expect(page.getByTestId("sign-in")).toBeVisible();
		await page.reload();
		await expect(page.getByTestId("sign-in")).toBeVisible();
	});
});

test("an agent who is no admin is told so", async ({ page }) => {
	await signInAs(page, "alice");
	await selectTenantA(page);
	await expect(page.getByTestId("not-admin")).toBeVisible();
});
