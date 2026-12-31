import { env } from "cloudflare:workers";
import { adminCsp, type MembershipVerifier, type RevocationSource } from "@takebase/core";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.ts";

// The tenant Worker's /_admin pages (Wave 8.6, TAKE-60): Diagnostics and Secrets,
// served from the built admin (`pnpm run build:admin`, which `pnpm test` runs
// first) only behind the door, with this tenant's own readiness for viewers.

const global: MembershipVerifier & RevocationSource = {
	verifyMembership: async () => ({ status: "invalid_token" }),
	pendingRevocation: async () => null,
	confirmRevocation: async () => {},
	pendingMemberRevocations: async () => [],
	confirmMemberRevocation: async () => {},
};
const asOperator = (mode = "dev") => ({
	...env,
	GLOBAL: global,
	ADMIN_STANDALONE: mode,
	ADMIN_DEV_EMAIL: "ops@example.test",
	ADMIN_DEV_ROLE: "viewer",
});
const get = (vars: object, path: string, host = "http://localhost:8788") =>
	app.fetch(new Request(`${host}${path}`), vars);

describe("the tenant /_admin pages", () => {
	it("serves the host page under the contract CSP, never cached", async () => {
		const response = await get(asOperator(), "/_admin/");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-security-policy")).toBe(adminCsp);
		expect(response.headers.get("cache-control")).toBe("no-cache");
		const html = await response.text();
		expect(html).toContain('<div id="admin">');
		expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
	});

	it("sends /_admin to /_admin/ so the page's relative paths work", async () => {
		const response = await get(asOperator(), "/_admin");
		expect(response.status).toBe(308);
		expect(response.headers.get("location")).toMatch(/\/_admin\/$/);
	});

	it("describes the area with the built entry, and serves that file immutable", async () => {
		const description = (await (await get(asOperator(), "/_admin/api/describe")).json()) as {
			entry: string;
			actions: { name: string; dangerous?: boolean }[];
		};
		expect(description.entry).toMatch(/^assets\/index-[\w-]+\.js$/);
		expect(description.actions.filter((action) => action.dangerous).map((action) => action.name)).toEqual([
			"retryOutbox",
			"deleteRecord",
		]);
		const file = await get(asOperator(), `/_admin/${description.entry}`);
		expect(file.status).toBe(200);
		expect(file.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
		expect(await file.text()).not.toMatch(/\beval\s*\(|new Function\s*\(/);
	});

	it("answers a viewer with this tenant's own readiness", async () => {
		const response = await get(asOperator(), "/_admin/api/readiness");
		expect(response.status).toBe(200);
		const readiness = (await response.json()) as { tenantId: string; checks: Record<string, string> };
		expect(readiness.tenantId).toBe(env.TENANT_ID);
		expect(Object.keys(readiness.checks).sort()).toEqual(["database", "global", "realtime", "secrets"]);
	});

	it("says the pages are not built when the Worker has none", async () => {
		const response = await get({ ...asOperator(), ASSETS: undefined }, "/_admin/");
		expect(response.status).toBe(404);
		expect(await response.text()).toContain("not built");
		expect((await get({ ...asOperator(), ASSETS: undefined }, "/_admin/api/describe")).status).toBe(200);
	});

	it("shows nothing when the door is off or refuses", async () => {
		expect((await get(asOperator("off"), "/_admin/")).status).toBe(404);
		const offLocal = await get(asOperator(), "/_admin/", "https://tenant.example.com");
		expect(offLocal.status).toBe(403);
		expect(await offLocal.text()).not.toContain('<div id="admin">');
		expect((await get(asOperator(), "/_admin/manifest.json")).status).toBe(404);
	});
});
