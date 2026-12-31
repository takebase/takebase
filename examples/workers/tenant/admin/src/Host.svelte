<script lang="ts">
import { adminApi, type Operator } from "./api.ts";
import Collections from "./Collections.svelte";
import Diagnostics from "./Diagnostics.svelte";
import Secrets from "./Secrets.svelte";

// The tenant Worker's standalone host page (segudesk-admin contract): it plays
// the role a shell would. It reads the operator from /_admin/me, mounts the
// pages with `api`, `role` and `email`, and answers the pages' `desk:toast` and
// `desk:confirm` events. There is no tenant picker: this Worker is one tenant.
// Roles here only hide buttons; the Worker enforces them.
let { apiBase }: { apiBase: string } = $props();

const api = $derived(adminApi(apiBase));

type Toast = { id: number; message: string; kind: "info" | "success" | "error" };
type Confirm = { title: string; message?: string; confirmLabel?: string; respond: (confirmed: boolean) => void };

let operator = $state<Operator | null>(null);
let page = $state<"diagnostics" | "secrets" | "collections">("diagnostics");
let failure = $state<string | null>(null);
let toasts = $state<Toast[]>([]);
let confirming = $state<Confirm | null>(null);
let nextToast = 0;
let root = $state<HTMLElement>();

$effect(() => {
	api
		.me()
		.then((me) => {
			operator = me;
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
		<h1>Takebase tenant admin</h1>
		{#if operator}
			<p data-testid="operator">{operator.email} <span class="role">{operator.role}</span></p>
		{/if}
	</header>

	{#if failure}
		<p class="error" role="alert" data-testid="host-error">{failure}</p>
	{:else if operator}
		<nav aria-label="Pages">
			<button
				type="button"
				aria-pressed={page === "diagnostics"}
				onclick={() => (page = "diagnostics")}
				data-testid="page-diagnostics"
			>
				Diagnostics
			</button>
			<button type="button" aria-pressed={page === "secrets"} onclick={() => (page = "secrets")} data-testid="page-secrets">
				Secrets
			</button>
			<button
				type="button"
				aria-pressed={page === "collections"}
				onclick={() => (page = "collections")}
				data-testid="page-collections"
			>
				Collections
			</button>
		</nav>
		{#key page}
			{#if page === "secrets"}
				<Secrets {api} role={operator.role} email={operator.email} />
			{:else if page === "collections"}
				<Collections {api} role={operator.role} email={operator.email} />
			{:else}
				<Diagnostics {api} role={operator.role} email={operator.email} />
			{/if}
		{/key}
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
