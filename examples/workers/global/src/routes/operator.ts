import { adminPath, openAdminDoor } from "@takebase/core";
import { Hono } from "hono";
import { describeAdmin, handleAdmin } from "../admin/core.ts";
import { useContext } from "../request-store.ts";
import { fail } from "./caller.ts";

// /_admin/*: the global Worker's standalone admin door (segudesk-admin contract).
// The door in @takebase/core decides who the operator is; everything behind it
// is the admin core (admin/core.ts), reached with the path below "/_admin":
// - GET /_admin/me: the operator, for the host page;
// - GET /_admin/api/describe: the area's description (describeAdmin);
// - GET /_admin and /_admin/: the host page; /_admin/assets/*: its files;
// - /_admin/api/…: the operator API.

const adminBase = "/_admin/";

export const operatorRoutes = new Hono<{ Bindings: CloudflareBindings }>();

operatorRoutes.all("*", async (c) => {
	const door = openAdminDoor(c.req.raw, c.env);
	if (!door.ok) {
		if (door.status === 404) return fail(c, "not_found", "Not found");
		useContext().log.warn("admin.refused", { reason: door.reason, path: c.req.path });
		return fail(c, "forbidden", "The admin door refused this request");
	}
	// Relative URLs on the host page need the trailing slash.
	if (c.req.path === adminBase.slice(0, -1)) return c.redirect(adminBase, 308);
	const path = adminPath(c.req.path);
	if (path === "/me") return c.json(door.actor);
	if (path === "/api/describe" && c.req.method === "GET") return c.json(await describeAdmin());
	return handleAdmin(c.req.raw, path, door.actor);
});
