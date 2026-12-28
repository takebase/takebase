<script lang="ts">
import type { AdminInvite, AdminMember, AdminRole, CreatedInvite } from "@takebase/contracts";
import { type AdminApi, confirmAction, type Operator, type TenantRow, toast } from "./api.ts";

// One tenant's members, roles and invitations, moved from the Pages admin
// (Wave 8.3). Every change goes through the operator API; `role` only hides
// the buttons a viewer or support operator may not use, and the Worker refuses
// them anyway. Removing, deleting and revoking ask the host to confirm first.
let { api, tenant, role }: { api: AdminApi; tenant: TenantRow; role: Operator["role"]; email: string } = $props();

let members = $state<AdminMember[]>([]);
let roles = $state<AdminRole[]>([]);
let invites = $state<AdminInvite[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);
let pending = $state(false);
// The token of the invitation just created: shown once, kept nowhere else.
let created = $state<CreatedInvite | null>(null);
let root = $state<HTMLElement>();

let memberUid = $state("");
let memberRole = $state("");
let roleName = $state("");
let inviteRole = $state("");
let inviteHours = $state("");

const canChange = $derived(role === "admin");

const load = async () => {
	const [m, r, i] = await Promise.all([api.members(tenant.id), api.roles(tenant.id), api.invites(tenant.id)]);
	members = m;
	roles = r;
	invites = i;
	loaded = true;
};

$effect(() => {
	load().catch((failure: Error) => {
		error = failure.message;
	});
});

// Runs one change, reloads the lists, and reports the outcome inline and as a toast.
const act = async (done: string, change: () => Promise<unknown>) => {
	if (!root) return;
	pending = true;
	error = null;
	try {
		await change();
		await load();
		toast(root, done, "success");
	} catch (failure) {
		error = (failure as Error).message;
		toast(root, error, "error");
	} finally {
		pending = false;
	}
};

const dangerous = async (
	title: string,
	message: string,
	label: string,
	done: string,
	change: () => Promise<unknown>,
) => {
	if (root && (await confirmAction(root, title, message, label))) await act(done, change);
};

const submit = (action: () => Promise<void>) => (event: SubmitEvent) => {
	event.preventDefault();
	void action();
};

const hours = () => (inviteHours.trim() === "" ? undefined : Number(inviteHours));
</script>

<section bind:this={root} data-testid="access" data-tenant={tenant.id}>
	<h2>Access: {tenant.name}</h2>

	{#if error}
		<p class="error" role="alert" data-testid="access-error">{error}</p>
	{/if}

	{#if loaded}
		<h3>Members</h3>
		<table data-testid="members">
			<thead><tr><th>User</th><th>Roles</th><th></th></tr></thead>
			<tbody>
				{#each members as member (member.uid)}
					<tr data-uid={member.uid}>
						<td><code>{member.uid}</code></td>
						<td>
							{#each member.roles as memberRoleName (memberRoleName)}
								<span class="chip">
									{memberRoleName}
									{#if canChange}
										<button
											type="button"
											title="Remove this role"
											disabled={pending}
											onclick={() =>
												dangerous(
													"Remove this role?",
													`${member.uid} loses the ${memberRoleName} role in ${tenant.name}.`,
													"Remove role",
													"Role removed",
													() => api.removeMember(tenant.id, member.uid, memberRoleName),
												)}>×</button
										>
									{/if}
								</span>
							{/each}
						</td>
						<td>
							{#if canChange}
								<button
									type="button"
									disabled={pending}
									onclick={() =>
										dangerous(
											"Remove this member?",
											`${member.uid} loses access to ${tenant.name}. Their realtime access ends on the tenant's next realtime session.`,
											"Remove member",
											"Member removed",
											() => api.removeMember(tenant.id, member.uid),
										)}>Remove</button
								>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if canChange}
			<form
				onsubmit={submit(() => act("Member added", () => api.addMember(tenant.id, memberUid.trim(), memberRole)))}
				data-testid="add-member"
			>
				<label>User id <input bind:value={memberUid} required /></label>
				<label>
					Role
					<select bind:value={memberRole} required>
						{#each roles as row (row.name)}<option value={row.name}>{row.name}</option>{/each}
					</select>
				</label>
				<button type="submit" disabled={pending}>Add member</button>
			</form>
		{/if}

		<h3>Roles</h3>
		<table data-testid="roles">
			<thead><tr><th>Role</th><th>Members</th><th></th></tr></thead>
			<tbody>
				{#each roles as row (row.name)}
					<tr data-role={row.name}>
						<td>{row.name}</td>
						<td>{row.members}</td>
						<td>
							{#if canChange}
								<button
									type="button"
									disabled={pending}
									onclick={() =>
										dangerous(
											"Delete this role?",
											`The ${row.name} role is deleted from ${tenant.name}.`,
											"Delete role",
											"Role deleted",
											() => api.deleteRole(tenant.id, row.name),
										)}>Delete</button
								>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if canChange}
			<form
				onsubmit={submit(async () => {
					await act("Role created", () => api.createRole(tenant.id, roleName.trim()));
					if (!error) roleName = "";
				})}
				data-testid="create-role"
			>
				<label>Name <input bind:value={roleName} required /></label>
				<button type="submit" disabled={pending}>Create role</button>
			</form>
		{/if}

		<h3>Invitations</h3>
		{#if created}
			<div class="token" role="status" data-testid="created-invite">
				<p>
					Invitation for <strong>{created.role}</strong>, valid until {created.expires}. Hand this token to the
					invitee now: it is not shown again.
				</p>
				<code data-testid="invite-token">{created.token}</code>
				<button
					type="button"
					onclick={() => {
						created = null;
					}}>Done</button
				>
			</div>
		{/if}
		<table data-testid="invites">
			<thead><tr><th>Id</th><th>Role</th><th>State</th><th>Expires</th><th></th></tr></thead>
			<tbody>
				{#each invites as invite (invite.id)}
					<tr data-invite={invite.id} data-state={invite.state}>
						<td><code>{invite.id}</code></td>
						<td>{invite.role}</td>
						<td>{invite.state}</td>
						<td>{invite.expires}</td>
						<td>
							{#if canChange && invite.state === "pending"}
								<button
									type="button"
									disabled={pending}
									onclick={() =>
										dangerous(
											"Revoke this invitation?",
											"Its token stops working.",
											"Revoke",
											"Invitation revoked",
											() => api.revokeInvite(tenant.id, invite.id),
										)}>Revoke</button
								>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if canChange}
			<form
				onsubmit={submit(() =>
					act("Invitation created", async () => {
						created = await api.createInvite(tenant.id, inviteRole, hours());
					}),
				)}
				data-testid="create-invite"
			>
				<label>
					Role
					<select bind:value={inviteRole} required>
						{#each roles as row (row.name)}<option value={row.name}>{row.name}</option>{/each}
					</select>
				</label>
				<label>Hours valid <input bind:value={inviteHours} inputmode="numeric" placeholder="default" /></label>
				<button type="submit" disabled={pending}>Create invitation</button>
			</form>
		{/if}
	{:else if !error}
		<p>Loading…</p>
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
	form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}
	.chip {
		margin-right: 0.5rem;
	}
	.error {
		color: #b00020;
	}
	.token code {
		display: block;
		word-break: break-all;
		margin-block: 0.5rem;
	}
</style>
