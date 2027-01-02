# Takebase Project Guide

## Project identity

Cached context, verified 2026-12-03 in setup issue **TAKE-42**; reverify before work:

- Multica project: **Takebase** (`bbfd9bdd-64a8-477e-af72-98bda7b71493`).
- Workspace: **Takebase** (`32f24547-641f-44e5-bea6-00215020cdf6`), issue prefix `TAKE`.
- Attached local project root (`local_directory` resource): `/Volumes/Workspace/dev-drakecall/node/takebase`.
- Product: **Takebase**, a Cloudflare-native, PocketBase-inspired backend framework. Project and product share the name (npm scope `@takebase`, repository `takebase/takebase`). Older text calling it EdgeKit refers to the same product.
- History: until 2026-11-20 the project lived in workspace Segutrends (`237ef0f7-262b-4830-9d1a-c86b40b59fda`) as project `6f84dfa1-a433-4994-bcc1-9a79819f297f`, now cancelled as "[Moved to Takebase] Takebase". Its issues moved to `TAKE-` keys (e.g. bootstrap audit SEGU-206 → TAKE-6, umbrella SEGU-205 → TAKE-5). `SEGU-` keys in the sections below, in commits and in branches refer to those moved issues; find the TAKE key by title.
- The Multica CLI's default workspace (`~/.multica/config.json`) is still Segutrends: pass `--workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` to every `multica` command and to `wavelens begin`. No profile is configured; never invent a profile name.

Verify stored identity against the authenticated Multica CLI and the current folder before work. If the human has not named the current project, ask which project to use. Read the active workspace, named project and attached resources; stop if the local directory is missing, inaccessible, ambiguous or mismatched. Never reuse another project's identity.

## Read order and roles

1. `PROJECT_GUIDE.md`, then `JUMBO.md`.
2. Applicable component instructions and the local skill for the requested work.
3. The human-selected Multica issue, relevant sub-issues, latest comments, compact handoff, accepted plan and decisions.
4. Relevant configuration and graph-discovered code/tests, once application components exist.

The human starts Claude Code and names the issue. Claude Code plans it interactively, records the plan and implementation brief in the issue, and stops; it implements only after the human approves the plan, in a human-started session. OpenCode is no longer the planner (changed 2026-12-03, TAKE-42). Multica records accepted plans, current task state, decisions, progress and evidence. `JUMBO.md` holds accepted durable knowledge, not task state; Claude Code never invokes Jumbo commands. No agents, squads, schedules, wakeups, autopilots or automatic follow-up.

Use `.agents/skills/plan-issue/SKILL.md` for planning, `execute-approved-plan/SKILL.md` before implementation, `multica-harness-flow/SKILL.md` for recordkeeping, `project-memory/SKILL.md` for durable knowledge, and `commit-and-close-issue/SKILL.md` only after separate delivery authorization. The older `.agents/skills/plan-opencode-handoff/` is superseded by `plan-issue` and kept until the human asks to delete it. Work is planned as milestones and waves (global `waves-milestones` skill): one wave = one branch, one Wavelens review, one PR.

## Direct Multica CLI access

The current Claude Code session may use direct `multica` commands for the human's requested project/issue work: reading context, updating descriptions and accepted plans, approved issue creation/updates and progress comments. No-agent rules do not prohibit recordkeeping. Read existing content, preserve unrelated work and read back saved results. Never save placeholder examples as actual descriptions.

Use the installed CLI's `--help` contract. Prefer direct CLI arguments and supported file/stdin flags for long issue descriptions/comments; `project update` currently supports `--description`. Avoid interpreter wrappers concealing CLI operations. If a command is blocked, inspect its actual reason and use available safety diagnostics for a clearer direct command. Never disable secret protections, hide a rejected operation or change authentication to bypass restrictions.

## Repository evidence and platform structure

At bootstrap on 2026-10-19, this folder contained only `.codegraph/`. There was no Git repository, HEAD, package manifest, README, application component, component `AGENTS.md`, existing local skill or project OpenCode configuration. Setup adds guidance only. Recheck current files before relying on this historical observation.

Observed on `master` at merge commit `20349c8` (2026-10-23), after Waves 1-1 to 1-3 merged:

- Firebase Auth/RTDB emulator configuration from Wave 1-1 (SEGU-207) at the repository root: `firebase.json`, `.firebaserc` (demo aliases only), `database.rules.json` (deny all), plus `firebase/README.md`, `firebase/.env.example` and `tests/firebase/bootstrap.test.ts`. The root layout comes from `firebase init database --project demo-takebase --non-interactive`; `firebase init emulators` is interactive-only.
- An untracked `functions/` Cloud Functions scaffold left by an earlier interactive `firebase init` was deleted at the human's request on 2026-10-22. Cloud Functions is not a Takebase component.
- Wave 1-2 (SEGU-208, PR #1): the root pnpm workspace (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `tsconfig.json`, `biome.json`, `vitest.config.ts`), `packages/core` (request store), the Worker examples `examples/workers/global` and `examples/workers/tenant` (each with its own `wrangler.jsonc`, `src/index.ts`, `src/context.ts`, `src/request-store.ts`), the SvelteKit example `examples/sveltekit`, empty `migrations/global` and `migrations/tenant`, and Gitea CI at `.gitea/workflows/ci.yml`.
- Wave 1-3 (SEGU-209, PR #4): `packages/contracts`, `packages/sdk` and `packages/cli` (with `templates/starter`), plus `tests/cli`, `tests/contracts` and `tests/architecture`.

The Takebase monorepo tree and CLI in the Multica project description are **planned product structure and capabilities**, not implemented components or verified commands. No application directories or commands are established by bootstrap. Read the complete project description when planning authorized work; do not silently discard its folder tree, CLI capabilities or examples.

For any component created with an official platform generator, preserve its established layout, entry points, configuration, scripts, tests, emulators and deployment mechanisms. Discover actual components; do not assume an `apps/` layout or pre-existing Cloudflare/Firebase setup. Do not collapse components into a single file, move entry points or invent parallel build/run/deploy tooling. Reinitialization, overwriting generated configuration or departing from established platform structure requires explicit human approval. Use official generators only for separately authorized scaffolding.

Use graph-first code discovery: CodeGraph first, then codebase-memory-mcp search/trace/snippets (see "Code indexes" below). A missing `.codegraph/` is a setup gap: run `codegraph init` at the root (`/.codegraph/` is git-ignored). `rg` (text), `ast-grep` (code shapes) and direct reads are fallbacks for configuration, documentation or graph gaps. Do not install or repair the index tools themselves without authorization.

## Issue, handoff and test-plan requirements

The human names the wave and selects its issue. Read bounded current context rather than copying all history or creating duplicate planning documents. A compact handoff must state exact issue UUID/key, project/workspace/profile, absolute root and actual component working directory, wave label, observable acceptance, accepted decisions/current progress, focused read/change paths, verified check commands and prerequisites, preserved work, exclusions and stop point. Mark new paths and inferred commands as proposed, not verified.

Each implementation test plan distinguishes local, mocked, observed and exact-SHA remote evidence. Missing or unavailable checks are not passes. Checks must correspond to the actual candidate and run from their real component directories. Only the local Firebase emulator checks listed below are verified; there are no verified application build/deploy commands or package scripts yet, so do not invent them.

## Mandatory implementation preflight, evidence and review

Bootstrap is a setup-only exception, not an implementation wave. Do not run application tests or `wavelens begin` for bootstrap.

Before implementation edits:

1. Resolve exact issue/repository/workspace/profile/wave identity and inspect Git status plus existing edits.
2. Run `wavelens status --repo /Volumes/Workspace/dev-drakecall/node/takebase`.
3. If no active wave, run `wavelens begin <human-selected-issue-key> --repo /Volumes/Workspace/dev-drakecall/node/takebase --wave <agreed-label> --workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` (add `--profile <resolved-profile>` only if a profile is actually configured).
4. Recheck status and require matching metadata plus a recorded pre-edit baseline. Fill placeholders from the selected issue before emitting an execution prompt. Never replace another wave automatically. If issue edits already exist without a baseline, stop and agree retrospective scope.
5. Stop before edits on missing tooling, authorization, identity, data permission or baseline. Do not initialize Git, create an initial commit or install tools just to bypass preflight.

Run agreed checks through `wavelens record --repo /Volumes/Workspace/dev-drakecall/node/takebase --scope local -- <verified-command>` from the command's actual working directory. Preserve nonzero results; use mocked/remote scope only for actual corresponding evidence. Rerun after relevant source/environment changes, not merely to collect another report. Output capture must not retain secrets or sensitive payloads.

At every human-agreed wave-section checkpoint and the full wave, post a Multica follow-up with changes, passed/failed/unavailable checks and remaining work. After checking patch scope, privacy and evidence, the normal final step is `wavelens preview --no-open --publish --repo /Volumes/Workspace/dev-drakecall/node/takebase`, attaching the exact review and patch to the selected issue. If generation succeeds but publication fails, retry `wavelens publish --repo /Volumes/Workspace/dev-drakecall/node/takebase` with the existing snapshot. Regenerate only for material source/evidence changes. Do not manually recreate the review; report a persistent blocker. Skip publication only on explicit human instruction.

Publication never changes issue status; after verifying the attached review, update status separately under the lifecycle below. Stop for human review; do not select another section or wave automatically. Planning, issue status and generated prompts do not authorize implementation. Commit, push, PR and deploy each require corresponding human authority; the human always performs the merge.

## Selected issue status lifecycle

The human's request to plan or implement a selected issue authorizes routine status updates without a separate confirmation. Use the Multica CLI to resolve the actual available statuses and verify each saved update.

- Planning when planning starts.
- Awaiting Approval when the recorded plan awaits implementation approval.
- In Progress/Building when implementation starts.
- Done once all agreed acceptance criteria and required checks pass and the Wavelens review is attached (or explicitly waived).
- In Review when a required human acceptance or authorized delivery step is pending.
- Blocked/Error for a concrete unresolved prerequisite or failed required check.

Do not mark an unfinished issue Done at a section checkpoint, close an unfinished parent when one child completes, or start another issue automatically. Planning alone does not complete an implementation issue. A local issue can reach Done without a commit. An issue that ships code closes on merge: after its branch is pushed and CI passes on the exact commit, it is In Review while its pull request to `master` is open, and Done only after the PR is merged and CI passed on the merge commit (`follow-ci wait --pr <N> --until merged` exit 0), recording the PR link and merge commit. Passing CI alone never makes it Done. The CI callback owns only its own block: it may set Blocked on a failed run and clear a block it set itself once CI passes; every other transition belongs to the session or the human. If agreed completion includes Git delivery, CI, merge, or deployment, those explicitly authorized requirements must be satisfied first. Git actions and deployment still require their matching human request; the human always performs the merge.

Wavelens publication itself does not change status. After verifying the review attachment, the current session updates the issue separately through Multica under this standing lifecycle rule.

Takebase workspace status keys observed on 2026-12-03 (`multica issue status` rejects unknown keys with the valid list): only the built-in `backlog`, `todo`, `in_progress`, `in_review`, `blocked`, `done`, `cancelled`. Until the workspace adds custom statuses, map the lifecycle onto them:

| Lifecycle step | Key |
| --- | --- |
| Planning | `in_progress` |
| Awaiting Approval | `in_review` (the recorded plan waits for the human) |
| In Progress/Building | `in_progress` |
| In Review | `in_review` |
| Blocked/Error | `blocked` |
| Done | `done` |

Recheck the valid list before relying on this table. Change status with `multica issue status <issue> <key> --no-start --workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` so no agent run starts, then read the issue back to verify.

## Conditional Worker coding conventions

The example Workers under `examples/workers/` (Wave 1-2) follow these rules. Apply them to any Worker component that already exists or that separately authorized work adds; bootstrap does not add source or compatibility flags.

- Prefer arrow functions. Platform-required `WorkerEntrypoint`, `WorkflowEntrypoint` and `DurableObject` class methods build context and delegate to arrow functions.
- Keep one central export point per Worker at its verified Wrangler main (`src/index.ts` when appropriate); implementation lives in exported modules.
- Keep one composition root: `createContext(env, request?)` builds settings, clients and request values.
- Use a request-store module wrapping `AsyncLocalStorage`, with the Workers `nodejs_als` compatibility flag, for typed request context. Entry points install it with `runInRequest(createContext(...), fn)`; internal functions use `useContext()` and typed `requestLocals.get/set`. Access outside a scope throws. This is server request state, not browser localStorage.
- Never hold mutable production user, tenant, session or request data at module scope. Isolates persist and handle concurrent requests. Documented local/test instrumentation must not hold production request data.
- Cron, queue, Workflow-step and RPC entrypoints each open their own request scope.
- Discover actual roots/configuration and current platform documentation first; report architecture conflicts instead of silently migrating application code.

## Verified setup commands versus future commands

Verified CLI reads in the 2026-12-03 re-bootstrap (TAKE-42), each with `--workspace-id 32f24547-641f-44e5-bea6-00215020cdf6`: `multica workspace get <ws> --output json`, `multica project get bbfd9bdd-64a8-477e-af72-98bda7b71493 --output json`, `multica project resource list bbfd9bdd-64a8-477e-af72-98bda7b71493 --output json`, `multica issue list --project bbfd9bdd-64a8-477e-af72-98bda7b71493 --output json`, `multica issue create … --description-stdin` and `multica skill list --output json`. The maintained workflow skills (`plan-opencode-handoff`, `execute-approved-plan`, `multica-harness-flow`, `commit-and-close-issue`, `project-memory`) exist only in the Segutrends workspace (`--workspace-id 237ef0f7-262b-4830-9d1a-c86b40b59fda`); the Takebase workspace has only `bootstrap-project`.

Wavelens on 2026-12-03: wave 8-1 for SEGU-239 (the MIT license, merged in `28953ec`) is still active with its review published. Its own message says to run `wavelens close` once the review is published and the work merged; the human closes it before the next `wavelens begin`.

Initially `git status --short` reported no Git repository. The human subsequently initialized Git; setup verified the correct root and HEAD `947297e24e4b596a7931aeb6f98a1153d67878ab`. Preserve that history. Wavelens is installed at `/Users/fernandoleal/.local/bin/wavelens`, but baseline/review functionality is not validated by setup. Wave 1-1 (SEGU-207) later exercised `begin`, `record`, and `preview --no-open --publish` successfully with the unprofiled Multica configuration (no `--profile`); `preview` also writes a local copy under `reviews/`, which is git-ignored. An implementation still requires its own matching pre-edit baseline. Jumbo is not initialized; bootstrap does not initialize it.

At bootstrap no `takebase` (formerly `edgekit`) command in the product description was installed or verified; Wave 1-3 below adds only `init` and `create`. No application tests were run during setup. Validation outcomes belong to the setup issue, not claims of feature verification.

Commands verified locally in Wave 1-1 (SEGU-207), run from the repository root with firebase-tools 15.34.0, OpenJDK 21 and Node 24.21.0:

- `firebase emulators:exec --only auth,database --project demo-takebase 'true'`
- `firebase emulators:exec --only auth,database --project demo-takebase 'node --test tests/firebase/bootstrap.test.ts'`

These are local emulator checks only, not remote Firebase evidence.

Commands verified locally in Wave 1-3 (SEGU-209), run from the repository root with Node 24.21.0 and pnpm 12.15.0: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm exec vitest run tests/cli/starter.test.ts tests/contracts/public-api.test.ts tests/architecture/boundaries.test.ts`, and the CLI itself via `node packages/cli/src/bin.ts --help` / `init` / `create`. Only `init` and `create` are implemented; every other `takebase` command group is planned and exits with "not implemented yet".

Commands verified in Wave 5-1 (SEGU-219), from the repository root with Node 24.21.0, pnpm 12.15.0, wrangler 4.151.3 and firebase-tools 15.34.0:
- Locally:
  - `pnpm lint`, `pnpm typecheck` and `pnpm test`;
  - `pnpm exec vitest run tests/operations/provisioning.test.ts tests/cli/deploy-plan.test.ts tests/cli/starter.test.ts`;
  - `pnpm dev:stack`, now `takebase dev --fresh --seed 'node tests/fixtures/seed.ts'`, and `pnpm test:e2e`;
  - `node packages/cli/src/bin.ts build --env staging`.
- Against approved staging:
  - `node packages/cli/src/bin.ts doctor --env staging`;
  - `tenant provision <id> --env staging --plan`;
  - `deploy --env staging --plan` and `deploy --env staging --confirm staging`;
  - `tenant create|disable|delete … --env staging`;
  - `pnpm staging:seed` and `pnpm staging:journey`;
  - `pnpm staging:e2e`, which passed when the human ran it from a normal terminal; the sandbox blocks Chromium's outbound network.

Commands verified in Wave 5-2 (SEGU-220), with the same tool versions:
- Locally: `pnpm journey:admin` against `pnpm dev:stack`, plus the `takebase user|tenant user|role|invite` commands it drives.
- Against approved staging: `pnpm staging:journey:admin`, which uses the `probe` user only. `ops/staging-firebase.ts check` writes a timestamp revocation for `probe`; remove `/access/revoked/<probe uid>` with `firebase database:remove` before running the journey after that check.

Commands verified in Wave 5-3 (SEGU-221), with the same tool versions:
- Locally: `pnpm smoke:diagnostics` (lint, typecheck, test, `takebase health`, the S-5-3-01 journey `pnpm journey:wire`), `pnpm dev:stack:stop` (`takebase dev --stop`), and `takebase wire status|test|retry`.
- Against approved staging: `pnpm staging:health`, `pnpm staging:journey:wire` (`probe` is tenant-a's only admin since SEGU-221, so the journey keeps it) and `pnpm staging:logs` (`takebase logs tenant-a --env staging --for 60`); `pnpm staging:e2e` passed when the human ran it.

Commands verified in Wave 5-4 (SEGU-222), with the same tool versions. **Retired in TAKE-55 (Wave 8.8):** `packages/adminui`, port 5174, `pnpm e2e:admin`, `staging-admin.spec.ts` and the Pages steps of `deploy`/`build` are gone; each Worker serves its own `/_admin/`, and the starter ships both Workers' pages prebuilt by `packages/cli`'s `prepack`. The live Pages projects `takebase-staging-admin` and `takebase-prod-admin` are left as they are and no longer deployed. The list below is kept as history:
- Locally:
  - `pnpm smoke:admin` runs lint, typecheck, test, the admin's static build to the git-ignored root `public/`, `pnpm e2e:admin` and `takebase health` with the admin line. Run it with no stack up: Playwright starts its own stack for the journey.
  - `pnpm e2e:admin` is the S-5-4-01 admin journey as `carol` (admin of tenant-a), plus `bob`'s refusals.
  - `pnpm --filter @takebase/adminui check`.
  - `takebase build --env staging`, which also builds the admin.
  - `pnpm dev:stack` serves the admin (`packages/adminui`) on :5174.
- Against approved staging:
  - `pnpm staging:check` and `pnpm staging:deploy:plan`.
  - `pnpm staging:deploy`. It creates the classic Pages project `takebase-staging-admin` once, with `--force`: Wrangler 4.151 otherwise hands new Pages projects to Workers. It then deploys the admin to https://takebase-staging-admin.pages.dev.
  - `pnpm staging:health`, which includes the admin.
  - `pnpm staging:seed`.
  - A brand-new `*.pages.dev` name can take a minute to resolve locally.
  - `pnpm staging:e2e` now includes `staging-admin.spec.ts` (`probe` as admin, `alice` refused); the human runs it.

Commands verified in Wave 6-2 (SEGU-224), with the same tool versions:
- Locally:
  - `pnpm smoke:secrets` (31 steps, including the S-6-2-01 rotation journey). Run it with no stack up.
  - `pnpm dev:stack:keep` (`takebase dev` without `--fresh`) restarts the stack with KV kept.
  - `takebase secrets rotate <tenant> [--limit <n>] [--accept-destructive <tenant>:v<n>]` and `takebase secrets recover <tenant>`. Locally, rotate refuses while the stack runs.
- Against approved staging:
  - `pnpm staging:secrets:rotate:limit`, `staging:secrets:rotate` (tenant-a) and `staging:secrets:rotate:b`. Each rotation deploys that tenant Worker and edits `DATA_KEY_VERSION` in the tenant `wrangler.jsonc`; commit it and run `pnpm run cf-typegen` there.
  - `pnpm staging:journey:rotation:seed|mixed|verify|lose|cleanup` (tenant-a) and `pnpm staging:secrets:recover`. On staging `lose` deletes the Worker secret only; `ops/.staging.env` is never rewritten.
  - Both staging tenants are on `DATA_KEY_V2` since 2026-10-28. The escrow `ops/.staging/escrow` holds V2 only: the V1 keys predate it and remain in `ops/.staging.env` as records.

Commands verified in Wave 6-3 (SEGU-225), with the same tool versions:
- Locally:
  - `pnpm smoke:backups` (18 steps, including the S-6-3-01 journey). Run it with no stack up: it starts and stops `pnpm dev:stack` itself, because local backups refuse a running stack.
  - `takebase backup create --tenant <id> | --global | --all`, `backup list` and `backup verify <id> | --latest`, plus `pnpm journey:backups`. Local R2 lives in `examples/workers/global/.wrangler/state` since SEGU-227, where the global Worker's `BACKUPS` binding reads it.
  - `wrangler d1 export --local` has no `--persist-to`: the CLI copies `.wrangler/state-<tenant>` into a temporary directory with the Worker's `wrangler.jsonc`. Wrangler 4.151 has no `r2 object list`, so backups are found through `backups/catalog.json`.
- Against approved staging:
  - `pnpm staging:backup:init`, which created the private bucket `takebase-staging-backups` (no public access or r2.dev URL) on 2026-10-29.
  - `pnpm staging:backup:create:all`, `staging:backup:list`, `staging:backup:verify` (`--latest`) and `staging:journey:backups`. The journey damages the newest backup and puts its bytes back, so it verifies again afterwards.
  - The secrets file also holds public values (e.g. `FIREBASE_PROJECT_ID`, which is in `takebase.jsonc`); the journey's leak check skips values that are public in `takebase.jsonc`.

Commands verified in Wave 6-5 (SEGU-227), with the same tool versions:
- Locally:
  - `pnpm smoke:admin` now also creates missing local data keys and runs the S-6-5-01 journey. Run it with no stack up and nothing else on port 8787: a `wrangler dev` of another project takes that default port, and the CLI then reports "The local stack is running".
  - `pnpm e2e:admin:recovery` is the S-6-5-01 journey. It writes disposable fixture backups to local R2 while the stack runs, through the CLI's commit path, and removes them. It needs a local data key (`takebase secrets init`).
  - The admin's Secrets and Backups pages only read. Rotation, restore and prune stay operator commands the pages show but never run.
- Against approved staging:
  - `pnpm staging:deploy:plan`, `pnpm staging:deploy` and `pnpm staging:health`. The global Worker now binds `takebase-staging-backups`, read only by code type and tests.
  - `pnpm staging:e2e` now includes `staging-admin-recovery.spec.ts`, which only reads: `probe` verifies the newest backup and reviews its restore, and `alice` is refused. The sandbox blocks Chromium's outbound network.
  - `pnpm staging:seed` raises a tenant's access revision. Use it when `POST /api/realtime/session` answers 503 with `realtime.grant_failed` because a revocation in Firebase is ahead of global D1. It also clears both tenants' collection signals.

Commands verified in Wave 7-1 (SEGU-228), with the same tool versions:
- Locally:
  - `pnpm smoke:security` runs lint, typecheck, test, `takebase health` and the S-7-1-01 boundary journey `pnpm journey:security`. Run it with no stack up.
- Against approved staging:
  - `pnpm staging:deploy:plan`, `pnpm staging:deploy`, `pnpm staging:provision:plan`, `pnpm staging:health`, `pnpm staging:journey` and `pnpm staging:e2e`. The Workers now carry a `RATE_LIMITER` binding (namespace `728228`). The real limiter is never tripped on purpose: tests use a stub, and flooding is excluded.

Commands verified in Wave 7-2 (SEGU-229), with the same tool versions and Bun 1.3.10:
- Locally:
  - `pnpm smoke:performance` runs lint, typecheck, test, `pnpm spike:native` and `pnpm benchmark:quick`. Run it with no stack up.
  - `pnpm benchmark:local`, against a running `pnpm dev:stack`, writes `benchmarks/results/local.json`.
  - `pnpm spike:native` needs Bun, which CI does not use, so a break there does not fail CI. It is a feasibility check, not a supported runtime.
- Against approved staging:
  - `pnpm staging:benchmark` measures `takebase-staging-tenant-a`, stops itself at 200 Worker requests and removes its `BENCH-` records. Each run needs the operator's approval. Its first cleanup query failed with Cloudflare API error 7403 on both runs and a retry worked; the cause is unknown.

Commands verified in Wave 7-3 (SEGU-230), with the same tool versions, locally only:
- `pnpm smoke:packaging` runs lint, typecheck, test, build, `pnpm test:packaging`, `takebase build`, `pnpm journey:cli` against a stack and `pnpm e2e:starter`. Run it with no stack up. It needs the npm registry for the consumer's dependencies. The two packaging steps are not in CI.
- `pnpm test:packaging` packs the packages and installs them outside the workspace, where the global pnpm (12.6.0 here) applies instead of the pinned one. Tarballs ship built JavaScript, because Node refuses type stripping under `node_modules`; workspace `exports` stay on the TypeScript source, and `publishConfig` applies only when packing.
- `pnpm e2e:starter` packs, generates, installs, typechecks and serves a project from the tarballs in a temporary directory, which it removes when it stops.
- `pnpm journey:cli` needs a running `pnpm dev:stack`.

Commands verified in Wave 7-4 (SEGU-231), with the same tool versions, against production on the synthetic tenant `prod-smoke`:
- `pnpm production:deploy:plan`, `production:backup:init`, `production:deploy`, `production:provision:plan`, `production:provision`, `production:secrets:init`, `production:check` and `production:health`. The first deploy creates the global D1 database and writes its binding to `wrangler.jsonc`.
- `pnpm production:fixtures`, `production:journey`, `production:e2e`, `production:cleanup` and `smoke:production`. In this run Playwright reached the deployed app from the agent's shell, so the browser step passed there too.
- `pnpm production:backup:create`, `production:backup:verify`, `production:backup:restore:dry-run`, `production:backup:restore` and `production:backup:restore:global`, then `takebase backup restore --discard <restore-id> --confirm production --env production`.
- `takebase backup restore --without-secrets` restores a tenant's D1 only. Production needs it: the tenant's data key lives only on its Worker, so `pnpm production:backup:restore` sets it.
- From `examples/workers/tenant`: `wrangler versions list`, `wrangler rollback <version-id>` and `wrangler d1 time-travel info`, with `--env production-prod-smoke` and `CLOUDFLARE_ACCOUNT_ID` from the secrets file.

Not exercised: `wrangler d1 time-travel restore`, a Pages rollback, and a cutover to a restored database.

`takebase.jsonc` names the environments. Remote commands refuse names outside `namePrefix` and pin Wrangler to `CLOUDFLARE_ACCOUNT_ID` from the secrets file. `staging:migrate` is gone; `staging:deploy` and `staging:check` call the CLI.

## Quality gates

Checked 2026-12-03 (TAKE-42): there is no `.pre-commit-config.yaml` at the root. **Quality gates missing: run add-quality-gates** (a separate human request). Setup did not create the config, install pre-commit or touch Git hooks.

Quality gates: one-time machine setup (human). The human runs this once per machine; agents never do:

```sh
brew install pre-commit                          # plus the tools the gates report missing, e.g. shellcheck shfmt goimports
pre-commit init-templatedir ~/.git-template      # every new clone gets the hooks
git config --global init.templateDir ~/.git-template
pre-commit install                               # once in clones made before that setup
```

## Code indexes

Checked 2026-12-16 (TAKE-42):

- CodeGraph: already present (`.codegraph/` at the root, 371 files, 12,401 nodes); left as is.
- codebase-memory: indexed as project `Volumes-Workspace-dev-drakecall-node-takebase` (8,539 nodes, 16,772 edges; incremental run, no changes).

Re-running bootstrap refreshes this section.

## Node baseline

Checked 2026-12-16 (TAKE-42) with `~/.agent-stack/skills/node/scripts/node-check --repo <dir>` against Node LTS **v26.15.0 (Lithium, major 26)**; the 2026-12-03 check against v26.14.0 found the same fixes. The local Node is v26.13.1, which is on the LTS line. Older "verified" entries above used Node 24.21.0. Every component passes pnpm-lockfile and no-`.js`/`.mjs`/`.cjs`-source checks. Root `packageManager` is `pnpm@12.15.0`.

- Root `.`: FIX no `.nvmrc` (`26`); FIX no `engines.node` (`">=26"`).
- `packages/cli` and `packages/cli/templates/starter`: FIX `engines.node` is `">=24"`, change to `">=26"`; FIX no `.nvmrc`; FIX no `packageManager`.
- `examples/native-spike`, `examples/sveltekit`, `examples/workers/global`, `examples/workers/tenant`, `packages/adapter-firebase`, `packages/adminui`, `packages/contracts`, `packages/core`, `packages/sdk`, `packages/cli/templates/starter/app`, `packages/cli/templates/starter/workers/global`, `packages/cli/templates/starter/workers/tenant`: FIX no `.nvmrc`; FIX no `engines.node`; FIX no `packageManager`.

Migration is its own issue. Suggested scope: root `.nvmrc` and `engines.node` for the workspace, and `engines` bumped in the CLI and its starter template, which ships to users. Whether workspace members need their own `.nvmrc`/`packageManager` or inherit the root's is a decision for that issue, since `node-check` checks each folder on its own.

## Git branches and Gitea CI mapping

The Git default branch is `master` (not `main`). Remote `origin` is the Gitea repository `ssh://git@gitea.home.lan:2222/takebase/takebase.git`; Gitea runs CI and push-mirrors to GitHub.

CI on 2026-12-03: the repo's own `.gitea/workflows/ci.yml` was removed in `471b664` ("Run CI once through the shared Security Review"). CI now runs through the shared Security Review, configured by `.gitea/ci.json` (root `typecheck`, `test` and `build` scripts). TAKE-41 (In Review) adds `.gitea/multica.json` with this project's ID so the gate's results reach the Takebase project. After every push, run `follow-ci wait` and act on its exit code (global AGENTS.md "CI").

Commit each issue's work on its own branch named `feature/<ISSUE-KEY>-<short-description>`, for example `feature/TAKE-42-workflow-guidance` (issues created before the workspace move used `SEGU-` keys, e.g. `feature/SEGU-208-scaffold-workspace`). Use the exact Multica issue key as shown (uppercase prefix, e.g. `TAKE-42`) followed by a short lowercase kebab-case description. Gitea Actions results for the branch are reported back to that Multica issue through the key, so never omit or alter it. Create the branch from current `master` when authorized delivery starts; do not commit issue work directly to `master`. Every commit subject starts with the issue key: `<ISSUE-KEY>: <imperative summary>` (e.g. `TAKE-42: Re-bootstrap the workflow guidance`). Wavelens reviews stay attached to the Multica issue only; `/reviews/` is git-ignored and never committed. Feature branches land on `master` through a Gitea pull request whose title carries the issue key, never by pushing or merging directly to `master`. Pushing and opening a pull request each still require the matching human request; the human merges to `master`, never the agent.

## Durable instruction ownership

`PROJECT_GUIDE.md`, `CLAUDE.md`, `JUMBO.md` and local skills are durable guidance. Root `AGENTS.md` belongs to Multica as temporary runtime context: never create, edit, delete, restore, stage or commit it as durable guidance. Root ignores include `/AGENTS.md` and `/.codegraph/`. Preserve any future component `AGENTS.md` files, unrelated skills, secrets, application code/tests, dependencies, hooks, remotes, Git history and existing edits.
