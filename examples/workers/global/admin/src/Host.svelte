<script lang="ts">
import Access from "./Access.svelte";
import { adminApi, type Operator, type TenantRow } from "./api.ts";
import Backups from "./Backups.svelte";

// The standalone host page (segudesk-admin contract): it plays the role a
// shell would. It reads the operator from /_admin/me, lets them pick a tenant,
// mounts the pages with `apiBase`, `role` and `email`, and answers the pages'
// `desk:toast` and `desk:confirm` events. Roles here only hide buttons; the
// Worker enforces them.
let { apiBase }: { apiBase: string } = $props();

const api = $derived(adminApi(apiBase));

type Toast = { id: number; message: string; kind: "info" | "success" | "error" };
type Confirm = { title: string; message?: string; confirmLabel?: string; respond: (confirmed: boolean) => void };

let operator = $state<Operator | null>(null);
let tenants = $state<TenantRow[]>([]);
let tenantId = $state("");
// The page shown for the chosen tenant.
let page = $state<"access" | "backups">("access");
let failure = $state<string | null>(null);
let toasts = $state<Toast[]>([]);
let confirming = $state<Confirm | null>(null);
let nextToast = 0;
let root = $state<HTMLElement>();

const tenant = $derived(tenants.find((row) => row.id === tenantId) ?? null);

$effect(() => {
	Promise.all([api.me(), api.tenants()])
		.then(([me, rows]) => {
			operator = me;
			tenants = rows;
			tenantId = rows[0]?.id ?? "";
		})
		.catch((error: Error) => {
			failure = error.message;
		});
});

const onToast = (event: Event) => {
	const { message, kind = "info" } = (event as CustomEvent<Omit<Toast, "id">>).detail;
	const id = nextToast++;
	toasts = [...toasts, { id, message, kind }];
	setTimeout(() => {
		toasts = toasts.filter((toast) => toast.id !== id);
	}, 5000);
};

const onConfirm = (event: Event) => {
	confirming = (event as CustomEvent<Confirm>).detail;
};

// The pages' events bubble up to here; their names hold a colon, so they are
// listened to directly rather than through an attribute.
$effect(() => {
	if (!root) return;
	const element = root;
	element.addEventListener("desk:toast", onToast);
	element.addEventListener("desk:confirm", onConfirm);
	return () => {
		element.removeEventListener("desk:toast", onToast);
		element.removeEventListener("desk:confirm", onConfirm);
	};
});

const answer = (confirmed: boolean) => {
	const current = confirming;
	confirming = null;
	current?.respond(confirmed);
};
</script>

<main bind:this={root}>
	<header>
		<h1>Takebase admin</h1>
		{#if operator}
			<p data-testid="operator">{operator.email} <span class="role">{operator.role}</span></p>
		{/if}
	</header>

	{#if failure}
		<p class="error" role="alert" data-testid="host-error">{failure}</p>
	{:else if operator}
		<label>
			Tenant
			<select bind:value={tenantId} data-testid="tenant-picker">
				{#each tenants as row (row.id)}<option value={row.id}>{row.name} ({row.id})</option>{/each}
			</select>
		</label>
		<nav aria-label="Pages">
			<button type="button" aria-pressed={page === "access"} onclick={() => (page = "access")} data-testid="page-access">
				Access
			</button>
			<button type="button" aria-pressed={page === "backups"} onclick={() => (page = "backups")} data-testid="page-backups">
				Backups
			</button>
		</nav>
		{#if tenant}
			{#key `${tenant.id}:${page}`}
				{#if page === "backups"}
					<Backups {api} tenant={tenant} role={operator.role} email={operator.email} />
				{:else}
					<Access {api} tenant={tenant} role={operator.role} email={operator.email} />
				{/if}
			{/key}
		{:else}
			<p>No tenants yet.</p>
		{/if}
	{:else}
		<p>Loading…</p>
	{/if}

	<div class="toasts" aria-live="polite">
		{#each toasts as toast (toast.id)}
			<p class="toast {toast.kind}" data-testid="toast">{toast.message}</p>
		{/each}
	</div>

	{#if confirming}
		<div class="backdrop">
			<div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" data-testid="confirm">
				<h2 id="confirm-title">{confirming.title}</h2>
				{#if confirming.message}<p>{confirming.message}</p>{/if}
				<button type="button" onclick={() => answer(false)}>Cancel</button>
				<button type="button" class="danger" onclick={() => answer(true)}>{confirming.confirmLabel ?? "Confirm"}</button>
			</div>
		</div>
	{/if}
</main>

<style>
	main {
		font-family: system-ui, sans-serif;
		max-width: 64rem;
		margin: 0 auto;
		padding: 1rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	nav {
		display: flex;
		gap: 0.5rem;
		margin-block: 0.75rem;
	}
	nav [aria-pressed="true"] {
		font-weight: bold;
	}
	.role {
		padding: 0.1rem 0.4rem;
		border: 1px solid #888;
		border-radius: 0.25rem;
	}
	.error {
		color: #b00020;
	}
	.toasts {
		position: fixed;
		right: 1rem;
		bottom: 1rem;
		display: grid;
		gap: 0.5rem;
	}
	.toast {
		margin: 0;
		padding: 0.5rem 0.75rem;
		border-radius: 0.25rem;
		background: #333;
		color: #fff;
	}
	.toast.error {
		background: #b00020;
	}
	.toast.success {
		background: #1b5e20;
	}
	.backdrop {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgb(0 0 0 / 40%);
	}
	[role="alertdialog"] {
		background: #fff;
		padding: 1rem 1.5rem;
		border-radius: 0.5rem;
		min-width: 20rem;
	}
	.danger {
		background: #b00020;
		color: #fff;
	}
</style>
