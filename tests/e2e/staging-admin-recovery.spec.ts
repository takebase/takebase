import { expect, type Page, test } from "@playwright/test";
import { adminUrl, password, signIn, tenants, tenantUrl, users } from "../../ops/staging.ts";

// S-6-5-01 against deployed staging (pnpm staging:e2e, SEGU-227): the admin on
// Cloudflare Pages reads tenant A's secret status. `probe` is tenant A's only
// admin; alice is an agent there. Read-only: it rotates nothing. The Backups
// steps left with the Backups page, which moved to the global Worker's /_admin
// in Wave 8.4 (TAKE-58).

const [tenantA] = tenants;
const refused = "Only an admin of this tenant may do this";

const signInAs = async (page: Page, name: "probe" | "alice") => {
	await page.goto(adminUrl());
	const form = page.getByTestId("sign-in");
	await form.getByLabel("Email").fill(users[name].email);
	await form.getByLabel("Password").fill(password(name));
	await form.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByTestId("user")).toHaveText(users[name].email);
	await page.getByTestId("tenants").getByRole("button").filter({ hasText: "Tenant A" }).click();
};

const screen = (page: Page, name: string) =>
	page.getByRole("navigation", { name: "Screens" }).getByRole("link", { name, exact: true }).click();

test("the staging admin reads secret status; no key or envelope reaches it", async ({ page }) => {
	const answers: string[] = [];
	page.on("response", async (response) => {
		if (!/\/api\/admin\/secrets/.test(response.url())) return;
		answers.push(await response.text().catch(() => ""));
	});
	await signInAs(page, "probe");

	await test.step("secret status", async () => {
		await screen(page, "Secrets");
		await expect(page.getByTestId("secrets-state")).toHaveAttribute("data-state", "ok");
		await page.getByRole("button", { name: "Review rotation" }).click();
		await expect(page.getByTestId("rotation-command")).toHaveText("takebase secrets rotate tenant-a --env staging");
	});

	await test.step("no key or envelope in any answer", async () => {
		expect(answers.length).toBeGreaterThanOrEqual(1);
		for (const answer of answers) {
			expect(answer).not.toMatch(/[A-Za-z0-9+/]{43}=/);
			expect(answer).not.toMatch(/"(c|n)":/);
		}
	});

	await test.step("sign out clears it", async () => {
		await page.getByRole("button", { name: "Sign out" }).click();
		await expect(page.getByTestId("sign-in")).toBeVisible();
		await expect(page.locator("body")).not.toContainText("takebase secrets rotate");
	});
});

test("an agent who is no admin is refused by the staging Workers", async ({ page }) => {
	await signInAs(page, "alice");
	await screen(page, "Secrets");
	await expect(page.getByTestId("secrets-error")).toHaveText(refused);

	const { token } = await signIn(users.alice.email, password("alice"));
	const response = await fetch(`${tenantUrl(tenantA)}/api/admin/secrets`, {
		headers: { authorization: `Bearer ${token}` },
	});
	expect(response.status).toBe(403);
});
