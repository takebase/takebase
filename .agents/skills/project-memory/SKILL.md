---
name: project-memory
description: Keep accepted durable Takebase knowledge in JUMBO.md, with Multica as the task and progress record; Claude Code reads and, on request, edits the file but never runs Jumbo commands.
---

# Project memory
Maintained source: Segutrends workspace skill `project-memory` (`2540b399-c80b-44a4-b734-8b3c70dce8f2`, updated 2026-10-07), re-adapted 2026-12-03. Provider roles: Claude Code plans, implements and delivers; OpenCode is no longer the planner.

`JUMBO.md` holds accepted architecture decisions, invariants, components, dependencies and reusable guidelines. Verify historical entries against current code and human decisions before relying on them.

Capture accepted durable knowledge only when the human requests it or accepts a decision during planning (plan-issue). Edit the matching `JUMBO.md` entry in place rather than duplicating it, date it and name the issue key. Do not store full plans, raw conversations, temporary task status, secrets, credentials or customer-sensitive data.

Multica holds current plans, decisions, progress and check results. Jumbo is not initialized for Takebase; never install, initialize or run Jumbo session, goal, work, worker or delegation commands. Continue from repository evidence and Multica.

Read PROJECT_GUIDE.md and reverify the project before recordkeeping. Cached identity: project Takebase `bbfd9bdd-64a8-477e-af72-98bda7b71493`, workspace `32f24547-641f-44e5-bea6-00215020cdf6` (keys `TAKE-<n>`; pass `--workspace-id` because the CLI default is the old Segutrends workspace), root `/Volumes/Workspace/dev-drakecall/node/takebase`. Stored identity does not select a wave or authorize work. Preserve unrelated content and verify saved results.
