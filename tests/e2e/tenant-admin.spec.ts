/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { addDeadEvent, removeOutboxEvent, tenants, tenantUrl } from "../fixtures/tenants.ts";

// Wave 8.6 (TAKE-60): each tenant Worker's own /_admin in a real browser against
// the local stack, as the operator `takebase dev` lets in (operator@example.test,
// role admin). Diagnostics and Secrets moved here from the Pages admin. Each
// Worker shows only its own tenant: there is no tenant to pick. The viewer and
// support limits are enforced by the Worker and covered by its tests
// (examples/workers/tenant/test/operator-admin.test.ts).

const adminUrl = (port: number) => `${tenantUrl(port)}/_admin/`;
const [tenantA, tenantB] = tenants;

const keyValues = () => {
	const text = readFileSync(new URL("../../ops/.local.env", import.meta.url), "utf8");
	return text
		.split("\n")
		.filter((line) => line.startsWith("DATA_KEY_V"))
		.map((line) => line.slice(line.indexOf("=") + 1).trim())
		.filter((value) => value !== "");
};

const confirm = async (page: Page, answer: string) => {
	const dialog = page.getByTestId("confirm");
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: answer, exact: true }).click();
	await expect(dialog).toHaveCount(0);
};

// The events a test made dead are removed, whatever state they reached.
const made: string[] = [];
test.afterAll(() => {
	for (const id of made) removeOutboxEvent("tenant-a", id);
});

for (const tenant of tenants) {
	test(`${tenant.id}'s /_admin shows only its own diagnostics and secret status`, async ({ page }) => {
		await page.goto(adminUrl(tenant.port));
		await expect(page.getByTestId("operator")).toContainText("operator@example.test");
		await expect(page.getByTestId("tenant-picker")).toHaveCount(0);
		const diagnostics = page.getByTestId("diagnostics");
		await expect(diagnostics).toHaveAttribute("data-tenant", tenant.id);
		await expect(diagnostics.getByTestId("tenant-id")).toHaveText(tenant.id);
		await expect(page.getByTestId("readiness")).toHaveAttribute("data-status", "ok");
		await expect(page.getByTestId("readiness").locator('[data-check="global"]')).toHaveText("ok");
		await expect(page.getByTestId("migrations").locator("li").first()).toBeVisible();

		await page.getByTestId("page-secrets").click();
		await expect(page.getByTestId("secrets")).toHaveAttribute("data-tenant", tenant.id);
		await expect(page.getByTestId("secrets-state")).toHaveAttribute("data-state", "ok");
		const other = tenant.id === tenantA.id ? tenantB.id : tenantA.id;
		await expect(page.locator("body")).not.toContainText(other);
	});
}

test("the operator retries a dead event after confirming", async ({ page }) => {
	const id = `dead-${Date.now().toString(36)}`;
	made.push(id);
	addDeadEvent("tenant-a", id);
	const row = page.getByTestId("dead").locator(`tr[data-event="${id}"]`);

	await page.goto(adminUrl(tenantA.port));
	await expect(row).toBeVisible();
	await row.getByRole("button", { name: "Retry" }).click();
	await confirm(page, "Cancel");
	await expect(row).toBeVisible();

	await row.getByRole("button", { name: "Retry" }).click();
	await confirm(page, "Retry");
	await expect(page.getByTestId("diagnostics-notice")).toHaveText("1 dead event moved back to pending.");
	await expect(row).toHaveCount(0);
});

test("Secrets shows the rotation command, and no key reaches the browser", async ({ page }) => {
	const forbidden = keyValues();
	const answers: string[] = [];
	page.on("response", async (response) => {
		if (!/\/_admin\/api\//.test(response.url())) return;
		answers.push(await response.text().catch(() => ""));
	});

	await page.goto(adminUrl(tenantA.port));
	await page.getByTestId("page-secrets").click();
	await expect(page.getByTestId("secrets-state")).toHaveAttribute("data-state", "ok");
	await page.getByRole("button", { name: "Review rotation" }).click();
	await expect(page.getByTestId("rotation-tenant")).toHaveText("tenant-a");
	await expect(page.getByTestId("rotation-env")).toHaveText("local");
	await expect(page.getByTestId("rotation-command")).toHaveText("takebase secrets rotate tenant-a --env local");
	// The page only reads: no control rotates.
	await expect(page.getByRole("button", { name: /^rotate$/i })).toHaveCount(0);

	expect(forbidden.length).toBeGreaterThanOrEqual(1);
	const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
	expect(answers.length).toBeGreaterThanOrEqual(1);
	for (const text of [await page.content(), stored, ...answers]) {
		for (const value of forbidden) expect(text).not.toContain(value);
	}
	for (const answer of answers) expect(answer).not.toMatch(/[A-Za-z0-9+/]{43}=/);
});
