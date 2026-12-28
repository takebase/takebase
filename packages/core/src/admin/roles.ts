// Operator roles for a Worker's standalone /_admin door (segudesk-admin contract),
// lowest to highest. They are not tenant roles: an operator administers the
// deployment, and the mapping lives in the Worker's `ADMIN_ROLES` secret.

export const adminRoles = ["viewer", "support", "admin"] as const;
export type AdminRole = (typeof adminRoles)[number];
export type AdminActor = { email: string; role: AdminRole };

export const isAdminRole = (value: unknown): value is AdminRole => adminRoles.includes(value as AdminRole);

// True when `role` is at least `minRole`. Enforced on the server for every action.
export const adminRoleAllows = (role: AdminRole, minRole: AdminRole) =>
	adminRoles.indexOf(role) >= adminRoles.indexOf(minRole);

const maxEntries = 200;
const normalize = (email: string) => email.trim().toLowerCase();

// `ADMIN_ROLES` is a secret JSON object, `{ "<email>": "viewer" | "support" | "admin" }`.
// Emails compare case-insensitively; invalid entries are skipped, and an unset or
// malformed secret grants nothing.
export const parseAdminRoles = (secret: unknown) => {
	const roles = new Map<string, AdminRole>();
	if (typeof secret === "string" && secret.trim() !== "") {
		try {
			const parsed: unknown = JSON.parse(secret);
			if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
				for (const [email, role] of Object.entries(parsed).slice(0, maxEntries)) {
					if (isAdminRole(role) && email.includes("@")) roles.set(normalize(email), role);
				}
			}
		} catch {
			// A malformed secret grants nothing.
		}
	}
	return { roleOf: (email: string): AdminRole | undefined => roles.get(normalize(email)) };
};
