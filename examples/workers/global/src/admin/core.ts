import {
	type AdminActor,
	type AdminRole,
	adminEntry,
	adminRoleAllows,
	auditAdminAction,
	serveAdminPage,
} from "@takebase/core";
import { type Context, Hono } from "hono";
import { requestLocals, useContext } from "../request-store.ts";
import { tenantAdministration } from "../routes/admin.ts";
import { fail } from "../routes/caller.ts";

// The global Worker's admin core (segudesk-admin contract): one
// `describeAdmin()` and one `handleAdmin(request, path, actor)` for every door.
// Today the only door is /_admin (routes/operator.ts); a Segudesk door would call
// the same two functions. Paths here are relative to the admin base:
// - `/` and `/assets/*`: the host page and its files, served by @takebase/core's
//   `serveAdminPage` (the contract's CSP, caching, 404 until built);
// - `/api/tenants` and `/api/tenants/:tenantId/…`: the operator API, with each
//   action's minimum role enforced here, whatever the UI shows.
// The pages are built from ../admin into public/_admin by Wrangler's build step.

export { adminCsp } from "@takebase/core";

const adminVersion = "0.1.0";

export type AdminAction = { name: string; minRole: AdminRole; dangerous?: boolean };

export const adminActions: AdminAction[] = [
	{ name: "listTenants", minRole: "viewer" },
	{ name: "listAccess", minRole: "viewer" },
	{ name: "addMember", minRole: "admin" },
	{ name: "removeMember", minRole: "admin", dangerous: true },
	{ name: "createRole", minRole: "admin" },
	{ name: "deleteRole", minRole: "admin", dangerous: true },
	{ name: "createInvite", minRole: "admin" },
	{ name: "revokeInvite", minRole: "admin", dangerous: true },
	{ name: "listBackups", minRole: "viewer" },
	{ name: "verifyBackup", minRole: "support" },
];

const operator = (): AdminActor => {
	const value = requestLocals.get("operator");
	if (!value) throw new Error("admin API reached without a door");
	return value;
};

// Reads for viewers, backup checks for support, every other change for admins.
const minRoleOf = (c: Context): AdminRole => {
	if (c.req.method === "GET") return "viewer";
	if (c.req.method === "POST" && /\/backups\/[^/]+\/verify$/.test(c.req.path)) return "support";
	return "admin";
};

const api = new Hono();

api.get("/api/tenants", async (c) => {
	const { results } = await useContext()
		.db.prepare("select id, name, status from tenants order by id")
		.all<{ id: string; name: string; status: string }>();
	return c.json({ tenants: results });
});

api.use("/api/tenants/:tenantId/*", async (c, next) => {
	const actor = operator();
	const action = c.req.method;
	const target = c.req.path;
	if (!adminRoleAllows(actor.role, minRoleOf(c))) {
		auditAdminAction(useContext().log, actor, action, target, 403);
		return fail(c, "forbidden", "Your admin role does not allow this");
	}
	const tenant = await useContext()
		.db.prepare("select 1 as ok from tenants where id = ?")
		.bind(c.req.param("tenantId"))
		.first();
	if (tenant === null) return fail(c, "not_found", "No such tenant");
	requestLocals.set("actor", `operator:${actor.email}`);
	await next();
	if (c.req.method !== "GET") auditAdminAction(useContext().log, actor, action, target, c.res.status);
});

api.route("/api/tenants", tenantAdministration);
api.all("*", (c) => fail(c, "not_found", "Not found"));

export const describeAdmin = async () => ({
	api: "1.x",
	name: useContext().adminArea,
	title: "Takebase",
	version: adminVersion,
	entry: await adminEntry(useContext().adminAssets),
	actions: adminActions,
});

export const handleAdmin = async (request: Request, path: string, actor: AdminActor): Promise<Response> => {
	const page = await serveAdminPage(useContext().adminAssets, path);
	if (page) return page;
	requestLocals.set("operator", actor);
	const url = new URL(request.url);
	url.pathname = path;
	return api.fetch(new Request(url, request));
};
