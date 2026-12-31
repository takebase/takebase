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
import { tenantCollections } from "../routes/collections.ts";
import { tenantReadiness } from "../routes/health.ts";

// The tenant Worker's admin core (segudesk-admin contract): one
// `describeAdmin()` and one `handleAdmin(request, path, actor)` for every door.
// Today the only door is /_admin (routes/operator.ts). Paths here are relative
// to the admin base:
// - `/` and `/assets/*`: the host page and its files (Diagnostics and Secrets),
//   built from ../admin into public/_admin by the CLI and served by
//   @takebase/core's `serveAdminPage`;
// - `/api/readiness`: this tenant's dependency readiness (routes/health.ts);
// - `/api/collections/<name>/records[/<id>]`: the tenant's own collection
//   handlers at the same path (routes/collections.ts), under the collection's
//   rules for a tenant `admin`;
// - `/api/<x>`: the tenant's own `/api/admin/<x>` handlers (routes/admin.ts),
//   so nothing is duplicated.
// Each action's minimum operator role is enforced here, whatever the UI shows.

const adminVersion = "0.1.0";

export type AdminAction = { name: string; minRole: AdminRole; dangerous?: boolean };

export const adminActions: AdminAction[] = [
	{ name: "listCollections", minRole: "viewer" },
	{ name: "viewDiagnostics", minRole: "viewer" },
	{ name: "viewReadiness", minRole: "viewer" },
	{ name: "viewSecrets", minRole: "viewer" },
	{ name: "listRecords", minRole: "viewer" },
	{ name: "createRecord", minRole: "admin" },
	{ name: "updateRecord", minRole: "admin" },
	{ name: "retryOutbox", minRole: "support", dangerous: true },
	{ name: "deleteRecord", minRole: "admin", dangerous: true },
];

const fail = (c: Context, status: 403 | 404, code: string, message: string) =>
	c.json({ error: { code, message } }, status);

const operator = (): AdminActor => {
	const value = requestLocals.get("operator");
	if (!value) throw new Error("admin API reached without a door");
	return value;
};

// Reads for viewers, outbox retries for support, anything else (record
// writes included) for admins.
const minRoleOf = (c: Context): AdminRole => {
	if (c.req.method === "GET") return "viewer";
	if (c.req.method === "POST" && c.req.path === "/api/outbox/retry") return "support";
	return "admin";
};

const api = new Hono();

api.use("/api/*", async (c, next) => {
	const actor = operator();
	const action = c.req.method;
	const target = c.req.path;
	const { log } = useContext();
	if (!adminRoleAllows(actor.role, minRoleOf(c))) {
		auditAdminAction(log, actor, action, target, 403);
		return fail(c, 403, "forbidden", "Your admin role does not allow this");
	}
	// The tenant handlers admit only this tenant's `admin` role; the operator
	// passed its own role check above, and is recorded as itself.
	requestLocals.set("auth", { id: `operator:${actor.email}`, provider: "operator", roles: ["admin"] });
	await next();
	if (c.req.method !== "GET") auditAdminAction(log, actor, action, target, c.res.status);
});

// The same request, at the tenant administration's own path.
const forward = (c: Context) => {
	const url = new URL(c.req.url);
	url.pathname = c.req.path.replace(/^\/api\//, "/api/admin/");
	return tenantAdministration.fetch(new Request(url, c.req.raw));
};

// The same request, at the tenant collections' own path.
const records = (c: Context) => tenantCollections.fetch(c.req.raw);

api.get("/api/readiness", async (c) => c.json(await tenantReadiness()));
api.get("/api/collections", forward);
api.get("/api/diagnostics", forward);
api.get("/api/secrets", forward);
api.post("/api/outbox/retry", forward);
api.on(["GET", "POST"], "/api/collections/:name/records", records);
api.on(["GET", "PATCH", "DELETE"], "/api/collections/:name/records/:id", records);
api.all("*", (c) => fail(c, 404, "not_found", "Not found"));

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
