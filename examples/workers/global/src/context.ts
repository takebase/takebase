import {
	type BackupBucket,
	createLogger,
	firebaseProvider,
	firebaseSettings,
	type IdentityProvider,
	type Logger,
	requestIdOf,
} from "@takebase/core";

// Composition root: settings, service clients and per-request values.
export type AppContext = {
	service: "global";
	db: D1Database;
	// The environment's backup bucket (SEGU-227), read-only by type: tenant
	// admins see their own tenant's backups. Null without a BACKUPS binding.
	backups: BackupBucket | null;
	// The identity adapter that verifies bearer tokens (Firebase).
	identity: IdentityProvider;
	clientIp: string | null;
	// The correlation id, returned as `x-request-id` and on every log line.
	requestId: string;
	log: Logger;
	now: Date;
	// The built /_admin pages (ASSETS binding, admin/core.ts), null when this
	// Worker has none, and the admin area's name (`takebase-<env>`).
	adminAssets: Fetcher | null;
	adminArea: string;
};

// Optional here: a Worker without the admin pages has neither.
type AdminBindings = { ASSETS?: Fetcher; ADMIN_AREA?: string };

// firebaseSettings throws on an unsafe emulator configuration, so a
// misconfigured Worker fails every request instead of trusting unsigned tokens.
export const createContext = (env: CloudflareBindings, request?: Request): AppContext => {
	const requestId = requestIdOf(request);
	return {
		service: "global",
		db: env.DB,
		backups: env.BACKUPS ?? null,
		identity: firebaseProvider(firebaseSettings(env)),
		clientIp: request?.headers.get("cf-connecting-ip") ?? null,
		requestId,
		log: createLogger({ service: "global", requestId }),
		now: new Date(),
		adminAssets: (env as AdminBindings).ASSETS ?? null,
		adminArea: (env as AdminBindings).ADMIN_AREA || "takebase",
	};
};
