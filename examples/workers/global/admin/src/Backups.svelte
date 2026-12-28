<script lang="ts">
import type { TenantBackup, TenantBackupCheck, TenantRestorePlan } from "@takebase/contracts";
import { type AdminApi, type Operator, type TenantRow, toast } from "./api.ts";

// One tenant's backups, moved from the Pages admin (Wave 8.4): manifest
// metadata about this tenant and integrity checks, never backup content.
// Verifying only reads, so it needs no confirmation; `role` hides it from
// viewers, and the Worker refuses it anyway. Restoring and pruning stay
// operator commands this page only shows. The restore review is the global
// Worker's view of the backup alone: unlike the Pages admin, which asked the
// tenant's Worker with the admin's Firebase token, an operator here has none, so
// the tenant's environment, migrations and installed keys are left to the
// operator's dry-run (decided by the human on 2026-12-28, TAKE-58).
let { api, tenant, role }: { api: AdminApi; tenant: TenantRow; role: Operator["role"]; email: string } = $props();

let list = $state<TenantBackup[] | null>(null);
// The last check of each backup, by id.
let checks = $state<Record<string, TenantBackupCheck>>({});
let checking = $state<string | null>(null);
// The restore review on screen, and the backup whose review is loading.
let plan = $state<TenantRestorePlan | null>(null);
let planning = $state<string | null>(null);
let error = $state<string | null>(null);
let loading = $state(false);
let reviewingPrune = $state(false);
let root = $state<HTMLElement>();

const canVerify = $derived(role !== "viewer");

const report = (failure: unknown) => {
	error = (failure as Error).message;
	if (root) toast(root, error, "error");
};

const load = async () => {
	loading = true;
	error = null;
	try {
		list = await api.backups(tenant.id);
	} catch (failure) {
		list = null;
		report(failure);
	} finally {
		loading = false;
	}
};

$effect(() => {
	void load();
});

const verify = async (backupId: string) => {
	checking = backupId;
	error = null;
	try {
		const check = await api.verifyBackup(tenant.id, backupId);
		checks = { ...checks, [backupId]: check };
		if (root) toast(root, `Backup ${backupId}: ${check.status}`, check.status === "verified" ? "success" : "error");
	} catch (failure) {
		report(failure);
	} finally {
		checking = null;
	}
};

// Reads the restore review. It creates nothing; the operator's CLI restores.
const reviewRestore = async (backupId: string) => {
	planning = backupId;
	plan = null;
	error = null;
	try {
		plan = await api.restorePlan(tenant.id, backupId);
	} catch (failure) {
		report(failure);
	} finally {
		planning = null;
	}
};

// The operator command that lists what pruning would delete. Pruning covers the
// whole environment's bucket, so it is not one tenant's page to run.
const pruneCommand = (environment: string) => `takebase backup prune --keep <n> --plan --env ${environment}`;

const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KiB`);
</script>

<section bind:this={root} data-testid="backups" data-tenant={tenant.id}>
	<h2>Backups: {tenant.name}</h2>
	<p>
		Backups that hold this tenant, from their manifests. Only this tenant's parts are shown and no backup content
		reaches this page. Creating, restoring and pruning backups are operator commands.
	</p>
	<button type="button" onclick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>

	{#if error}
		<p class="error" role="alert" data-testid="backups-error">{error}</p>
	{/if}

	{#if list}
		{#if list.length > 0}
			<table data-testid="backup-list">
				<thead>
					<tr><th>Backup</th><th>Created</th><th>Scope</th><th>Parts</th><th>Schema</th><th>Keys</th><th>Check</th></tr>
				</thead>
				<tbody>
					{#each list as backup (backup.backupId)}
						{@const check = checks[backup.backupId]}
						<tr data-backup={backup.backupId} data-status={check?.status ?? "unchecked"}>
							<td><code>{backup.backupId}</code></td>
							<td>{backup.created}</td>
							<td>{backup.scope}</td>
							<td>
								{#each backup.parts as part (part.kind)}
									<span class="part">{part.kind} {size(part.bytes)}</span>
								{/each}
							</td>
							<td>{backup.schemaVersion ?? "none"}</td>
							<td>{backup.keyVersions.length > 0 ? backup.keyVersions.map((v) => `v${v}`).join(", ") : "none"}</td>
							<td>
								{#if canVerify}
									<button type="button" onclick={() => verify(backup.backupId)} disabled={checking !== null}>
										{checking === backup.backupId ? "Verifying…" : "Verify"}
									</button>
								{/if}
								<button type="button" onclick={() => reviewRestore(backup.backupId)} disabled={planning !== null}>
									{planning === backup.backupId ? "Reading…" : "Review restore"}
								</button>
								{#if check}
									<span data-testid="check-status">{check.status}</span>
								{/if}
							</td>
						</tr>
						{#if check}
							<tr class="detail" data-check={backup.backupId}>
								<td colspan="7">
									{#if check.problems.length > 0}
										<ul class="error">
											{#each check.problems as problem (problem)}<li>{problem}</li>{/each}
										</ul>
									{/if}
									<ul>
										{#each check.checked as item (item)}<li>{item}</li>{/each}
									</ul>
									<p>The SQL export is not replayed here: <code>takebase backup verify {backup.backupId}</code> does that.</p>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		{:else}
			<p>No backup holds this tenant.</p>
		{/if}

		{#if plan}
			<div data-testid="restore-plan" data-backup={plan.backupId} data-ready={plan.problems.length === 0}>
				<h3>Restore review: <code>{plan.backupId}</code></h3>
				<p>This review creates nothing. A restore never touches this tenant's own database or secrets.</p>
				<p data-testid="plan-scope">
					It checks the backup only. The tenant Worker's environment, applied migrations and installed data keys are not
					checked here: the operator's dry-run checks them.
				</p>
				<dl>
					<dt>Tenant</dt>
					<dd data-testid="plan-tenant">{plan.tenantId}</dd>
					<dt>Environment</dt>
					<dd data-testid="plan-env">{plan.environment}</dd>
					<dt>New database</dt>
					<dd data-testid="plan-database"><code>{plan.target?.database ?? "unknown"}</code></dd>
					<dt>New secrets namespace</dt>
					<dd data-testid="plan-namespace"><code>{plan.target?.namespace ?? "unknown"}</code></dd>
					<dt>Schema</dt>
					<dd>{plan.schemaVersion ?? "none"}</dd>
					<dt>Encrypted secrets</dt>
					<dd data-testid="plan-secrets">{plan.secrets}</dd>
					<dt>Key versions needed</dt>
					<dd>{plan.keyVersions.map((v) => `v${v}`).join(", ") || "none"}</dd>
				</dl>
				{#if plan.problems.length > 0}
					<p>This backup cannot be restored as it stands:</p>
					<ul class="error" data-testid="plan-problems">
						{#each plan.problems as problem (problem)}<li>{problem}</li>{/each}
					</ul>
				{:else}
					<p data-testid="plan-ok">
						The backup's own checks pass. Only the operator's dry-run also checks the tenant Worker, replays the SQL export
						and opens every secret.
					</p>
				{/if}
				<p>This page cannot restore. The operator checks with the first command and confirms with the second:</p>
				<ol>
					<li><code data-testid="plan-dry-run">{plan.commands.dryRun}</code></li>
					<li><code data-testid="plan-restore">{plan.commands.restore}</code></li>
				</ol>
			</div>
		{/if}

		{#if list.length > 0}
			{@const environment = list[0]?.environment ?? "local"}
			<h3>Pruning</h3>
			<button type="button" onclick={() => (reviewingPrune = !reviewingPrune)} aria-expanded={reviewingPrune}>
				Review pruning
			</button>
			{#if reviewingPrune}
				<div data-testid="prune-review">
					<p>
						Pruning deletes old backups of the whole <strong>{environment}</strong> environment, not only this tenant's, so
						this page cannot do it. It always keeps the newest verified backup of each subject and any backup a recorded
						restore refers to. The operator lists what would go, then confirms there.
					</p>
					<code data-testid="prune-command">{pruneCommand(environment)}</code>
				</div>
			{/if}
		{/if}
	{/if}
</section>

<style>
	dl {
		display: grid;
		grid-template-columns: max-content auto;
		gap: 0.25rem 1rem;
	}
	dd {
		margin: 0;
	}
	table {
		border-collapse: collapse;
		margin-block: 0.5rem;
	}
	th,
	td {
		text-align: left;
		padding: 0.25rem 0.75rem 0.25rem 0;
		vertical-align: top;
	}
	.part {
		margin-right: 0.5rem;
	}
	.error {
		color: #b00020;
	}
</style>
