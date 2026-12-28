import type { Logger } from "../diagnostics/log.ts";
import { type AdminActor, isAdminRole } from "./roles.ts";

// The standalone /_admin door of the segudesk-admin contract, shared by every
// Takebase Worker. It only works out who the operator is; each Worker serves its
// own admin behind it. `ADMIN_STANDALONE` picks the mode:
// - "off" (the default) and any unknown value: the door does not exist (404);
// - "dev": local only. The actor comes from ADMIN_DEV_EMAIL/ADMIN_DEV_ROLE, which
//   `takebase dev` sets, and only requests to localhost or 127.0.0.1 are admitted;
// - "access": the Cloudflare Access check (Wave 11.4). Until it lands, refused.
// A browser-sent `x-segudesk-actor` is never read here: that header is trusted
// only on the Segudesk entrypoint, which this door is not.

export const adminPrefix = "/_admin";

export type AdminDoorVars = {
	ADMIN_STANDALONE?: string;
	ADMIN_DEV_EMAIL?: string;
	ADMIN_DEV_ROLE?: string;
};

export type AdminDoorResult =
	| { ok: true; actor: AdminActor }
	| { ok: false; status: 403 | 404; reason: "door_off" | "not_local" | "access_unavailable" | "no_actor" };

const localHosts = new Set(["localhost", "127.0.0.1"]);

export const isAdminPath = (pathname: string) => pathname === adminPrefix || pathname.startsWith(`${adminPrefix}/`);

// The path below /_admin, as the admin core sees it ("/" for the door itself).
export const adminPath = (pathname: string) => pathname.slice(adminPrefix.length) || "/";

export const openAdminDoor = (request: Request, vars: AdminDoorVars): AdminDoorResult => {
	switch (vars.ADMIN_STANDALONE) {
		case "dev": {
			if (!localHosts.has(new URL(request.url).hostname)) return { ok: false, status: 403, reason: "not_local" };
			const email = vars.ADMIN_DEV_EMAIL?.trim() ?? "";
			const role = vars.ADMIN_DEV_ROLE?.trim();
			if (!email.includes("@") || !isAdminRole(role)) return { ok: false, status: 403, reason: "no_actor" };
			return { ok: true, actor: { email, role } };
		}
		case "access":
			return { ok: false, status: 403, reason: "access_unavailable" };
		default:
			return { ok: false, status: 404, reason: "door_off" };
	}
};

// One line per operator action in standalone mode: who, what, on what, and the
// outcome. Nothing secret goes in `target`.
export const auditAdminAction = (log: Logger, actor: AdminActor, action: string, target: string, outcome: number) =>
	log.info("admin.action", { email: actor.email, role: actor.role, action, target, outcome });
