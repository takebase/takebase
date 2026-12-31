import { expect, type Page, test } from "@playwright/test";
import { adminOrigin, password, signIn, users } from "../fixtures/tenants.ts";

// S-5-4-01 (SEGU-222): the admin (packages/adminui, :5174) in a real browser
// against the local stack. It uses the public SDK only. Its screens moved to the
// Workers' own /_admin: members, roles and invitations to the global Worker's
// (Wave 8.3, tests/e2e/global-admin.spec.ts), and Diagnostics, Secrets and
// Collections to each tenant Worker's (Waves 8.6 and 8.7,
// tests/e2e/tenant-admin.spec.ts). What stays is signing in, picking a tenant
// and signing out.

// Playwright waits for the app (:5173); the admin starts alongside it.
test.beforeAll(async () => {
	await expect(async () => expect((await fetch(adminOrigin)).ok).toBe(true)).toPass({ timeout: 30_000 });
});

const signInAs = async (page: Page, email: string) => {
	await page.goto(adminOrigin);
	const form = page.getByTestId("sign-in");
	await form.getByLabel("Email").fill(email);
	await form.getByLabel("Password").fill(password);
	await form.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByTestId("user")).toHaveText(email);
};

const selectTenant = (page: Page, name: string) =>
	page.getByTestId("tenants").getByRole("button").filter({ hasText: name }).click();

test("an admin picks tenant A, sees where they are no admin, and signs out", async ({ page }) => {
	const carol = await signIn(users.carol.email);

	await test.step("sign in and select tenant A", async () => {
		await signInAs(page, users.carol.email);
		await selectTenant(page, "Tenant A");
		await expect(page.getByTestId("tenant")).toHaveAttribute("data-tenant", "tenant-a");
		await expect(page.getByTestId("not-admin")).toHaveCount(0);
	});

	await test.step("tenant B, where carol is a plain member", async () => {
		await selectTenant(page, "Tenant B");
		await expect(page.getByTestId("tenant")).toHaveAttribute("data-tenant", "tenant-b");
		await expect(page.getByTestId("not-admin")).toBeVisible();
	});

	await test.step("sign out leaves nothing behind", async () => {
		await page.getByRole("button", { name: "Sign out" }).click();
		await expect(page.getByTestId("sign-in")).toBeVisible();
		await expect(page.locator("body")).not.toContainText(carol.uid);
		await page.reload();
		await expect(page.getByTestId("sign-in")).toBeVisible();
	});
});

test("a member who is no admin is told so", async ({ page }) => {
	await signInAs(page, users.bob.email);
	await selectTenant(page, "Tenant A");
	await expect(page.getByTestId("not-admin")).toBeVisible();
	await expect(page.getByRole("link", { name: "Collections" })).toHaveCount(0);
});
