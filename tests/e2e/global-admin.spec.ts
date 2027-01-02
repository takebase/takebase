import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { catalogText, removeFixtureBackups, writeFixtureBackup } from "../fixtures/recovery-fixture.ts";
import { globalPort, signIn, tenants, tenantUrl, users } from "../fixtures/tenants.ts";

// Wave 8.3 (TAKE-56): the global Worker's own /_admin in a real browser against
// the local stack, as the operator `takebase dev` lets in (operator@example.test,
// role admin). Members, roles and invitations moved here from the Pages admin,
// and backups in Wave 8.4 (TAKE-58).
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

const tenantA = tenantUrl(tenants.find(({ id }) => id === "tenant-a")?.port ?? 0);

type Fixture = Awaited<ReturnType<typeof writeFixtureBackup>>;

const keyValues = () =>
	readFileSync(new URL("../../ops/.local.env", import.meta.url), "utf8")
		.split("\n")
		.filter((line) => line.startsWith("DATA_KEY_V"))
		.map((line) => line.slice(line.indexOf("=") + 1).trim())
		.filter((value) => value !== "");

// A disposable backup in local R2, with tenant A's real migrations and key version.
const writeFixture = async (): Promise<Fixture> => {
	const { token } = await signIn(users.carol.email);
	const read = async <T>(path: string) => {
		const response = await fetch(`${tenantA}${path}`, { headers: { authorization: `Bearer ${token}` } });
		expect(response.ok, path).toBe(true);
		return (await response.json()) as T;
	};
	const { migrations } = await read<{ migrations: string[] }>("/api/admin/diagnostics");
	const { activeKeyVersion } = await read<{ activeKeyVersion: number }>("/api/admin/secrets");
	return writeFixtureBackup(new Date(), migrations, activeKeyVersion);
};

test("the operator verifies tenant A's backup and reviews its restore through /_admin; nothing private leaks", async ({
	page,
}) => {
	const good = await writeFixture();
	try {
		const forbidden = [...good.markers, ...keyValues()];
		const answers: string[] = [];
		page.on("response", async (response) => {
			if (!/\/_admin\/api\/tenants\/[^/]+\/backups/.test(response.url())) return;
			answers.push(await response.text().catch(() => ""));
		});
		const before = await catalogText();
		const row = page.getByTestId("backup-list").locator(`tr[data-backup="${good.backupId}"]`);

		await test.step("the Backups page lists tenant A's backups", async () => {
			await page.goto(adminUrl);
			await page.getByTestId("tenant-picker").selectOption("tenant-a");
			await page.getByTestId("page-backups").click();
			await expect(page.getByTestId("backups")).toHaveAttribute("data-tenant", "tenant-a");
			await expect(row).toBeVisible();
		});

		await test.step("verify a fixture backup", async () => {
			await row.getByRole("button", { name: "Verify" }).click();
			await expect(row).toHaveAttribute("data-status", "verified");
			await expect(page.getByTestId("toast").last()).toHaveText(`Backup ${good.backupId}: verified`);
		});

		await test.step("review a read-only restore plan with the exact target", async () => {
			const restoreId = `${good.backupId.toLowerCase()}-tenant-a`;
			await row.getByRole("button", { name: "Review restore" }).click();
			const plan = page.getByTestId("restore-plan");
			await expect(plan).toHaveAttribute("data-backup", good.backupId);
			await expect(plan).toHaveAttribute("data-ready", "true");
			await expect(page.getByTestId("plan-tenant")).toHaveText("tenant-a");
			await expect(page.getByTestId("plan-env")).toHaveText("local");
			await expect(page.getByTestId("plan-database")).toHaveText(
				`examples/workers/tenant/.wrangler/restore-${restoreId}`,
			);
			await expect(page.getByTestId("plan-restore")).toHaveText(
				`takebase backup restore ${good.backupId} --tenant tenant-a --confirm local --env local`,
			);
			// The tenant Worker's own checks are left to the operator's dry-run (TAKE-58).
			await expect(page.getByTestId("plan-scope")).toContainText("the operator's dry-run checks them");
		});

		await test.step("pruning is only reviewed", async () => {
			await page.getByRole("button", { name: "Review pruning" }).click();
			await expect(page.getByTestId("prune-command")).toHaveText("takebase backup prune --keep <n> --plan --env local");
			// The page only reads: no control restores or prunes.
			for (const name of [/^restore$/i, /^prune$/i, /^confirm$/i]) {
				await expect(page.getByRole("button", { name })).toHaveCount(0);
			}
		});

		await test.step("no key, envelope or backup content reached the browser", async () => {
			expect(answers.length).toBeGreaterThanOrEqual(3);
			for (const text of [await page.content(), ...answers]) {
				for (const value of forbidden) expect(text).not.toContain(value);
			}
			for (const answer of answers) expect(answer).not.toMatch(/[A-Za-z0-9+/]{43}=/);
			expect(await catalogText()).toBe(before);
		});
	} finally {
		await removeFixtureBackups([good]);
	}
});
