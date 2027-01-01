<script lang="ts">
import type { AdminCollection, CollectionRecord, FieldErrors, ListEnvelope } from "@takebase/contracts";
import { type AdminApi, type AdminApiError, confirmAction, type Operator, toast } from "./api.ts";
import RuleMatrix from "./RuleMatrix.svelte";

// This tenant's collections and their records, moved from the Pages admin
// (Wave 8.7). Every read and write goes through /_admin/api/*, where the
// tenant's own collection handlers decide it under the collection's rules for
// a tenant `admin`; a refusal is shown as it came. There is no realtime: the
// page reads again after each write. Writing needs the admin role; `role` only
// hides the buttons, and the Worker refuses anyone else anyway. A delete asks
// the host to confirm first.
let { api, role }: { api: AdminApi; role: Operator["role"]; email: string } = $props();

const perPage = 20;

let list = $state<AdminCollection[]>([]);
let loaded = $state(false);
let open = $state<AdminCollection | null>(null);
let records = $state<ListEnvelope<CollectionRecord> | null>(null);
let page = $state(1);
let sort = $state("-created");
let error = $state<string | null>(null);
let fields = $state<FieldErrors>({});
// The form being filled: a new record, or the record being edited.
let editing = $state<string | null>(null);
let draft = $state<Record<string, string>>({});
let root = $state<HTMLElement>();

// Changes whenever another collection opens, so late answers are dropped.
let epoch = 0;

const canWrite = $derived(role === "admin");
const sortOptions = $derived((open?.sorts ?? []).flatMap((name) => [`-${name}`, name]));

const fail = (failure: unknown) => {
	error = (failure as Error).message;
	fields = (failure as AdminApiError).fields ?? {};
};

$effect(() => {
	api
		.collections()
		.then((collections) => {
			list = collections;
			loaded = true;
		})
		.catch(fail);
});

const fetchPage = async () => {
	const started = epoch;
	const current = open;
	if (!current) return;
	try {
		const answer = await api.records(current.name, { page, perPage, sort });
		if (epoch === started) records = answer;
	} catch (failure) {
		if (epoch === started) fail(failure);
	}
};

const openCollection = (name: string) => {
	epoch++;
	open = list.find((collection) => collection.name === name) ?? null;
	records = null;
	page = 1;
	sort = open?.sorts.includes("created") ? "-created" : (open?.sorts[0] ?? "");
	error = null;
	fields = {};
	editing = null;
	draft = {};
	void fetchPage();
};

const goToPage = (next: number) => {
	page = next;
	void fetchPage();
};

const sortBy = (next: string) => {
	sort = next;
	page = 1;
	void fetchPage();
};

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

const startNew = () => {
	editing = "new";
	draft = Object.fromEntries((open?.fields ?? []).map(({ name }) => [name, ""]));
	fields = {};
};

const startEdit = (record: CollectionRecord) => {
	editing = record.id;
	draft = Object.fromEntries((open?.fields ?? []).map(({ name }) => [name, text(record[name])]));
	fields = {};
};

// Form text to the field's declared type: integer/numeric become numbers, and
// an empty nullable field becomes null.
const parse = (data: Record<string, string>) =>
	Object.fromEntries(
		Object.entries(data).map(([name, value]) => {
			const rules = open?.fields.find((field) => field.name === name)?.rules ?? [];
			if (value === "" && rules.includes("nullable")) return [name, null];
			if ((rules.includes("integer") || rules.includes("numeric")) && value.trim() !== "") return [name, Number(value)];
			return [name, value];
		}),
	);

// Runs one write, then reads the page again; true when the Worker accepted it.
const write = async (send: (collection: string) => Promise<unknown>, done: string) => {
	const started = epoch;
	const current = open;
	if (!current || !root) return false;
	error = null;
	fields = {};
	try {
		await send(current.name);
		if (epoch !== started) return false;
		toast(root, done, "success");
		await fetchPage();
		return true;
	} catch (failure) {
		if (epoch === started) {
			fail(failure);
			toast(root, (failure as Error).message, "error");
		}
		return false;
	}
};

const save = async (event: SubmitEvent) => {
	event.preventDefault();
	const id = editing;
	if (id === null) return;
	const data = parse(draft);
	const saved =
		id === "new"
			? await write((collection) => api.createRecord(collection, data), "Record created.")
			: await write((collection) => api.updateRecord(collection, id, data), "Record saved.");
	if (saved) {
		editing = null;
		draft = {};
	}
};

const remove = async (id: string) => {
	if (!root) return;
	if (!(await confirmAction(root, "Delete record", `Delete record ${id}? This cannot be undone.`, "Delete"))) return;
	await write((collection) => api.deleteRecord(collection, id), "Record deleted.");
};
</script>

<section bind:this={root} data-testid="collections">
	<h2>Collections</h2>

	{#if error}
		<p class="error" role="alert" data-testid="collections-error">{error}</p>
	{/if}

	{#if loaded}
		<h3>Collection rules</h3>
		<p>What each role may do follows from these rules, declared in the tenant Worker's code.</p>
		<RuleMatrix {list} />

		<nav aria-label="Collections">
			{#each list as collection (collection.name)}
				<button
					type="button"
					aria-pressed={open?.name === collection.name}
					onclick={() => openCollection(collection.name)}
				>
					{collection.name}
				</button>
			{:else}
				<p>This tenant declares no collections.</p>
			{/each}
		</nav>
	{:else if !error}
		<p>Loading…</p>
	{/if}

	{#if open}
		{@const current = open}
		<div class="toolbar">
			<label>
				Sort
				<select value={sort} onchange={(event) => sortBy(event.currentTarget.value)}>
					{#each sortOptions as option (option)}
						<option value={option}>{option.startsWith("-") ? `${option.slice(1)} ↓` : `${option} ↑`}</option>
					{/each}
				</select>
			</label>
			<button type="button" onclick={() => fetchPage()}>Refresh</button>
			{#if canWrite}
				<button type="button" onclick={startNew}>New record</button>
			{:else}
				<p data-testid="write-hidden">Changing records needs the admin role.</p>
			{/if}
		</div>

		{#if editing !== null}
			<form onsubmit={save} data-testid="record-form" data-editing={editing}>
				<h3>{editing === "new" ? `New ${current.name} record` : `Edit ${editing}`}</h3>
				{#each current.fields as field (field.name)}
					<label>
						{field.name}
						<input name={field.name} bind:value={draft[field.name]} title={field.rules.join("|")} />
						{#if fields[field.name]}
							<span class="error" data-testid="field-error">{fields[field.name]}</span>
						{/if}
					</label>
				{/each}
				<div>
					<button type="submit">Save</button>
					<button type="button" onclick={() => (editing = null)}>Cancel</button>
				</div>
			</form>
		{/if}

		{#if records}
			{@const shown = records}
			<table data-testid="records">
				<thead>
					<tr>
						<th>id</th>
						{#each current.fields as field (field.name)}<th>{field.name}</th>{/each}
						<th>updated</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{#each shown.items as record (record.id)}
						<tr data-id={record.id}>
							<td><code>{record.id}</code></td>
							{#each current.fields as field (field.name)}<td>{text(record[field.name])}</td>{/each}
							<td>{record.updated}</td>
							<td>
								{#if canWrite}
									<button type="button" onclick={() => startEdit(record)}>Edit</button>
									<button type="button" onclick={() => remove(record.id)}>Delete</button>
								{/if}
							</td>
						</tr>
					{:else}
						<tr><td colspan={current.fields.length + 3}>No records.</td></tr>
					{/each}
				</tbody>
			</table>
			<p>
				Page {shown.page} of {Math.max(shown.totalPages, 1)} ({shown.totalItems} records)
				<button type="button" disabled={shown.page <= 1} onclick={() => goToPage(shown.page - 1)}>Previous</button>
				<button type="button" disabled={shown.page >= shown.totalPages} onclick={() => goToPage(shown.page + 1)}>
					Next
				</button>
			</p>
		{/if}
	{/if}
</section>

<style>
	nav,
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		margin-block: 0.5rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		max-width: 32rem;
		margin-block: 1rem;
	}
	form label {
		display: grid;
		gap: 0.25rem;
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
