import { describe, expect, it } from "vitest";
import { adminPath, adminRoleAllows, isAdminPath, openAdminDoor, parseAdminRoles } from "../src/index.ts";

// The standalone /_admin door shared by Takebase Workers (segudesk-admin contract).

const request = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });
const dev = { ADMIN_STANDALONE: "dev", ADMIN_DEV_EMAIL: "ops@example.test", ADMIN_DEV_ROLE: "support" };

describe("the /_admin door", () => {
	it("does not exist when off, unset or unknown", () => {
		for (const mode of ["off", undefined, "", "on", "DEV"]) {
			expect(openAdminDoor(request("http://localhost/_admin/me"), { ADMIN_STANDALONE: mode })).toMatchObject({
				ok: false,
				status: 404,
			});
		}
	});

	it("admits the local operator in dev mode on localhost only", () => {
		expect(openAdminDoor(request("http://localhost:8787/_admin/me"), dev)).toEqual({
			ok: true,
			actor: { email: "ops@example.test", role: "support" },
		});
		expect(openAdminDoor(request("http://127.0.0.1:8787/_admin/me"), dev).ok).toBe(true);
		for (const url of ["https://takebase.example.com/_admin/me", "http://localhost.evil.test/_admin/me"]) {
			expect(openAdminDoor(request(url), dev)).toEqual({ ok: false, status: 403, reason: "not_local" });
		}
	});

	it("refuses dev mode without a valid local operator", () => {
		const local = request("http://localhost/_admin/me");
		expect(openAdminDoor(local, { ...dev, ADMIN_DEV_ROLE: "owner" }).ok).toBe(false);
		expect(openAdminDoor(local, { ...dev, ADMIN_DEV_EMAIL: "" }).ok).toBe(false);
	});

	it("ignores a browser-sent x-segudesk-actor", () => {
		const forged = { "x-segudesk-actor": JSON.stringify({ email: "boss@example.test", role: "admin" }) };
		expect(openAdminDoor(request("http://localhost/_admin/me", forged), dev)).toEqual({
			ok: true,
			actor: { email: "ops@example.test", role: "support" },
		});
		expect(openAdminDoor(request("http://localhost/_admin/me", forged), { ADMIN_STANDALONE: "off" }).ok).toBe(false);
	});

	it("refuses access mode until the Access check lands (Wave 11.4)", () => {
		const signed = { "cf-access-jwt-assertion": "unverified-placeholder" };
		expect(
			openAdminDoor(request("https://takebase.example.com/_admin/me", signed), { ADMIN_STANDALONE: "access" }),
		).toEqual({ ok: false, status: 403, reason: "access_unavailable" });
	});

	it("matches and strips only the /_admin prefix", () => {
		expect([isAdminPath("/_admin"), isAdminPath("/_admin/api/x"), isAdminPath("/_administrator")]).toEqual([
			true,
			true,
			false,
		]);
		expect([adminPath("/_admin"), adminPath("/_admin/me")]).toEqual(["/", "/me"]);
	});
});

describe("operator roles", () => {
	it("order viewer < support < admin", () => {
		expect(adminRoleAllows("admin", "support")).toBe(true);
		expect(adminRoleAllows("support", "support")).toBe(true);
		expect(adminRoleAllows("support", "admin")).toBe(false);
		expect(adminRoleAllows("viewer", "support")).toBe(false);
	});

	it("come from the ADMIN_ROLES secret, failing closed", () => {
		const roles = parseAdminRoles(
			JSON.stringify({ "Ada@Example.test ": "admin", "bob@example.test": "owner", "not-an-email": "viewer" }),
		);
		expect(roles.roleOf("ada@example.test")).toBe("admin");
		expect(roles.roleOf("bob@example.test")).toBeUndefined();
		expect(roles.roleOf("not-an-email")).toBeUndefined();
		for (const secret of [undefined, "", "{not json", "[]", '"admin"', "null"]) {
			expect(parseAdminRoles(secret).roleOf("ada@example.test")).toBeUndefined();
		}
	});
});
