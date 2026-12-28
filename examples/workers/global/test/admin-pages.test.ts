import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { adminCsp } from "../src/admin/core.ts";
import { app } from "../src/app.ts";

// The global Worker's /_admin pages (Wave 8.3): served from the built admin
// (`pnpm run build:admin`, which `pnpm test` runs first) only behind the door,
// the host page under the contract's CSP, the hashed files cached for a year.

const asOperator = (mode = "dev") => ({
	...env,
	ADMIN_STANDALONE: mode,
	ADMIN_DEV_EMAIL: "ops@example.test",
	ADMIN_DEV_ROLE: "viewer",
});
const get = (vars: object, path: string) => app.fetch(new Request(`http://localhost:8787${path}`), vars);

describe("the /_admin pages", () => {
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
			name: string;
			entry: string;
			actions: { name: string; minRole: string; dangerous?: boolean }[];
		};
		expect(description.name).toBe("takebase-local");
		expect(description.entry).toMatch(/^assets\/index-[\w-]+\.js$/);
		expect(description.actions.filter((action) => action.dangerous).map((action) => action.name)).toEqual([
			"removeMember",
			"deleteRole",
			"revokeInvite",
		]);
		const file = await get(asOperator(), `/_admin/${description.entry}`);
		expect(file.status).toBe(200);
		expect(file.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
		expect(await file.text()).not.toMatch(/\beval\s*\(|new Function\s*\(/);
	});

	it("shows nothing when the door is off or refuses", async () => {
		expect((await get(asOperator("off"), "/_admin/")).status).toBe(404);
		expect((await get(asOperator("off"), "/_admin/api/describe")).status).toBe(404);
		const offLocal = await app.fetch(new Request("https://global.example.com/_admin/"), asOperator());
		expect(offLocal.status).toBe(403);
		expect(await offLocal.text()).not.toContain('<div id="admin">');
		expect((await get(asOperator(), "/_admin/manifest.json")).status).toBe(404);
	});
});
