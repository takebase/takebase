import { checkReadiness } from "@takebase/core";
import { Hono } from "hono";
import { useContext } from "../request-store.ts";

// Liveness (`GET /health`) and dependency readiness (`GET /health/ready`). The
// operator admin reads the same readiness (admin/core.ts, `/_admin/api/readiness`).

export const checkDatabase = async () => {
	const row = await useContext().db.prepare("select 1 as ok").first<{ ok: number }>();
	return row?.ok === 1;
};

// Secrets readiness: no key installed yet is "unconfigured" (the Worker
// serves without secrets); a key that cannot open KV's canary is an error.
// The check writes the canary on first use, with random bytes only.
const checkSecrets = async () => {
	const { secrets } = useContext();
	if (!secrets) return "unconfigured" as const;
	const state = await secrets.check();
	return state === "ok" ? true : state === "mismatch" ? false : ("unconfigured" as const);
};

// The global check reads this tenant's pending revocation over the RPC binding;
// realtime is only checked for settings, so readiness never signs in to Firebase.
export const tenantReadiness = async () => {
	const { service, tenantId, revocations, realtime, log } = useContext();
	const readiness = await checkReadiness(
		service,
		{
			database: checkDatabase,
			global: async () => {
				await revocations.pendingRevocation(tenantId);
				return true;
			},
			realtime: async () => (realtime ? true : "unconfigured"),
			secrets: checkSecrets,
		},
		log,
	);
	return { ...readiness, tenantId };
};

export const healthRoutes = new Hono();

healthRoutes.get("/health", async (c) => {
	const { service, tenantId } = useContext();
	return c.json({ service, tenantId, status: "ok", database: (await checkDatabase()) ? "ok" : "error" });
});

healthRoutes.get("/health/ready", async (c) => {
	const readiness = await tenantReadiness();
	return c.json(readiness, readiness.status === "error" ? 503 : 200);
});
