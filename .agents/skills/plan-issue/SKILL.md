---
name: plan-issue
description: Plan one human-selected Takebase issue in the current Claude Code session, record the plan and a compact implementation brief in Multica, and stop for the human's approval before implementing.
---

# Plan one selected issue

Workflow version: 2026-10-11. Built locally on 2026-12-03 from the maintained Segutrends workspace skill `plan-opencode-handoff` (`5c023310-5ce6-4f1f-a74e-af64b783197c`, updated 2026-10-11). Provider roles adapted: Claude Code plans, implements and delivers in human-started sessions. This skill supersedes the local `plan-opencode-handoff`, which stays in place until the human asks to delete it.

Start only when the human names the issue to plan. Do not dispatch or assign agents, schedule runs, create wakeups, auto-start implementation or advance another wave. No mandatory OpenSpec, review-agent chain or planning Markdown mirror.

## Identity (cached context, reverify)

Project Takebase `bbfd9bdd-64a8-477e-af72-98bda7b71493`, workspace Takebase `32f24547-641f-44e5-bea6-00215020cdf6` (issue keys `TAKE-<n>`), root `/Volumes/Workspace/dev-drakecall/node/takebase`. The CLI's default workspace is still the old Segutrends one, so pass `--workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` to every `multica` call. Reverify with `multica project resource list <project> --workspace-id <ws> --output json` that the attached `local_directory` matches the current root; stop on a mismatch.

## Plan

1. Read the selected issue with `multica issue get <key> --workspace-id <ws> --output json` and confirm it belongs to project `bbfd9bdd-64a8-477e-af72-98bda7b71493`; stop on a mismatch without changing anything.
2. Move the issue to the Planning status (see PROJECT_GUIDE.md "Selected issue status lifecycle" for the key) with `multica issue status <key> <status> --no-start --workspace-id <ws>` and read it back.
3. Read its parent milestone and sub-issues, the latest comments, accepted decisions, PROJECT_GUIDE.md, JUMBO.md and applicable component instructions. Then map the affected code with CodeGraph (`codegraph_explore`) first and codebase-memory-mcp next; use `rg`, `ast-grep` or direct reads only for configs, docs or graph gaps.
4. Explain the understood goal and existing behavior. Recommend defaults; ask only questions that change behavior, scope, compatibility or risk. Do not reopen accepted decisions or map the whole project unless asked. Size the work as waves (global `waves-milestones` skill): about 8 files and 400 changed lines per wave, one purpose.
5. Record the agreed plan on the issue with the Multica CLI (`--description-stdin`/`--description-file` or `multica issue comment`, each with `--workspace-id 32f24547-641f-44e5-bea6-00215020cdf6`), preserving unrelated content, and read it back. Keep one concise current-state section: accepted decisions, completed/remaining work, evidence and the next human action.
6. Move the issue to Awaiting Approval and stop. Planning alone does not complete an implementation issue and does not authorize implementation.

## Compact implementation brief

Write it in the issue. Reference the issue for history; do not repeat the whole plan. Use real Markdown bullets, one path per nested bullet. Include:

- Issue key/UUID, workspace, project, absolute root, component working directory and wave label.
- Goal: one demonstrable outcome and observable acceptance.
- Accepted decisions and current progress that change execution; unresolved decisions.
- Read first: exact paths/symbols with short reasons, in reading order.
- Change/Create: allowed paths and intended behavior; mark new paths as proposed.
- Checks: verified commands from PROJECT_GUIDE.md, their working directories and expected observations; mark inferred commands as proposed. Name the `pnpm smoke:<name>` script the wave extends or adds.
- Boundaries: exclusions, existing edits to preserve, permissions not granted.
- Preflight/review (below) with real values filled in.
- Stop: human review after this issue; no automatic agents, other issue, Git delivery, deployment or Done.

## Required Wavelens obligations in every brief

- `wavelens status --repo /Volumes/Workspace/dev-drakecall/node/takebase`
- If no active wave: `wavelens begin <TAKE-key> --repo /Volumes/Workspace/dev-drakecall/node/takebase --wave <label> --workspace-id 32f24547-641f-44e5-bea6-00215020cdf6` (add `--profile` only if a profile is actually configured).
- Recheck status; require a matching pre-edit baseline for this repo, issue and workspace. Never replace another wave automatically; if an older wave is still active, the human closes it first (`wavelens close`). If this issue already has unrecorded edits, stop and agree a retrospective scope.
- Checks run through `wavelens record --repo <root> --scope local -- <command>` from their real working directory, one literal call per check (no shell loops).
- Final step at each agreed checkpoint: `wavelens preview --no-open --publish --repo <root>`; if generation succeeded and publication failed, `wavelens publish --repo <root>`. Publication never changes status.

Carry the Worker conventions, platform-structure rules, Node rules and smoke-script rule from CLAUDE.md into briefs that touch those areas. Root AGENTS.md is Multica's temporary brief; never edit it.
