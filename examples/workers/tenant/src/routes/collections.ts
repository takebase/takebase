import { createCollectionRoutes } from "@takebase/core";
import { Hono } from "hono";
import { collections } from "../collections/index.ts";
import { dispatch } from "../dispatch.ts";
import { requestLocals, useContext } from "../request-store.ts";

// The tenant's collections at /api/collections/*: every read and write is
// decided by the collection's own rules for the caller in `auth`. Two doors
// lead here:
// - app.ts mounts it for app users, whose `auth` the membership guard set;
// - the /_admin operator API (admin/core.ts) calls it after its own role check,
//   with `auth` set to the operator as a tenant `admin`.
// Each committed write dispatches its realtime signal, whichever door it came by.
export const tenantCollections = new Hono();

tenantCollections.route(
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
