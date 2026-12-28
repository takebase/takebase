import { expect, type Page, test } from "@playwright/test";
import { globalPort, signIn, users } from "../fixtures/tenants.ts";

// Wave 8.3 (TAKE-56): the global Worker's own /_admin in a real browser against
// the local stack, as the operator `takebase dev` lets in (operator@example.test,
// role admin). Members, roles and invitations moved here from the Pages admin.
// The operator's role limits (viewer, support) are enforced by the Worker and
// covered by its tests (examples/workers/global/test/operator-admin.test.ts).

const adminUrl = `http://localhost:${globalPort}/_admin/`;

const confirm = async (page: Page, answer: "Cancel" | string) => {
	const dialog = page.getByTestId("confirm");
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: answer, exact: true }).click();
	await expect(dialog).toHaveCount(0);
};

test("the operator manages tenant A's members, roles and invitations through /_admin", async ({ page }) => {
	const carol = await signIn(users.carol.email);
	const bob = await signIn(users.bob.email);
	const role = `ops-${Date.now().toString(36)}`;
	const access = page.getByTestId("access");
	const bobRow = page.getByTestId("members").locator(`tr[data-uid="${bob.uid}"]`);
	const roleRow = page.getByTestId("roles").locator(`tr[data-role="${role}"]`);

	await test.step("the host page shows the operator and every tenant", async () => {
		await page.goto(adminUrl);
		await expect(page.getByTestId("operator")).toContainText("operator@example.test");
		await expect(page.getByTestId("operator")).toContainText("admin");
		await page.getByTestId("tenant-picker").selectOption("tenant-a");
		await expect(access).toHaveAttribute("data-tenant", "tenant-a");
		await expect(page.getByTestId("members").locator(`tr[data-uid="${carol.uid}"]`)).toContainText("admin");
	});

	await test.step("create a role and give it to bob", async () => {
		await page.getByTestId("create-role").getByLabel("Name").fill(role);
		await page.getByTestId("create-role").getByRole("button", { name: "Create role" }).click();
		await expect(roleRow).toBeVisible();
		await page.getByTestId("add-member").getByLabel("User id").fill(bob.uid);
		await page.getByTestId("add-member").getByLabel("Role").selectOption(role);
		await page.getByTestId("add-member").getByRole("button", { name: "Add member" }).click();
		await expect(bobRow).toContainText(role);
		await expect(page.getByTestId("toast").last()).toHaveText("Member added");
	});

	await test.step("a dangerous action does nothing until confirmed", async () => {
		const chip = bobRow.locator(".chip").filter({ hasText: role });
		await chip.getByRole("button", { name: "×" }).click();
		await confirm(page, "Cancel");
		await expect(bobRow).toContainText(role);
		await chip.getByRole("button", { name: "×" }).click();
		await confirm(page, "Remove role");
		await expect(bobRow).not.toContainText(role);
		await expect(bobRow).toContainText("member");
	});

	await test.step("an invitation's token is shown once, then it is revoked", async () => {
		await page.getByTestId("create-invite").getByLabel("Role").selectOption(role);
		await page.getByTestId("create-invite").getByRole("button", { name: "Create invitation" }).click();
		await expect(page.getByTestId("invite-token")).not.toBeEmpty();
		await page.getByTestId("created-invite").getByRole("button", { name: "Done" }).click();
		await expect(page.getByTestId("created-invite")).toHaveCount(0);
		const pending = page.getByTestId("invites").locator('tr[data-state="pending"]').filter({ hasText: role });
		await pending.getByRole("button", { name: "Revoke" }).click();
		await confirm(page, "Revoke");
		await expect(page.getByTestId("invites").locator('tr[data-state="revoked"]').filter({ hasText: role })).toHaveCount(
			1,
		);
	});

	await test.step("the role is deleted once confirmed", async () => {
		await roleRow.getByRole("button", { name: "Delete" }).click();
		await confirm(page, "Delete role");
		await expect(roleRow).toHaveCount(0);
	});

	await test.step("the D1 triggers' refusal reaches the page as its message", async () => {
		const carolRow = page.getByTestId("members").locator(`tr[data-uid="${carol.uid}"]`);
		await carolRow.getByRole("button", { name: "Remove" }).click();
		await confirm(page, "Remove member");
		await expect(page.getByTestId("access-error")).toBeVisible();
		await expect(carolRow).toContainText("admin");
	});
});
