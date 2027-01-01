/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
	addDeadEvent,
	removeOutboxEvent,
	removePolicy,
	signIn,
	tenants,
	tenantUrl,
	users,
} from "../fixtures/tenants.ts";

// Wave 8.6 (TAKE-60): each tenant Worker's own /_admin in a real browser against
// the local stack, as the operator `takebase dev` lets in (operator@example.test,
// role admin). Diagnostics and Secrets moved here from the Pages admin, and
// Collections in Wave 8.7 (TAKE-61). Each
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

// The events a test made dead, and the policies it made, are removed whatever
// state they reached: the API never deletes a policy.
const made: string[] = [];
const policies: string[] = [];
test.afterAll(() => {
	for (const id of made) removeOutboxEvent("tenant-a", id);
	for (const id of policies) removePolicy("tenant-a", id);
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

test("the operator edits a policy, the rules refuse create and delete, and tenant B never shows it", async ({
	page,
}) => {
	// alice, an agent, stands for an app user who created the policy.
	const alice = await signIn(users.alice.email);
	const number = `OPS-${Date.now().toString(36)}`;
	const response = await fetch(`${tenantUrl(tenantA.port)}/api/collections/policies/records`, {
		method: "POST",
		headers: { authorization: `Bearer ${alice.token}`, "content-type": "application/json" },
		body: JSON.stringify({ number, holder: "Operator Journey", status: "pending" }),
	});
	expect(response.status).toBe(201);
	const { id } = (await response.json()) as { id: string };
	policies.push(id);
	const row = page.getByTestId("records").locator(`tr[data-id="${id}"]`);
	const form = page.getByTestId("record-form");

	await page.goto(adminUrl(tenantA.port));
	await page.getByTestId("page-collections").click();
	const matrix = page.getByTestId("rule-matrix").locator('tr[data-collection="policies"]');
	await expect(matrix.locator('td[data-operation="delete"]')).toHaveText("deny");
	await expect(matrix.locator('td[data-operation="create"]')).toContainText("agent");

	await page.getByTestId("collections").getByRole("button", { name: "policies" }).click();
	await row.getByRole("button", { name: "Edit" }).click();
	await form.getByLabel("status").fill("active");
	await form.getByRole("button", { name: "Save" }).click();
	await expect(form).toHaveCount(0);
	await expect(row).toContainText("active");

	// The page reads again after a write: a 422 shows one message per field.
	await row.getByRole("button", { name: "Edit" }).click();
	await form.getByLabel("status").fill("unknown");
	await form.getByRole("button", { name: "Save" }).click();
	await expect(form.getByTestId("field-error")).toBeVisible();
	await form.getByRole("button", { name: "Cancel" }).click();

	await page.getByRole("button", { name: "New record" }).click();
	await form.getByLabel("number").fill(`${number}-2`);
	await form.getByLabel("holder").fill("Refused Holder");
	await form.getByLabel("status").fill("pending");
	await form.getByRole("button", { name: "Save" }).click();
	await expect(page.getByTestId("collections-error")).toBeVisible();
	await form.getByRole("button", { name: "Cancel" }).click();

	await row.getByRole("button", { name: "Delete" }).click();
	await confirm(page, "Cancel");
	await row.getByRole("button", { name: "Delete" }).click();
	await confirm(page, "Delete");
	await expect(page.getByTestId("collections-error")).toBeVisible();
	await expect(row).toBeVisible();

	await page.goto(adminUrl(tenantB.port));
	await page.getByTestId("page-collections").click();
	await page.getByTestId("collections").getByRole("button", { name: "policies" }).click();
	await expect(page.getByTestId("records")).toBeVisible();
	await expect(page.locator("body")).not.toContainText(number);
	await expect(page.locator(`tr[data-id="${id}"]`)).toHaveCount(0);
});
