import {
	AuthError,
	authenticateTenantMember,
	browserCors,
	createCollectionRoutes,
	createLogger,
	createRealtimeRoutes,
	rateLimit,
	requestSizeLimit,
} from "@takebase/core";
import { type Context, Hono } from "hono";
import { collections } from "./collections/index.ts";
import { createContext } from "./context.ts";
import { dispatch } from "./dispatch.ts";
import { requestLocals, runInRequest, useContext } from "./request-store.ts";
import { tenantAdministration } from "./routes/admin.ts";
import { healthRoutes } from "./routes/health.ts";
import { operatorRoutes } from "./routes/operator.ts";

// Set per deployment (locally with `wrangler dev --var`); not in wrangler.jsonc.
type BrowserVars = { CORS_ORIGINS?: string };

// Hono throws when there is no ExecutionContext (e.g. app.request in tests).
const executionContext = (c: Context) => {
	try {
		return c.executionCtx;
	} catch {
		return undefined;
	}
};

// The global Worker said this verified user is not a member: end any realtime
// access they still hold, at the revision of that answer.
const revoke = (subject: string, revision: number) => {
	const { realtime, waitUntil, log } = useContext();
	if (!realtime) return;
	waitUntil(
		realtime.revoke(subject, revision).catch((error) => log.error("realtime.revocation_failed", { revision, error })),
	);
};

export const app = new Hono<{ Bindings: CloudflareBindings & BrowserVars }>();

// Browser apps on other origins (CORS_ORIGINS, unset by default). Preflights are
// answered here, before the membership guard.
app.use("*", (c, next) => browserCors(c.env.CORS_ORIGINS)(c, next));
app.use("*", requestSizeLimit);
// Anyone may trigger delivery, and it costs D1, RPC and Firebase calls. Limited
// before the guard, so an invalid token costs nothing more.
for (const path of ["/api/realtime/dispatch", "/api/realtime/reconcile"]) {
	app.use(path, (c, next) => rateLimit(c.env.RATE_LIMITER, c.env.TENANT_ID)(c, next));
}

// Unexpected failures: one redacted log line, and a generic envelope that never
// carries the error itself. Outside a request scope (the composition root
// failed) the line has no request id.
app.onError((error, c) => {
	let log = createLogger({ service: "tenant" });
	try {
		log = useContext().log;
	} catch {}
	log.error("request.unhandled", { method: c.req.method, path: c.req.path, error });
	return c.json({ error: { code: "internal", message: "Internal error" } }, 500);
});

// The tenant's membership guard (Laravel's `auth` middleware): the caller's
// identity comes only from the global Worker's answer for this tenant's own
// TENANT_ID. Headers naming a user, role or tenant are never read.
app.use("*", (c, next) =>
	runInRequest(createContext(c.env, c.req.raw, executionContext(c)), async () => {
		const { membership, tenantId, requestId } = useContext();
		c.header("x-request-id", requestId);
		try {
			const member = await authenticateTenantMember(membership, tenantId, c.req.header("authorization"), {
				notMember: revoke,
			});
			requestLocals.set("auth", member?.identity ?? null);
			requestLocals.set("accessRevision", member?.revision ?? null);
		} catch (error) {
			if (!(error instanceof AuthError)) throw error;
			return c.json({ error: { code: error.code, message: error.message } }, error.status);
		}
		await next();
	}),
);

// Liveness and dependency readiness (routes/health.ts).
app.route("/", healthRoutes);

app.route(
	"/",
	createRealtimeRoutes({
		resolve: () => ({
			auth: requestLocals.get("auth") ?? null,
			accessRevision: requestLocals.get("accessRevision") ?? null,
			adapter: useContext().realtime,
			granted: dispatch,
			tenantId: useContext().tenantId,
			revocations: useContext().revocations,
		}),
	}),
);

// The tenant's administration for its Firebase admins (routes/admin.ts).
app.route("/", tenantAdministration);

// The standalone admin door (segudesk-admin contract): 404 unless ADMIN_STANDALONE
// admits it. It sits behind the membership guard only for the request scope; the
// operator's access comes from the door, never from a Firebase token.
app.route("/_admin", operatorRoutes);

app.route(
	"/",
	createCollectionRoutes({
		registry: collections,
		resolve: () => {
			const { db, now } = useContext();
			return { db, auth: requestLocals.get("auth") ?? null, now };
		},
		committed: dispatch,
	}),
);
