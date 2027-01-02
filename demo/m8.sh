#!/usr/bin/env bash
# demo/m8.sh: the demo of Milestone 8, "Try Takebase on a clean project, with each Worker's own /_admin".
# It is the milestone's acceptance and its regression check. Copy it from the demo-first skill's demo-template.sh,
# keep the helpers, and replace the example steps at the bottom with this milestone's.
#   bash demo/mN.sh          this demo only
#   bash demo/mN.sh --all    every earlier demo/m<k>.sh first, in order from the lowest one present up to N-1
#                            (a gap after the first demo fails: every demo milestone keeps its demo), then this one
# Prints PASS or FAIL per step and a total; exits 1 when any step or earlier demo failed, 2 on bad usage.
# Never prints secrets; read them from the environment (export DEMO_TOKEN=... before running).
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
me="$(basename "$0")"
n="$(printf '%s' "$me" | sed -nE 's/^m([1-9][0-9]*)\.sh$/\1/p')"   # m1.sh, m2.sh ... m10.sh: no leading zeros
BASE_URL="${BASE_URL:-http://localhost:8787}"
pass=0 fail=0 earlier=0

case "${1:-}" in
  "") ;;
  --all)
    [ -n "$n" ] || { echo "--all needs this file named demo/m<N>.sh, N without leading zeros (m8.sh, not m08.sh)" >&2; exit 2; }
    first="$n" # the lowest demo present: milestones before it (planned before demo-first) have none
    for f in "$here"/m*.sh; do
      k="$(basename "$f" | sed -nE 's/^m([1-9][0-9]*)\.sh$/\1/p')"
      if [ -n "$k" ] && [ "$k" -lt "$first" ]; then first="$k"; fi
    done
    for ((k = first; k < n; k++)); do # milestone order: m1, m2, ... m10, not the shell's alphabetical order
      [ -f "$here/m$k.sh" ] || { echo "MISSING m$k.sh (every earlier milestone keeps its demo)"; earlier=$((earlier + 1)); continue; }
      echo "== m$k.sh"
      bash "$here/m$k.sh" || earlier=$((earlier + 1))
    done
    echo "== $me" ;;
  *) echo "usage: bash demo/$me [--all]" >&2; exit 2 ;;
esac

step() { # step "<what a person sees>" <command...>: PASS when the command exits 0
  local what="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "PASS $what"; pass=$((pass + 1)); else echo "FAIL $what"; fail=$((fail + 1)); fi
}
has() { # has "<text>" <command...>: exit 0 when the command's output contains the text
  local want="$1" out; shift
  out="$("$@" 2>/dev/null)" || return 1
  case "$out" in *"$want"*) return 0 ;; *) return 1 ;; esac
}

root="$(cd "$here/.." && pwd)"
example="$root/projects/example"
log="${TMPDIR:-/tmp}/takebase-demo-m8" # each step's full output
mkdir -p "$log"
started=0

ports_free() { # the example and the repository's dev:stack share these ports
  local port
  for port in 8787 8788 5173; do
    ! lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 || return 1
  done
}
reset_example() {
  (cd "$root" && pnpm example:reset) >"$log/reset.log" 2>&1 && [ -d "$example" ] && [ -z "$(ls -A "$example")" ]
}
init_example() {
  (cd "$root" && pnpm example:init) >"$log/init.log" 2>&1 &&
    [ -f "$example/takebase.jsonc" ] && [ -x "$example/node_modules/.bin/takebase" ]
}
start_example() { # pnpm dev in the background, then wait up to 300 s for pnpm health to pass
  (cd "$example" && pnpm dev >"$log/dev${TAKEBASE_ADMIN_ROLE:+-$TAKEBASE_ADMIN_ROLE}.log" 2>&1 &)
  started=1
  local waited=0
  until (cd "$example" && pnpm health) >"$log/health.log" 2>&1; do
    sleep 3
    waited=$((waited + 3))
    [ "$waited" -lt 300 ] || return 1
  done
}
stop_example() {
  started=0
  (cd "$example" && pnpm dev:stop) >"$log/dev-stop.log" 2>&1 && ports_free
}
first_tenant_backups() { # the first tenant /_admin lists answers with its backups (none yet in a new project)
  local id
  id="$(curl -fsS "$BASE_URL/_admin/api/tenants" | sed -nE 's/^\{"tenants":\[\{"id":"([^"]+)".*/\1/p')"
  [ -n "$id" ] && has '"backups":[' curl -fsS "$BASE_URL/_admin/api/tenants/$id/backups"
}
start_as_viewer() { # the same example, its /_admin operator now a viewer
  TAKEBASE_ADMIN_ROLE=viewer start_example
}
status_is() { # status_is <code> <curl args...>: exit 0 when the HTTP status is <code>
  local want="$1"; shift
  [ "$(curl -sS -o /dev/null -w '%{http_code}' "$@")" = "$want" ]
}
back_up_example() { # a local backup of the whole example, taken with its stack down
  (cd "$example" && pnpm exec takebase backup create --all) >"$log/backup.log" 2>&1
}
restore_target_usable() { # the restore review names the target inside the example's tenant Worker folder
  local id backup
  id="$(curl -fsS "$BASE_URL/_admin/api/tenants" | sed -nE 's/^\{"tenants":\[\{"id":"([^"]+)".*/\1/p')"
  backup="$(curl -fsS "$BASE_URL/_admin/api/tenants/$id/backups" | sed -nE 's/^\{"backups":\[\{"backupId":"([^"]+)".*/\1/p')"
  [ -n "$id" ] && [ -n "$backup" ] || return 1
  curl -fsS "$BASE_URL/_admin/api/tenants/$id/backups/$backup/restore-plan" >"$log/restore-plan.json" &&
    grep -q '"database":"workers/tenant/\.wrangler/restore-' "$log/restore-plan.json" &&
    [ -d "$example/workers/tenant" ]
}
TENANT_URL="${TENANT_URL:-http://localhost:8788}" # the starter's demo tenant
trap '[ "$started" = 1 ] && stop_example' EXIT

# Wave 8.1: a clean project, generated from this checkout, starts and stops.
step "nothing else holds the local ports (8787, 8788, 5173)" ports_free
step "pnpm example:reset leaves an empty projects/example" reset_example
step "pnpm example:init generates and installs a Takebase project" init_example
step "pnpm dev in the example starts and pnpm health passes" start_example
# Waves 8.2 and 8.3: the global Worker's own /_admin answers the local operator and lists every tenant.
step "/_admin/me answers the local operator" has '"email":"operator@example.test"' curl -fsS "$BASE_URL/_admin/me"
step "/_admin/api/tenants lists the example's tenants" has '"tenants":[{' curl -fsS "$BASE_URL/_admin/api/tenants"
# Wave 8.4: the operator API lists a tenant's backups (the Backups page's first call).
step "/_admin/api/tenants/<first tenant>/backups answers" first_tenant_backups
# Wave 8.8: generated projects ship both Workers' built /_admin pages (no separate admin app).
step "/_admin/ opens the global Worker's admin page" has '<div id="admin">' curl -fsS "$BASE_URL/_admin/"
step "/_admin/ opens the demo tenant Worker's admin page" has '<div id="admin">' curl -fsS "$TENANT_URL/_admin/"
step "pnpm dev:stop in the example frees the ports" stop_example
# Wave 8.8: a viewer operator reads, but is refused an admin-only action.
step "pnpm dev with TAKEBASE_ADMIN_ROLE=viewer starts and pnpm health passes" start_as_viewer
step "/_admin/me answers the operator as a viewer" has '"role":"viewer"' curl -fsS "$TENANT_URL/_admin/me"
step "a viewer creating a tenant record through /_admin is refused (403)" status_is 403 -X POST \
  -H 'content-type: application/json' -d '{"title":"demo"}' "$TENANT_URL/_admin/api/collections/notes/records"
step "pnpm dev:stop in the example frees the ports again" stop_example
# Wave 8.9: the restore review of a new local backup names a target an operator can use as written.
step "takebase backup create --all backs up the stopped example" back_up_example
step "pnpm dev in the example starts again with the backup" start_example
step "the restore review names workers/tenant/.wrangler/restore-<id>" restore_target_usable
step "pnpm dev:stop in the example frees the ports a third time" stop_example

echo "demo ${me%.sh}: $pass passed, $fail failed (logs: $log)"
[ "$earlier" -eq 0 ] || echo "earlier demos failed or missing: $earlier (see their FAIL and MISSING lines above)"
[ "$fail" -eq 0 ] && [ "$earlier" -eq 0 ]
