import { type AdminDoorVars, adminPath, openAdminDoor } from "@takebase/core";
import { Hono } from "hono";
import { describeAdmin, handleAdmin } from "../admin/core.ts";
import { useContext } from "../request-store.ts";

// /_admin/*: the tenant Worker's standalone admin door (segudesk-admin
// contract), the same door as the global Worker's. The door in @takebase/core
// decides who the operator is; everything behind it is the admin core
// (admin/core.ts), reached with the path below "/_admin":
// - GET /_admin/me: the operator;
// - GET /_admin/api/describe: the area's description (describeAdmin);
// - /_admin/api/…: the operator API.

export const operatorRoutes = new Hono<{ Bindings: CloudflareBindings & AdminDoorVars }>();

operatorRoutes.all("*", async (c) => {
	const door = openAdminDoor(c.req.raw, c.env);
	if (!door.ok) {
		if (door.status === 404) return c.json({ error: { code: "not_found", message: "Not found" } }, 404);
		useContext().log.warn("admin.refused", { reason: door.reason, path: c.req.path });
		return c.json({ error: { code: "forbidden", message: "The admin door refused this request" } }, 403);
	}
	const path = adminPath(c.req.path);
	if (path === "/me") return c.json(door.actor);
	if (path === "/api/describe" && c.req.method === "GET") return c.json(await describeAdmin());
	return handleAdmin(c.req.raw, path, door.actor);
});
