import { env } from "cloudflare:workers";
import type { ErrorEnvelope, TenantDiagnostics } from "@takebase/contracts";
import type { MembershipCheck, MembershipVerifier, RevocationSource } from "@takebase/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.ts";

// The tenant Worker's /_admin door (Wave 8.5, TAKE-54): operators reach the
// tenant's own /api/admin/* handlers at /_admin/api/*, limited by their operator
// role; tenant admins' Firebase access is unchanged.

const tenantAdmin: MembershipCheck = {
	status: "member",
	identity: { id: "uid-carol", provider: "firebase", roles: ["admin"] },
	revision: 1,
};
const global: MembershipVerifier & RevocationSource = {
	verifyMembership: async (token) => (token === "carol" ? tenantAdmin : { status: "invalid_token" }),
	pendingRevocation: async () => null,
	confirmRevocation: async () => {},
	pendingMemberRevocations: async () => [],
	confirmMemberRevocation: async () => {},
};

const asOperator = (role: string, mode = "dev") => ({
	...env,
	GLOBAL: global,
	ADMIN_STANDALONE: mode,
	ADMIN_DEV_EMAIL: "ops@example.test",
	ADMIN_DEV_ROLE: role,
});
const call = (vars: object, path: string, init: RequestInit = {}, host = "http://localhost:8788") =>
	app.fetch(new Request(`${host}${path}`, { headers: { "content-type": "application/json" }, ...init }), vars);
const retryDead = { method: "POST", body: JSON.stringify({ dead: true }) };
const code = async (response: Response) => ((await response.json()) as ErrorEnvelope).error.code;
const deadEvents = async () =>
	(await env.DB.prepare("select count(*) as n from takebase_outbox where status = 'dead'").first<{ n: number }>())?.n;

beforeEach(async () => {
	await env.DB.prepare("delete from takebase_outbox").run();
	await env.DB.prepare(
		"insert into takebase_outbox (id, collection, operation, record_id, created, status, attempts, available_at) values ('evt-dead', 'policies', 'update', 'r1', '2026-12-29T10:00:00.000Z', 'dead', 10, '2026-12-29T10:00:00.000Z')",
	).run();
});

describe("the tenant /_admin door", () => {
	it("does not exist when off, and refuses dev mode off localhost or without an operator", async () => {
		expect((await call({ ...env, GLOBAL: global }, "/_admin/me")).status).toBe(404);
		expect((await call(asOperator("admin", "off"), "/_admin/api/diagnostics")).status).toBe(404);
		expect((await call(asOperator("admin"), "/_admin/me", {}, "https://tenant.example.com")).status).toBe(403);
		expect((await call(asOperator("admin", "access"), "/_admin/me")).status).toBe(403);
		expect((await call({ ...asOperator("admin"), ADMIN_DEV_EMAIL: "" }, "/_admin/me")).status).toBe(403);
	});

	it("tells who the operator is, whatever the browser claims, and names the tenant's area", async () => {
		const me = await call(asOperator("viewer"), "/_admin/me", {
			headers: { "x-segudesk-actor": JSON.stringify({ email: "boss@example.test", role: "admin" }) },
		});
		expect(await me.json()).toEqual({ email: "ops@example.test", role: "viewer" });
		const describe = (await (await call(asOperator("viewer"), "/_admin/api/describe")).json()) as {
			name: string;
			actions: { name: string; minRole: string }[];
		};
		expect(describe.name).toBe(`takebase-local-${env.TENANT_ID}`);
		expect(describe.actions).toContainEqual({ name: "retryOutbox", minRole: "support", dangerous: true });
	});

	it("lets a viewer read this tenant's diagnostics, secrets and collections, but not retry", async () => {
		const diagnostics = await call(asOperator("viewer"), "/_admin/api/diagnostics");
		expect(diagnostics.status).toBe(200);
		expect(((await diagnostics.json()) as TenantDiagnostics).tenantId).toBe(env.TENANT_ID);
		expect((await call(asOperator("viewer"), "/_admin/api/secrets")).status).toBe(200);
		expect((await call(asOperator("viewer"), "/_admin/api/collections")).status).toBe(200);

		const info = vi.spyOn(console, "log");
		const refused = await call(asOperator("viewer"), "/_admin/api/outbox/retry", retryDead);
		expect([refused.status, await code(refused)]).toEqual([403, "forbidden"]);
		expect(await deadEvents()).toBe(1);
		const audit = info.mock.calls.map(([line]) => String(line)).filter((line) => line.includes("admin.action"));
		expect(audit.some((line) => line.includes('"outcome":403') && line.includes('"role":"viewer"'))).toBe(true);
		info.mockRestore();
	});

	it("lets support retry the outbox, recorded as the operator", async () => {
		const info = vi.spyOn(console, "log");
		const response = await call(asOperator("support"), "/_admin/api/outbox/retry", retryDead);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ revived: 1 });
		expect(await deadEvents()).toBe(0);
		const lines = info.mock.calls.map(([line]) => String(line));
		expect(lines.some((line) => line.includes("outbox.retry") && line.includes('"actor":"operator:[email]"'))).toBe(
			true,
		);
		expect(
			lines.some(
				(line) => line.includes("admin.action") && line.includes('"role":"support"') && line.includes('"outcome":200'),
			),
		).toBe(true);
		info.mockRestore();
		expect((await call(asOperator("support"), "/_admin/api/nothing")).status).toBe(404);
	});

	it("lets a viewer read records but write none, and an admin write under the collection's rules", async () => {
		const stamp = "2026-12-31T10:00:00.000Z";
		const id = "0e0e0e0e-0000-4000-8000-000000000061";
		await env.DB.prepare("delete from policies where id = ?").bind(id).run();
		await env.DB.prepare(
			"insert into policies (id, number, holder, status, created, updated) values (?, 'OP-1', 'Operator Holder', 'pending', ?, ?)",
		)
			.bind(id, stamp, stamp)
			.run();
		const records = "/_admin/api/collections/policies/records";
		const patch = { method: "PATCH", body: JSON.stringify({ status: "active" }) };
		const created = {
			method: "POST",
			body: JSON.stringify({ number: "OP-2", holder: "New Holder", status: "pending" }),
		};

		const list = await call(asOperator("viewer"), `${records}?perPage=20&sort=-created`);
		expect(list.status).toBe(200);
		expect(((await list.json()) as { items: { id: string }[] }).items.map((item) => item.id)).toContain(id);
		expect((await call(asOperator("viewer"), `${records}/${id}`)).status).toBe(200);
		for (const [path, init] of [
			[`${records}/${id}`, patch],
			[records, created],
			[`${records}/${id}`, { method: "DELETE" }],
		] as const) {
			const refused = await call(asOperator("support"), path, init);
			expect([refused.status, await code(refused)]).toEqual([403, "forbidden"]);
		}

		const info = vi.spyOn(console, "log");
		const updated = await call(asOperator("admin"), `${records}/${id}`, patch);
		expect(updated.status).toBe(200);
		expect(((await updated.json()) as { status: string }).status).toBe("active");
		// The policies rules still bind the operator: create needs `agent`, delete is denied.
		expect((await call(asOperator("admin"), records, created)).status).toBe(403);
		expect((await call(asOperator("admin"), `${records}/${id}`, { method: "DELETE" })).status).toBe(403);
		const audit = info.mock.calls.map(([line]) => String(line)).filter((line) => line.includes("admin.action"));
		expect(audit.some((line) => line.includes('"action":"PATCH"') && line.includes('"outcome":200'))).toBe(true);
		info.mockRestore();
		const row = await env.DB.prepare("select status from policies where id = ?").bind(id).first<{ status: string }>();
		expect(row?.status).toBe("active");
		expect((await call(asOperator("admin"), "/_admin/api/collections/nothing/records")).status).toBe(404);
		await env.DB.prepare("delete from policies where id = ?").bind(id).run();
	});

	it("leaves tenant admins' Firebase access as it was", async () => {
		const firebase = await call(asOperator("admin"), "/api/admin/diagnostics", {
			headers: { authorization: "Bearer carol" },
		});
		expect(firebase.status).toBe(200);
		// The operator door is not a way into the Firebase routes, nor the reverse.
		expect((await call(asOperator("admin"), "/api/admin/diagnostics")).status).toBe(401);
		expect(
			(
				await call({ ...env, GLOBAL: global }, "/_admin/api/diagnostics", {
					headers: { authorization: "Bearer carol" },
				})
			).status,
		).toBe(404);
	});
});
