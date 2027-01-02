<script lang="ts">
import type { TenantSecretsReport } from "@takebase/contracts";
import type { AdminApi, Operator } from "./api.ts";
import { rotationCommand, rotationEnvironment } from "./rotation.ts";

// This tenant's secret status, moved from the Pages admin (Wave 8.6): key state
// and metadata only, never a value or key. The page only reads; rotation stays
// an operator command it shows but never runs.
let { api }: { api: AdminApi; role: Operator["role"]; email: string } = $props();

const states = {
	ok: "The installed key opens the stored secrets.",
	unconfigured: "No data key is configured for this tenant.",
	missing_key: "A key version is configured but its key is not installed.",
	mismatch: "The installed key does not open what is stored.",
} as const;

let report = $state<TenantSecretsReport | null>(null);
let error = $state<string | null>(null);
let loading = $state(false);
let reviewing = $state(false);

const load = async () => {
	loading = true;
	error = null;
	try {
		report = await api.secrets();
	} catch (failure) {
		report = null;
		error = (failure as Error).message;
	} finally {
		loading = false;
	}
};

$effect(() => {
	void load();
});
</script>

<section data-testid="secrets" data-tenant={report?.tenantId ?? ""}>
	<h2>Secrets{#if report}: <span data-testid="tenant-id">{report.tenantId}</span>{/if}</h2>
	<p>Values and keys never reach this page: it shows key state and metadata only.</p>
	<button type="button" onclick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>

	{#if error}
		<p class="error" role="alert" data-testid="secrets-error">{error}</p>
	{/if}

	{#if report}
		{@const current = report}
		{@const behind = current.secrets.filter(({ keyVersion }) => keyVersion !== current.activeKeyVersion).length}
		<dl data-testid="secrets-state" data-state={current.state}>
			<dt>State</dt>
			<dd>{current.state}: {states[current.state]}</dd>
			<dt>Active key version</dt>
			<dd data-testid="active-key">{current.activeKeyVersion ?? "none"}</dd>
			<dt>Installed key versions</dt>
			<dd data-testid="installed-keys">{current.installedKeyVersions.join(", ") || "none"}</dd>
			<dt>On an older key</dt>
			<dd data-testid="behind">{behind}</dd>
		</dl>

		<h3>Stored secrets</h3>
		{#if current.secrets.length > 0}
			<table data-testid="secret-list">
				<thead><tr><th>Purpose</th><th>Name</th><th>Key version</th><th>Updated</th></tr></thead>
				<tbody>
					{#each current.secrets as secret (`${secret.purpose}/${secret.name}`)}
						<tr data-secret={`${secret.purpose}/${secret.name}`}>
							<td>{secret.purpose}</td>
							<td>{secret.name}</td>
							<td>{secret.keyVersion}</td>
							<td>{secret.updated}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<p>No secrets are stored.</p>
		{/if}

		<h3>Key rotation</h3>
		<button type="button" onclick={() => (reviewing = !reviewing)} aria-expanded={reviewing}>Review rotation</button>
		{#if reviewing}
			<div data-testid="rotation-review">
				<dl>
					<dt>Tenant</dt>
					<dd data-testid="rotation-tenant">{current.tenantId}</dd>
					<dt>Environment</dt>
					<dd data-testid="rotation-env">{rotationEnvironment(current)}</dd>
					<dt>Effect</dt>
					<dd>
						A new key replaces version {current.activeKeyVersion ?? "none"}, every secret is re-encrypted and verified,
						then the old key is retired.
					</dd>
				</dl>
				<p>
					This page cannot rotate keys: the operator runs the rotation with the keys file and escrow, and confirms it
					there.
				</p>
				<code data-testid="rotation-command">{rotationCommand(current)}</code>
			</div>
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
	}
	.error {
		color: #b00020;
	}
</style>
