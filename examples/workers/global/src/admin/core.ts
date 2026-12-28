import { type AdminActor, type AdminRole, adminRoleAllows, auditAdminAction } from "@takebase/core";
import { type Context, Hono } from "hono";
import { requestLocals, useContext } from "../request-store.ts";
import { tenantAdministration } from "../routes/admin.ts";
import { fail } from "../routes/caller.ts";

// The global Worker's admin core (segudesk-admin contract): one
// `describeAdmin()` and one `handleAdmin(request, path, actor)` for every door.
// Today the only door is /_admin (routes/operator.ts); a Segudesk door would call
// the same two functions. Paths here are relative to the admin base:
// - `/`: the host page, under the contract's CSP and never cached;
// - `/assets/*`: the built, hashed files, cached for a year;
// - `/api/tenants` and `/api/tenants/:tenantId/…`: the operator API, with each
//   action's minimum role enforced here, whatever the UI shows.
// The pages are built from ../admin into public/_admin by Wrangler's build step.

export const adminCsp =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const immutable = "public, max-age=31536000, immutable";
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

const notBuilt = () =>
	Response.json({ error: { code: "not_found", message: "The admin pages are not built" } }, { status: 404 });

// A file from the built admin, read through the ASSETS binding.
const builtFile = (path: string) => {
	const { adminAssets } = useContext();
	return adminAssets ? adminAssets.fetch(new URL(`/_admin${path}`, "https://assets.invalid")) : null;
};

const hostPage = async () => {
	const page = await builtFile("/");
	if (!page?.ok) return notBuilt();
	const response = new Response(page.body, page);
	response.headers.set("content-security-policy", adminCsp);
	response.headers.set("cache-control", "no-cache");
	return response;
};

const hashedFile = async (path: string) => {
	const file = await builtFile(path);
	if (!file?.ok) return notBuilt();
	const response = new Response(file.body, file);
	response.headers.set("cache-control", immutable);
	return response;
};

// The built host page's module, from the Vite manifest (null until built).
const entry = async () => {
	const manifest = await builtFile("/manifest.json");
	if (!manifest?.ok) return null;
	const files = (await manifest.json()) as Record<string, { file?: string; isEntry?: boolean }>;
	return files["index.html"]?.file ?? null;
};

export const describeAdmin = async () => ({
	api: "1.x",
	name: useContext().adminArea,
	title: "Takebase",
	version: adminVersion,
	entry: await entry(),
	actions: adminActions,
});

export const handleAdmin = async (request: Request, path: string, actor: AdminActor): Promise<Response> => {
	if (path === "/") return hostPage();
	if (path.startsWith("/assets/")) return hashedFile(path);
	requestLocals.set("operator", actor);
	const url = new URL(request.url);
	url.pathname = path;
	return api.fetch(new Request(url, request));
};
