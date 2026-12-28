import { type AdminActor, type AdminRole, adminRoleAllows, auditAdminAction, openAdminDoor } from "@takebase/core";
import { type Context, Hono } from "hono";
import { requestLocals, useContext } from "../request-store.ts";
import { tenantAdministration } from "./admin.ts";
import { fail } from "./caller.ts";

// /_admin/*: the global Worker's standalone admin door (segudesk-admin contract),
// area `takebase-<env>`. The door in @takebase/core decides who the operator is;
// this file serves the operator API behind it:
// - GET /_admin/me: the operator, for the host page;
// - GET /_admin/api/tenants: every tenant;
// - /_admin/api/tenants/:tenantId/…: the same tenant-administration handlers as
//   /api/admin/tenants, audited as `operator:<email>`.
// Each action's minimum role is enforced here, whatever the UI shows.

const operator = (): AdminActor => {
	const value = requestLocals.get("operator");
	if (!value) throw new Error("operator route reached without the door");
	return value;
};

// Reads for viewers, backup checks for support, every other change for admins.
const minRoleOf = (c: Context): AdminRole => {
	if (c.req.method === "GET") return "viewer";
	if (c.req.method === "POST" && /\/backups\/[^/]+\/verify$/.test(c.req.path)) return "support";
	return "admin";
};

export const operatorRoutes = new Hono<{ Bindings: CloudflareBindings }>();

operatorRoutes.use("*", async (c, next) => {
	const door = openAdminDoor(c.req.raw, c.env);
	if (!door.ok) {
		if (door.status === 404) return fail(c, "not_found", "Not found");
		useContext().log.warn("admin.refused", { reason: door.reason, path: c.req.path });
		return fail(c, "forbidden", "The admin door refused this request");
	}
	requestLocals.set("operator", door.actor);
	await next();
});

operatorRoutes.get("/me", (c) => c.json(operator()));

operatorRoutes.get("/api/tenants", async (c) => {
	const { results } = await useContext()
		.db.prepare("select id, name, status from tenants order by id")
		.all<{ id: string; name: string; status: string }>();
	return c.json({ tenants: results });
});

operatorRoutes.use("/api/tenants/:tenantId/*", async (c, next) => {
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

operatorRoutes.route("/api/tenants", tenantAdministration);
operatorRoutes.all("*", (c) => fail(c, "not_found", "Not found"));
