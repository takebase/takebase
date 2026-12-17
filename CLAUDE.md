# Claude Code Instructions

@PROJECT_GUIDE.md
@JUMBO.md

Claude Code plans the human-selected issue interactively and, after the human approves the plan, implements it. Multica holds accepted plans, decisions, progress, and verification evidence.

## Resolve the current project

If the human has not explicitly named the current Multica project, ask: "Which Multica project should I use for this folder?" Wait for the answer. Use the Multica CLI to resolve its project and workspace IDs and verify that its attached local directory matches the current repository root. Never assume a project name, ID, workspace, issue key, or machine path from a different project. Stop on a missing or mismatched attachment.

Cached identity, verified 2026-12-03 (TAKE-42): project Takebase (`bbfd9bdd-64a8-477e-af72-98bda7b71493`) in workspace Takebase (`32f24547-641f-44e5-bea6-00215020cdf6`, issue keys `TAKE-<n>`), root `/Volumes/Workspace/dev-drakecall/node/takebase`. The CLI's default workspace is still the old Segutrends one, whose Takebase project (`6f84dfa1-…`, `SEGU-` keys) is cancelled as moved: pass `--workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` to every `multica` call and to `wavelens begin`. Treat stored IDs, paths, components and Git state as cached context to reverify through the CLI and filesystem; stored identity is not permission to skip the CLI or human selection. After a move, compare the human-given location, the Git root and the Multica attachment; report stale paths and stop on an unresolved mismatch. Current components and verified commands are listed in PROJECT_GUIDE.md. Preserve Git history, verify HEAD, and never bypass a missing Wavelens implementation baseline.

Read PROJECT_GUIDE.md, JUMBO.md, applicable component instructions, and the local skill for the requested work. For a planning request read `.agents/skills/plan-issue/SKILL.md` and stop at the recorded plan; implementation waits for the human's approval. Before source edits read `.agents/skills/execute-approved-plan/SKILL.md`. For separately authorized Git delivery read `.agents/skills/commit-and-close-issue/SKILL.md` in the same implementing session.

## Multica CLI access

Use direct `multica` commands for the human's requested project and issue operations, including project descriptions, issue plans, and progress comments. The prohibition on dispatching agents does not prohibit these CLI operations. Read existing content, preserve unrelated content, and verify the saved result. Never save placeholder examples as real descriptions.

Use the installed CLI's supported flags. Prefer direct commands over interpreter wrappers; use file/stdin flags for long content where supported. Project update currently uses `--description`. Inspect safety-tool rejections and test a clearer direct command with its diagnostic mode; do not disable secret protections.

## One wave at a time

For code discovery use CodeGraph (`codegraph_explore` or `codegraph explore`) first, then codebase-memory-mcp (`search_graph`, `trace_path`, `get_code_snippet`). If the project root has no `.codegraph/`, that is a setup gap: run `codegraph init` there (check `/.codegraph/` is git-ignored) rather than skipping CodeGraph. Use `rg` (text), `ast-grep` (code shapes) or direct reads only for configuration, documentation, or details the graphs do not cover. Use the Multica CLI for issue context and progress, and Wavelens for baselines, recorded checks, and visual reviews.

1. The human names the wave and selects the issue. Do not choose or start work independently.
2. Read the selected wave's issues, sub-issues, latest comments and handoff, accepted plan, and decisions using the Multica CLI. Then map the relevant code through the graphs.
3. Before implementation edits, resolve the exact issue UUID/key, workspace/profile, root, and wave label. Run `wavelens status --repo <resolved-root>`, conditionally `wavelens begin <issue-key> --repo <resolved-root> --wave <wave-label> --workspace-id <workspace-id>` (add `--profile <profile>` only if a profile is actually configured; Takebase has none), then recheck status. Require the matching pre-edit baseline. Stop on missing/mismatched tooling, identity, authorization, or baseline. Never replace another wave automatically; agree retrospective scope for existing issue edits without a baseline.
4. Implement the approved scope. Run checks through `wavelens record --repo <resolved-root> --scope local -- <command>` from their actual working directories. Preserve failures and distinguish unavailable checks from passed checks.
5. At the end of each human-agreed wave section and the full wave, use `multica issue comment` to record what changed, checks passed or failed, unavailable checks, and remaining work. Maintain status according to the selected-issue lifecycle below.
6. At those same checkpoints, check patch scope and privacy, then run `wavelens preview --no-open --publish --repo <resolved-root>` to attach the visual review and patch to the selected issue. If generation succeeded but publication failed, retry `wavelens publish --repo <resolved-root>` with the existing snapshot. Skip publication only on explicit human instruction.
7. Stop for human review at the agreed checkpoint. Wait for the human's next step or wave.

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

## Respect each platform's default project structure

For each component created with a platform's official init tool, preserve that tool's layout and conventions so its CLI, emulators, tests, and deploy commands continue to work. Discover the components actually present; do not assume this project uses any fixed component folder. Takebase's planned stack does not establish an existing implementation.

- Before adding code, inspect the component's existing layout, configuration, package scripts, entry points, and applicable instructions. Put new code where the established structure expects it.
- Use the platform's own configuration, generation, run, test, and deploy mechanisms. For a Cloudflare component, this may include Wrangler bindings/environments and the existing type-generation script. For a Firebase component, this may include configured targets, the functions package, and rules/index files. Use only paths and commands verified in the current project.
- Do not collapse a component into a single file, scatter it into an ad-hoc layout, move entry points, or invent parallel build, run, or deploy paths.
- Do not re-run init tools or overwrite generated configuration without explicit human approval. When authorized work needs scaffolding, use the platform's official generator or command. If work requires departing from the established platform structure, stop and ask the human first.

## Worker coding conventions

Apply these conventions to source and tests in Cloudflare Worker components when the project uses them. Discover each Worker's actual root and applicable component instructions; do not assume an `apps/` layout or a reference implementation from another repository. These are implementation conventions, not permission to refactor or scaffold application code during bootstrap.

- Use arrow functions (`const name = (...) => { ... }`) rather than function declarations. Classes required by Cloudflare, such as `WorkerEntrypoint`, `WorkflowEntrypoint`, and `DurableObject`, retain class methods; those methods build context and delegate to arrow functions.
- Keep one central export point per Worker. Its `src/index.ts` (or the project's verified Wrangler main) re-exports the default fetch handler, named entrypoint classes, and public symbols; implementation logic lives in the modules it exports.
- Keep one composition root per Worker: `createContext(env, request?)` in its context module builds settings, service clients, and per-request values such as client IP and time in one place.
- Use a request-store module wrapping `AsyncLocalStorage`, with the Workers `nodejs_als` compatibility flag, for server-side request context. Entry points install context once through `runInRequest(createContext(...), fn)`. Internal functions use `useContext()` and `requestLocals.get/set` rather than passing context through every call. `RequestLocals` keys are typed fields, never free-form. Access outside `runInRequest` throws. This state exists only for the scope of one Worker request; it is unrelated to browser localStorage.
- Never keep mutable user, tenant, session, or request data at module scope: isolates handle concurrent requests and module variables persist. Documented local/test instrumentation may use module-level mutable state, but it must not hold production request data.
- Every execution outside a fetch request, including cron handlers, queue consumers, and Workflow steps, opens its own `runInRequest` scope. Each RPC entrypoint method also opens its own scope.
- Preserve established platform structure and read current platform documentation and configuration before implementing compatibility changes. Apply these rules within the human-approved work; report conflicts with the current architecture instead of silently performing a broad migration.

## Node projects

Apply to every component with a `package.json`. These are the house rules; the global `node` skill and its `scripts/node-check` enforce the same ones.

- pnpm only: `pnpm install`, `pnpm add`, `pnpm dlx`. Never npm, npx or yarn, and never commit `package-lock.json` or `yarn.lock`. `package.json` names pnpm in `packageManager`.
- Sources are TypeScript (`.ts`/`.tsx`, config files `*.config.ts`). Never write new `.js`/`.mjs`/`.cjs` source files; generated build output is fine. Run scripts as TypeScript (`node file.ts` on the current LTS, or `pnpm dlx tsx file.ts`).
- Node is the latest LTS, pinned in `.nvmrc` and `engines.node`. Run `~/.agent-stack/skills/node/scripts/node-check --repo <component>` when creating or upgrading a component; it prints the current LTS and what to fix.
- Every app or tool runs through named scripts in the root `package.json`; add a missing one there rather than working around it.
- `PROJECT_GUIDE.md` "Node baseline" lists what this project still has to fix. Migrating existing files (version pins, `engines`) is its own issue; do not mix it into unrelated work.

## Manual checks for the human: one smoke script, not copy-paste

After each section, give the human one command to run, never a list of commands to copy and paste.

- Put the section's manual checks in a bash script under `tests/smoke/` that sources `tests/smoke/lib.sh` (`run`, `check`, `refute`, `start_stack`, `stop_stack`, `second_window`). Expose it as `pnpm smoke:<name>`; the first is `pnpm smoke:diagnostics`.
- Give the human package scripts (`pnpm staging:deploy`, `pnpm staging:health`, …), never raw `node packages/cli/src/bin.ts …` lines. If a needed command has no script, add one to the root `package.json` with its flags fixed (pnpm 12 drops flags passed after the script name).
- Acceptance steps only: static checks, the stack's health and the acceptance journey. Per-section wiring checks are one-off and are not kept in the script; security details belong in the automated tests.
- Keep it simple: plain steps, each printing PASS or FAIL, then a total. No frameworks, options or extra machinery beyond `--quick`. Extend an existing script when the feature fits; add a new one only for a new feature.
- The script starts and stops the local stack itself (`pnpm dev:stack:stop`). When a step truly needs a second terminal, the script says so with `second_window` and waits for Enter.
- The script never prints tokens, passwords or secrets, and never runs stateful checks in parallel with a running stack.
- Run the script yourself before handing it over, and record it with `wavelens record`.

Planning, issue status, and generated prompts do not authorize implementation. Preserve unrelated work and component instructions. Root AGENTS.md is temporary Multica context; never create, edit, delete, restore, stage, or commit it as durable guidance. Do not invoke Jumbo lifecycle/delegation commands or dispatch agents, wakeups, schedules, or automatic follow-up. Commit, push, pull request, and deploy require the corresponding human request; the human always performs the merge. Routine issue statuses and Done follow the selected-issue lifecycle.
