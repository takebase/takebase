import { type AdminActor, createRequestStore } from "@takebase/core";
import type { AppContext } from "./context.ts";

// Typed per-request locals; add fields here, never free-form keys.
export type RequestLocals = {
	// Who a tenant-administration change is audited as, set by its guard:
	// `<provider>:<subject>` for a tenant admin, `operator:<email>` for an operator.
	actor: string;
	// The operator let in by the /_admin door, for the admin API (admin/core.ts).
	operator: AdminActor;
};

export const { runInRequest, useContext, requestLocals } = createRequestStore<AppContext, RequestLocals>();
