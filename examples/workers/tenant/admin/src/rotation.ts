import type { TenantSecretsReport } from "@takebase/contracts";

// What the rotation review shows. The browser never rotates: the operator's
// CLI holds the keys file and escrow. A Worker without TAKEBASE_ENV does not
// say its environment, so the review names none and the command keeps a
// placeholder rather than guess one (TAKE-36).
export const rotationEnvironment = (report: TenantSecretsReport) =>
	report.environment ?? "unknown: this Worker does not set TAKEBASE_ENV";

export const rotationCommand = (report: TenantSecretsReport) =>
	`takebase secrets rotate ${report.tenantId} --env ${report.environment ?? "<environment>"}`;
