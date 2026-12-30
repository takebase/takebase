import { createCollectionAdminRoutes, createDiagnosticsRoutes, createSecretsRoutes } from "@takebase/core";
import { Hono } from "hono";
import { collections } from "../collections/index.ts";
import { dispatch } from "../dispatch.ts";
import { requestLocals, useContext } from "../request-store.ts";

// The tenant's administration at /api/admin/*: Collections list, Diagnostics
// with outbox retry, and Secrets status. Each handler admits the caller in
// `auth` only with this tenant's `admin` role. Two doors lead here:
// - app.ts mounts it for tenant admins, whose `auth` the membership guard set;
// - the /_admin operator API (admin/core.ts) calls it after its own role check,
//   with `auth` set to the operator.
export const tenantAdministration = new Hono();

tenantAdministration.route(
	"/",
	createDiagnosticsRoutes({
		resolve: () => {
			const { db, tenantId, realtime, revocations, log, now } = useContext();
			return {
				auth: requestLocals.get("auth") ?? null,
				db,
				tenantId,
				adapter: realtime,
				revocations,
				log,
				now,
				dispatch,
			};
		},
	}),
);

tenantAdministration.route(
	"/",
	createSecretsRoutes({
		resolve: () => {
			const { tenantId, environment, secrets } = useContext();
			return { auth: requestLocals.get("auth") ?? null, tenantId, environment, secrets };
		},
	}),
);

tenantAdministration.route(
	"/",
	createCollectionAdminRoutes({ registry: collections, resolve: () => ({ auth: requestLocals.get("auth") ?? null }) }),
);
