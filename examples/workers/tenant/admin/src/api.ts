import type {
	AdminCollectionList,
	CollectionRecord,
	FieldErrors,
	ListEnvelope,
	OutboxRetryRequest,
	OutboxRetryResult,
	Readiness,
	TenantDiagnostics,
	TenantSecretsReport,
} from "@takebase/contracts";

// The admin pages' only way to the tenant Worker: JSON calls relative to
// `apiBase` ("/_admin/" standalone), so the same pages can later run under
// another host. The Worker decides every request; a refusal comes back as its
// message. Every answer is this Worker's own tenant: there is no tenant to pick.

export type Operator = { email: string; role: "viewer" | "support" | "admin" };
export type TenantReadiness = Readiness & { tenantId: string };

// A refused or failed call: the Worker's message, its HTTP status, and on a
// 422 one message per field.
export type AdminApiError = Error & { status: number; fields: FieldErrors };

const apiError = (status: number, message: string, fields: FieldErrors = {}): AdminApiError =>
	Object.assign(new Error(message), { status, fields });

const call = async <T>(apiBase: string, path: string, init?: { method: string; body?: unknown }): Promise<T> => {
	const response = await fetch(`${apiBase}${path}`, {
		method: init?.method ?? "GET",
		headers: init?.body === undefined ? {} : { "content-type": "application/json" },
		body: init?.body === undefined ? undefined : JSON.stringify(init.body),
	});
	const body = (await response.json().catch(() => null)) as {
		error?: { message?: string; fields?: FieldErrors };
	} | null;
	if (!response.ok)
		throw apiError(response.status, body?.error?.message ?? `Request failed (${response.status})`, body?.error?.fields);
	return body as T;
};

export const adminApi = (apiBase: string) => ({
	me: () => call<Operator>(apiBase, "me"),
	readiness: () => call<TenantReadiness>(apiBase, "api/readiness"),
	diagnostics: () => call<TenantDiagnostics>(apiBase, "api/diagnostics"),
	retryOutbox: (request: OutboxRetryRequest) =>
		call<OutboxRetryResult>(apiBase, "api/outbox/retry", { method: "POST", body: request }),
	secrets: () => call<TenantSecretsReport>(apiBase, "api/secrets"),
	collections: async () => (await call<AdminCollectionList>(apiBase, "api/collections")).collections,
	records: (collection: string, query: { page: number; perPage: number; sort: string }) => {
		const search = new URLSearchParams({ page: String(query.page), perPage: String(query.perPage) });
		if (query.sort) search.set("sort", query.sort);
		return call<ListEnvelope<CollectionRecord>>(apiBase, `${recordsPath(collection)}?${search}`);
	},
	createRecord: (collection: string, data: Record<string, unknown>) =>
		call<CollectionRecord>(apiBase, recordsPath(collection), { method: "POST", body: data }),
	updateRecord: (collection: string, id: string, data: Record<string, unknown>) =>
		call<CollectionRecord>(apiBase, `${recordsPath(collection)}/${encodeURIComponent(id)}`, {
			method: "PATCH",
			body: data,
		}),
	deleteRecord: (collection: string, id: string) =>
		call<unknown>(apiBase, `${recordsPath(collection)}/${encodeURIComponent(id)}`, { method: "DELETE" }),
});

const recordsPath = (collection: string) => `api/collections/${encodeURIComponent(collection)}/records`;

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

// The operator command that rotates this tenant's key, for the review. The
// browser never rotates: the operator's CLI holds the keys file and escrow. A
// Worker without TAKEBASE_ENV does not say its environment, so the command
// keeps a placeholder rather than guess one.
export const rotationCommand = (report: TenantSecretsReport) =>
	`takebase secrets rotate ${report.tenantId} --env ${report.environment ?? "<environment>"}`;
