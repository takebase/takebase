<script lang="ts">
import type { TenantDiagnostics } from "@takebase/contracts";
import { type AdminApi, confirmAction, type Operator, type TenantReadiness, toast } from "./api.ts";

// This tenant's readiness and outbox diagnostics, moved from the Pages admin
// (Wave 8.6). The Global Worker row is gone: this Worker's own `global` check
// covers the binding, and `takebase health` checks both Workers. Retrying dead
// events needs the support role; `role` only hides the buttons, and the Worker
// refuses a viewer anyway. A retry asks the host to confirm first.
let { api, role }: { api: AdminApi; role: Operator["role"]; email: string } = $props();

let readiness = $state<TenantReadiness | null>(null);
let report = $state<TenantDiagnostics | null>(null);
// Why a part could not be read, shown next to it.
let errors = $state<{ readiness: string | null; diagnostics: string | null }>({ readiness: null, diagnostics: null });
let notice = $state<string | null>(null);
let loading = $state(false);
let root = $state<HTMLElement>();

const canRetry = $derived(role !== "viewer");

// Why a read failed, for the page.
const reason = (result: PromiseSettledResult<unknown>) =>
	result.status === "rejected" ? (result.reason as Error).message : null;

// Reads both parts at once; each one fails on its own.
const load = async () => {
	loading = true;
	const [ready, diagnostics] = await Promise.allSettled([api.readiness(), api.diagnostics()]);
	readiness = ready.status === "fulfilled" ? ready.value : null;
	report = diagnostics.status === "fulfilled" ? diagnostics.value : null;
	errors = { readiness: reason(ready), diagnostics: reason(diagnostics) };
	loading = false;
};

$effect(() => {
	void load();
});

// Moves dead events back to pending (by id, or all of them), then reads again.
const retry = async (ids?: string[]) => {
	if (!root) return;
	const what = ids ? "this dead event" : "every dead event";
	if (!(await confirmAction(root, "Retry delivery", `Move ${what} back to pending?`, "Retry"))) return;
	notice = null;
	errors.diagnostics = null;
	try {
		const { revived } = await api.retryOutbox(ids ? { ids } : { dead: true });
		notice = `${revived} dead event${revived === 1 ? "" : "s"} moved back to pending.`;
		toast(root, notice, "success");
		await load();
	} catch (failure) {
		errors.diagnostics = (failure as Error).message;
		toast(root, errors.diagnostics, "error");
	}
};
</script>

<section bind:this={root} data-testid="diagnostics" data-tenant={report?.tenantId ?? readiness?.tenantId ?? ""}>
	<h2>Diagnostics{#if report}: <span data-testid="tenant-id">{report.tenantId}</span>{/if}</h2>
	<button type="button" onclick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>

	<h3>Readiness</h3>
	{#if readiness}
		<dl data-testid="readiness" data-status={readiness.status}>
			<dt>Status</dt>
			<dd>{readiness.status}</dd>
			{#each Object.entries(readiness.checks) as [name, state] (name)}
				<dt>{name}</dt>
				<dd data-check={name}>{state}</dd>
			{/each}
		</dl>
	{:else}
		<p class="error">{errors.readiness ?? "…"}</p>
	{/if}

	{#if notice}
		<p role="status" data-testid="diagnostics-notice">{notice}</p>
	{/if}
	{#if errors.diagnostics}
		<p class="error" role="alert" data-testid="diagnostics-error">{errors.diagnostics}</p>
	{/if}

	{#if report}
		<h3>Outbox</h3>
		<dl data-testid="outbox">
			<dt>Pending</dt>
			<dd data-count="pending">{report.outbox.counts.pending}</dd>
			<dt>Delivered</dt>
			<dd data-count="delivered">{report.outbox.counts.delivered}</dd>
			<dt>Dead</dt>
			<dd data-count="dead">{report.outbox.counts.dead}</dd>
			<dt>Oldest pending</dt>
			<dd>{report.outbox.oldestPending ?? "none"}</dd>
		</dl>

		<h4>Dead events</h4>
		{#if report.outbox.dead.length > 0}
			{#if canRetry}
				<button type="button" onclick={() => retry()} data-testid="retry-all">Retry all dead events</button>
			{:else}
				<p data-testid="retry-hidden">Retrying needs the support role.</p>
			{/if}
			<table data-testid="dead">
				<thead>
					<tr><th>Seq</th><th>Collection</th><th>Operation</th><th>Attempts</th><th>Created</th><th></th></tr>
				</thead>
				<tbody>
					{#each report.outbox.dead as event (event.id)}
						<tr data-event={event.id}>
							<td>{event.seq}</td>
							<td>{event.collection}</td>
							<td>{event.operation}</td>
							<td>{event.attempts}</td>
							<td>{event.created}</td>
							<td>
								{#if canRetry}<button type="button" onclick={() => retry([event.id])}>Retry</button>{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<p>No dead events.</p>
		{/if}

		<h3>Realtime</h3>
		<dl data-testid="realtime-diagnostics">
			<dt>Configured</dt>
			<dd>{report.realtime ? "yes" : "no"}</dd>
			<dt>Revocations owed to this tenant</dt>
			<dd data-testid="revocations">
				{#if report.revocations}
					tenant: {report.revocations.tenant ?? "none"}, members: {report.revocations.members}
				{:else}
					unknown (the global Worker did not answer)
				{/if}
			</dd>
		</dl>

		<h3>Migrations</h3>
		<ol data-testid="migrations">
			{#each report.migrations as migration (migration)}<li><code>{migration}</code></li>{/each}
		</ol>
	{/if}
</section>

<style>
	table {
		border-collapse: collapse;
		margin-block: 0.5rem;
	}
	th,
	td {
		text-align: left;
		padding: 0.25rem 0.75rem 0.25rem 0;
	}
	dl {
		display: grid;
		grid-template-columns: max-content auto;
		gap: 0.25rem 1rem;
	}
	dd {
		margin: 0;
	}
	.error {
		color: #b00020;
	}
</style>
