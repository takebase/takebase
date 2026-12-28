/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { adminOrigin, password, signIn, tenants, tenantUrl, users } from "../fixtures/tenants.ts";

// S-6-5-01 (SEGU-227): in a real browser against the local stack, an admin
// sees the protected secret status; nobody else gets it; sign-out clears it;
// and no key reaches the DOM, browser storage or network. The Backups steps
// moved to the global Worker's /_admin in Wave 8.4 (global-admin.spec.ts).

const tenantA = tenantUrl(tenants.find(({ id }) => id === "tenant-a")?.port ?? 0);
const refused = "Only an admin of this tenant may do this";

const keyValues = () => {
	const text = readFileSync(new URL("../../ops/.local.env", import.meta.url), "utf8");
	return text
		.split("\n")
		.filter((line) => line.startsWith("DATA_KEY_V"))
		.map((line) => line.slice(line.indexOf("=") + 1).trim())
		.filter((value) => value !== "");
};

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
const screen = (page: Page, name: string) =>
	page.getByRole("navigation", { name: "Screens" }).getByRole("link", { name, exact: true }).click();

// Everything the browser keeps, as text. Firebase's session is in IndexedDB.
const storedText = (page: Page) =>
	page.evaluate(async () => {
		const stores = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
		for (const { name } of await indexedDB.databases()) {
			if (!name) continue;
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open(name);
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			for (const store of db.objectStoreNames) {
				const rows = await new Promise<unknown[]>((resolve, reject) => {
					const all = db.transaction(store).objectStore(store).getAll();
					all.onsuccess = () => resolve(all.result);
					all.onerror = () => reject(all.error);
				});
				stores.push(JSON.stringify(rows));
			}
			db.close();
		}
		return stores.join("\n");
	});

test("an admin sees secret status; nothing private stays or leaks", async ({ page }) => {
	const forbidden = keyValues();
	const answers: string[] = [];
	page.on("response", async (response) => {
		if (!/\/api\/admin\/secrets/.test(response.url())) return;
		answers.push(await response.text().catch(() => ""));
	});

	await test.step("sign in and read the secret status", async () => {
		await signInAs(page, users.carol.email);
		await selectTenant(page, "Tenant A");
		await screen(page, "Secrets");
		await expect(page.getByTestId("secrets")).toHaveAttribute("data-tenant", "tenant-a");
		await expect(page.getByTestId("secrets-state")).toHaveAttribute("data-state", "ok");
		await page.getByRole("button", { name: "Review rotation" }).click();
		await expect(page.getByTestId("rotation-tenant")).toHaveText("tenant-a");
		await expect(page.getByTestId("rotation-env")).toHaveText("local");
		await expect(page.getByTestId("rotation-command")).toHaveText("takebase secrets rotate tenant-a --env local");
		// The page only reads: no control rotates.
		for (const name of [/^rotate$/i, /^confirm$/i]) {
			await expect(page.getByRole("button", { name })).toHaveCount(0);
		}
	});

	await test.step("no key reached the browser", async () => {
		const seen = [await page.content(), await storedText(page), ...answers];
		expect(answers.length).toBeGreaterThanOrEqual(1);
		for (const text of seen) {
			for (const value of forbidden) expect(text).not.toContain(value);
		}
		for (const answer of answers) expect(answer).not.toMatch(/[A-Za-z0-9+/]{43}=/);
	});

	await test.step("another tenant's Secrets screen refuses a member who is no admin there", async () => {
		await selectTenant(page, "Tenant B");
		await expect(page.getByTestId("secrets-error")).toHaveText(refused);
		await expect(page.getByTestId("secrets-state")).toHaveCount(0);
	});

	await test.step("sign out clears the private metadata", async () => {
		await selectTenant(page, "Tenant A");
		await expect(page.getByTestId("secrets-state")).toHaveAttribute("data-state", "ok");
		await page.getByRole("button", { name: "Sign out" }).click();
		await expect(page.getByTestId("sign-in")).toBeVisible();
		await expect(page.locator("body")).not.toContainText("takebase secrets rotate");
	});
});

test("a member who is no admin is refused by the Workers, in the admin and directly", async ({ page }) => {
	await signInAs(page, users.bob.email);
	await selectTenant(page, "Tenant A");
	await screen(page, "Secrets");
	await expect(page.getByTestId("secrets-error")).toHaveText(refused);
	await expect(page.getByTestId("secrets-state")).toHaveCount(0);

	const { token } = await signIn(users.bob.email);
	const authorization = `Bearer ${token}`;
	expect((await fetch(`${tenantA}/api/admin/secrets`, { headers: { authorization } })).status).toBe(403);
});
