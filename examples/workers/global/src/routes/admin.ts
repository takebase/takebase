import type { MemberRemoval, TenantBackupList } from "@takebase/contracts";
import {
	actorOf,
	checkTenantBackup,
	createAdministrationService,
	listTenantBackups,
	planTenantRestore,
} from "@takebase/core";
import { type Context, Hono } from "hono";
import { requestLocals, useContext } from "../request-store.ts";
import { fail, handled, jsonBody, unauthenticated, verifiedCaller } from "./caller.ts";

// …/tenants/:tenantId/…: one tenant's administration. The handlers below sit
// behind two guards and are never mounted without one:
// - /api/admin/tenants: holders of that tenant's built-in `admin` role, signed
//   in with Firebase, and only for that tenant (the guard in this file);
// - /_admin/api/tenants: the deployment's operators, through the Worker's own
//   /_admin door (routes/operator.ts).
// Every change is audited with the guard's actor; the D1 triggers refuse
// undeclared roles and the removal of a tenant's last admin.

const service = () => {
	const { db, now } = useContext();
	return createAdministrationService(db, now);
};
// Set by the guard before any handler runs.
const actor = () => {
	const value = requestLocals.get("actor");
	if (!value) throw new Error("admin route reached without its guard");
	return value;
};
const tenantOf = (c: Context) => c.req.param("tenantId") ?? "";

export const tenantAdministration = new Hono<{ Bindings: CloudflareBindings }>();

tenantAdministration.get(
	"/:tenantId/members",
	handled(async (c) => c.json({ members: await service().listMembers(tenantOf(c)) })),
);

tenantAdministration.post(
	"/:tenantId/members",
	handled(async (c) => {
		const { uid, role } = await jsonBody(c);
		await service().addMember(actor(), tenantOf(c), uid, role);
		return c.json({ uid, role }, 201);
	}),
);

tenantAdministration.delete(
	"/:tenantId/members/:uid",
	handled(async (c) => {
		const tenantId = tenantOf(c);
		await service().removeMember(actor(), tenantId, c.req.param("uid"), c.req.query("role"));
		const url = await service().tenantUrl(tenantId);
		const body: MemberRemoval = { reconcile: `${url}/api/realtime/reconcile` };
		return c.json(body);
	}),
);

tenantAdministration.get(
	"/:tenantId/roles",
	handled(async (c) => c.json({ roles: await service().listRoles(tenantOf(c)) })),
);

tenantAdministration.post(
	"/:tenantId/roles",
	handled(async (c) => {
		const { name } = await jsonBody(c);
		await service().createRole(actor(), tenantOf(c), name);
		return c.json({ name }, 201);
	}),
);

tenantAdministration.delete(
	"/:tenantId/roles/:name",
	handled(async (c) => {
		await service().deleteRole(actor(), tenantOf(c), c.req.param("name"));
		return c.json({ deleted: c.req.param("name") });
	}),
);

tenantAdministration.get(
	"/:tenantId/invites",
	handled(async (c) => c.json({ invites: await service().listInvites(tenantOf(c)) })),
);

tenantAdministration.post(
	"/:tenantId/invites",
	handled(async (c) => {
		const { role, expiresInHours } = await jsonBody(c);
		return c.json(await service().createInvite(actor(), tenantOf(c), role, expiresInHours ?? 72), 201);
	}),
);

tenantAdministration.delete(
	"/:tenantId/invites/:id",
	handled(async (c) => {
		await service().revokeInvite(actor(), tenantOf(c), c.req.param("id") ?? "");
		return c.json({ revoked: c.req.param("id") });
	}),
);

// ---- backups (SEGU-227) -------------------------------------------------------
// Read-only: this tenant's backups, described from their manifests, and an
// integrity check of this tenant's objects. A backup that does not hold this
// tenant answers 404 like an unknown one. Restore and prune stay with the
// operator's CLI.

const backupBucket = (c: Context) => {
	const { backups } = useContext();
	return backups ?? fail(c, "unavailable", "No backup bucket is bound to this Worker");
};

tenantAdministration.get(
	"/:tenantId/backups",
	handled(async (c) => {
		const bucket = backupBucket(c);
		if (bucket instanceof Response) return bucket;
		const body: TenantBackupList = { backups: await listTenantBackups(bucket, tenantOf(c)) };
		return c.json(body);
	}),
);

tenantAdministration.post(
	"/:tenantId/backups/:backupId/verify",
	handled(async (c) => {
		const bucket = backupBucket(c);
		if (bucket instanceof Response) return bucket;
		const check = await checkTenantBackup(bucket, c.req.param("backupId") ?? "", tenantOf(c));
		if (check === null) return fail(c, "not_found", "No such backup for this tenant");
		useContext().log.info("backup.verify", {
			actor: actor(),
			tenantId: tenantOf(c),
			backupId: check.backupId,
			status: check.status,
		});
		return c.json(check);
	}),
);

// A review only: it creates nothing, and no route restores or prunes.
tenantAdministration.get(
	"/:tenantId/backups/:backupId/restore-plan",
	handled(async (c) => {
		const bucket = backupBucket(c);
		if (bucket instanceof Response) return bucket;
		const plan = await planTenantRestore(bucket, c.req.param("backupId") ?? "", tenantOf(c));
		if (plan === null) return fail(c, "not_found", "No such backup for this tenant");
		return c.json(plan);
	}),
);

// The Firebase guard: a valid accepted token, holding `admin` in this active
// tenant. An unknown tenant looks the same as one the caller does not administer.
export const adminRoutes = new Hono<{ Bindings: CloudflareBindings }>()
	.use("/:tenantId/*", async (c, next) => {
		const caller = await verifiedCaller(c);
		if (caller === null) return unauthenticated(c);
		if (!(await service().isAdmin(caller, c.req.param("tenantId")))) {
			return fail(c, "forbidden", "Only an admin of this tenant may do this");
		}
		requestLocals.set("actor", actorOf(caller));
		await next();
	})
	.route("/", tenantAdministration);
