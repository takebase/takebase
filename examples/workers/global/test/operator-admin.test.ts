import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.ts";
import { addMember, addTenant, emulatorToken } from "./fixtures.ts";

// The global Worker's /_admin door (Wave 8.2): operators reach the same tenant
// administration as tenant admins, limited by their operator role.

const asOperator = (role: string, mode = "dev") => ({
	...env,
	ADMIN_STANDALONE: mode,
	ADMIN_DEV_EMAIL: "ops@example.test",
	ADMIN_DEV_ROLE: role,
});
const call = (vars: object, path: string, method = "GET", body?: unknown, host = "http://localhost:8787") =>
	app.fetch(
		new Request(`${host}${path}`, {
			method,
			headers: body === undefined ? {} : { "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		}),
		vars,
	);
const all = async (sql: string) => (await env.DB.prepare(sql).all()).results;

describe("the global /_admin door", () => {
	it("does not exist when off, and refuses dev mode off localhost", async () => {
		expect((await call(env, "/_admin/me")).status).toBe(404);
		expect((await call(asOperator("admin", "off"), "/_admin/api/tenants")).status).toBe(404);
		expect((await call(asOperator("admin"), "/_admin/me", "GET", undefined, "https://global.example.com")).status).toBe(
			403,
		);
		expect((await call(asOperator("admin", "access"), "/_admin/me")).status).toBe(403);
	});

	it("tells the host page who the operator is, whatever the browser claims", async () => {
		const response = await app.fetch(
			new Request("http://localhost:8787/_admin/me", {
				headers: { "x-segudesk-actor": JSON.stringify({ email: "boss@example.test", role: "admin" }) },
			}),
			asOperator("viewer"),
		);
		expect(await response.json()).toEqual({ email: "ops@example.test", role: "viewer" });
	});

	it("lets an operator administer any tenant, audited as the operator", async () => {
		await addTenant("op-acme");
		await addMember("op-acme", "ada", "admin");
		const tenants = (await (await call(asOperator("viewer"), "/_admin/api/tenants")).json()) as {
			tenants: { id: string }[];
		};
		expect(tenants.tenants.map(({ id }) => id)).toContain("op-acme");

		const members = "/_admin/api/tenants/op-acme/members";
		expect((await call(asOperator("viewer"), members)).status).toBe(200);
		await env.DB.prepare(
			"insert into tenant_roles (tenant_id, name, created) values ('op-acme', 'agent', 'now')",
		).run();
		expect((await call(asOperator("admin"), members, "POST", { uid: "bob", role: "agent" })).status).toBe(201);
		expect(await all("select actor, action from audit_events where tenant_id = 'op-acme'")).toEqual([
			{ actor: "operator:ops@example.test", action: "member.add" },
		]);
		expect((await call(asOperator("admin"), "/_admin/api/tenants/op-nobody/members")).status).toBe(404);
	});

	it("enforces each action's minimum role on the server", async () => {
		await addTenant("op-hooli");
		const base = "/_admin/api/tenants/op-hooli";
		expect((await call(asOperator("viewer"), `${base}/members`, "POST", { uid: "x", role: "admin" })).status).toBe(403);
		expect((await call(asOperator("support"), `${base}/roles`, "POST", { name: "agent" })).status).toBe(403);
		expect((await call(asOperator("viewer"), `${base}/backups/b1/verify`, "POST")).status).toBe(403);
		// Support may check a backup: past the role check, an unknown backup is 404.
		expect((await call(asOperator("support"), `${base}/backups/20261227-000000-aaaaaaaa/verify`, "POST")).status).toBe(
			404,
		);
		expect(await all("select count(*) as n from audit_events where tenant_id = 'op-hooli'")).toEqual([{ n: 0 }]);
	});

	it("leaves tenant admins' Firebase access as it was", async () => {
		await addTenant("op-globex");
		await addMember("op-globex", "carol", "admin");
		const firebase = await app.fetch(
			new Request("https://global.local/api/admin/tenants/op-globex/members", {
				headers: { authorization: `Bearer ${emulatorToken("carol")}` },
			}),
			asOperator("admin"),
		);
		expect(firebase.status).toBe(200);
		// The operator door is not a way into the Firebase routes, nor the reverse.
		expect((await call(asOperator("admin"), "/api/admin/tenants/op-globex/members")).status).toBe(401);
	});
});
