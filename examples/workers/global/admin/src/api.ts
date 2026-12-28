import type {
	AdminInvite,
	AdminMember,
	AdminRole,
	CreatedInvite,
	TenantBackup,
	TenantBackupCheck,
	TenantRestorePlan,
} from "@takebase/contracts";

// The admin pages' only way to the Worker: JSON calls relative to `apiBase`
// ("/_admin/" standalone), so the same pages can later run under another host.
// The Worker decides every request; a refusal comes back as its message.

export type Operator = { email: string; role: "viewer" | "support" | "admin" };
export type TenantRow = { id: string; name: string; status: string };

// A refused or failed call: the Worker's message, and its HTTP status.
export type AdminApiError = Error & { status: number };

const apiError = (status: number, message: string): AdminApiError => Object.assign(new Error(message), { status });

const call = async <T>(apiBase: string, path: string, init?: { method: string; body?: unknown }): Promise<T> => {
	const response = await fetch(`${apiBase}${path}`, {
		method: init?.method ?? "GET",
		headers: init?.body === undefined ? {} : { "content-type": "application/json" },
		body: init?.body === undefined ? undefined : JSON.stringify(init.body),
	});
	const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
	if (!response.ok) throw apiError(response.status, body?.error?.message ?? `Request failed (${response.status})`);
	return body as T;
};

const tenantPath = (tenantId: string, rest: string) => `api/tenants/${encodeURIComponent(tenantId)}/${rest}`;

export const adminApi = (apiBase: string) => ({
	me: () => call<Operator>(apiBase, "me"),
	tenants: async () => (await call<{ tenants: TenantRow[] }>(apiBase, "api/tenants")).tenants,
	members: async (tenantId: string) =>
		(await call<{ members: AdminMember[] }>(apiBase, tenantPath(tenantId, "members"))).members,
	addMember: (tenantId: string, uid: string, role: string) =>
		call(apiBase, tenantPath(tenantId, "members"), { method: "POST", body: { uid, role } }),
	removeMember: (tenantId: string, uid: string, role?: string) =>
		call(
			apiBase,
			tenantPath(tenantId, `members/${encodeURIComponent(uid)}${role ? `?role=${encodeURIComponent(role)}` : ""}`),
			{ method: "DELETE" },
		),
	roles: async (tenantId: string) => (await call<{ roles: AdminRole[] }>(apiBase, tenantPath(tenantId, "roles"))).roles,
	createRole: (tenantId: string, name: string) =>
		call(apiBase, tenantPath(tenantId, "roles"), { method: "POST", body: { name } }),
	deleteRole: (tenantId: string, name: string) =>
		call(apiBase, tenantPath(tenantId, `roles/${encodeURIComponent(name)}`), { method: "DELETE" }),
	invites: async (tenantId: string) =>
		(await call<{ invites: AdminInvite[] }>(apiBase, tenantPath(tenantId, "invites"))).invites,
	createInvite: (tenantId: string, role: string, expiresInHours?: number) =>
		call<CreatedInvite>(apiBase, tenantPath(tenantId, "invites"), { method: "POST", body: { role, expiresInHours } }),
	revokeInvite: (tenantId: string, id: string) =>
		call(apiBase, tenantPath(tenantId, `invites/${encodeURIComponent(id)}`), { method: "DELETE" }),
	backups: async (tenantId: string) =>
		(await call<{ backups: TenantBackup[] }>(apiBase, tenantPath(tenantId, "backups"))).backups,
	verifyBackup: (tenantId: string, backupId: string) =>
		call<TenantBackupCheck>(apiBase, tenantPath(tenantId, `backups/${encodeURIComponent(backupId)}/verify`), {
			method: "POST",
		}),
	restorePlan: (tenantId: string, backupId: string) =>
		call<TenantRestorePlan>(apiBase, tenantPath(tenantId, `backups/${encodeURIComponent(backupId)}/restore-plan`)),
});

export type AdminApi = ReturnType<typeof adminApi>;

// Events to the host page (segudesk-admin contract), so a page never knows
// which host it runs in: a toast, and a confirmation before a dangerous action.
export const toast = (from: Element, message: string, kind: "info" | "success" | "error" = "info") =>
	from.dispatchEvent(new CustomEvent("desk:toast", { detail: { message, kind }, bubbles: true, composed: true }));

export const confirmAction = (from: Element, title: string, message: string, confirmLabel: string) =>
	new Promise<boolean>((resolve) => {
		const detail = {
			title,
			message,
			confirmLabel,
			dangerous: true,
			respond: (confirmed: boolean) => resolve(confirmed),
		};
		from.dispatchEvent(new CustomEvent("desk:confirm", { detail, bubbles: true, composed: true }));
	});
