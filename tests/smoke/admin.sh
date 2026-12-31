#!/usr/bin/env bash
# Local acceptance smoke of the SEGU-222 admin (Wave 5-4): static checks
# (including the admin's svelte-check and its static build to public/), the
# S-5-4-01 journey in a browser (pnpm e2e:admin), the global Worker's /_admin
# journey (pnpm e2e:admin:global, Waves 8.3 and 8.4: Access and Backups), each
# tenant Worker's /_admin journey (pnpm e2e:admin:tenant, Wave 8.6: Diagnostics
# and Secrets), and the stack's health with the admin served on :5174, the
# global /_admin page on :8787, and each tenant Worker's /_admin page and
# operator API (Waves 8.5 and 8.6) answering for its own tenant only. The
# security details live in the automated tests.
#
#   pnpm smoke:admin            static checks, the journey, then the local stack
#   pnpm smoke:admin --quick    skip lint, typecheck and pnpm test
#
# One terminal is enough: Playwright starts and stops its own fresh stack for
# the journey, then this script starts `pnpm dev:stack` and stops it with
# `pnpm dev:stack:stop` at the end. Emulators and local D1 only.

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

# Never while a stack runs: pnpm test, the journey and dev:stack share local D1
# and ports.
if stack_up; then
	fail "a local stack is running; stop it with pnpm dev:stack:stop"
	finish
fi

if [ "${1:-}" != "--quick" ]; then
	section "Static checks"
	run pnpm lint
	check "pnpm lint" 0
	run pnpm typecheck
	check "pnpm typecheck" 0
	run pnpm test
	check "pnpm test" 0
	run pnpm --filter @takebase/adminui build
	check "admin static build" 0 'Wrote site to "../../public"'
fi

section "Local data keys"
for tenant in tenant-a tenant-b; do
	upper="$(printf '%s' "$tenant" | tr 'a-z-' 'A-Z_')"
	if grep -q "^DATA_KEY_V[0-9]*_${upper}=" "$ROOT/ops/.local.env" 2>/dev/null; then
		pass "$tenant already has a local data key"
	else
		run $CLI secrets init "$tenant"
		check "takebase secrets init $tenant" 0 "the key is never printed"
	fi
done

section "S-5-4-01 journey (Playwright starts its own stack)"
run pnpm e2e:admin
check "pnpm e2e:admin" 0 "2 passed"

section "The global Worker's /_admin journey (Playwright starts its own stack)"
run pnpm e2e:admin:global
check "pnpm e2e:admin:global" 0 "2 passed"
(cd "$ROOT" && pnpm dev:stack:stop >/dev/null 2>&1)

section "Each tenant Worker's /_admin journey (Playwright starts its own stack)"
run pnpm e2e:admin:tenant
check "pnpm e2e:admin:tenant" 0 "4 passed"
# Frees anything Playwright's stack left on the ports before the next start.
(cd "$ROOT" && pnpm dev:stack:stop >/dev/null 2>&1)

start_stack

section "Health"
run $CLI health
check "takebase health" 0 "All Workers are live and ready." "admin: HTTP 200"

section "The global Worker's /_admin door (dev mode, local operator)"
run curl -fsS http://localhost:8787/_admin/me
check "/_admin/me returns the local operator" 0 '"email":"operator@example.test"' '"role":"admin"'
run curl -fsSi http://localhost:8787/_admin/
check "/_admin/ serves the admin page under its CSP" 0 "content-security-policy: default-src 'self'" '<div id="admin">'
run curl -fsS http://localhost:8787/_admin/api/tenants/tenant-a/backups
check "/_admin lists tenant A's backups" 0 '"backups":['
echo "  Open http://localhost:8787/_admin/ to see the operator's Access and Backups pages."

section "Each tenant Worker's /_admin door (dev mode, local operator)"
for pair in tenant-a:8788 tenant-b:8789; do
	tenant="${pair%%:*}"
	port="${pair##*:}"
	run curl -fsS "http://localhost:$port/_admin/api/diagnostics"
	check "$tenant's /_admin/api/diagnostics shows its own tenant" 0 "\"tenantId\":\"$tenant\""
	other="tenant-a"
	[ "$tenant" = tenant-a ] && other="tenant-b"
	refute "$tenant's diagnostics do not show $other" "\"tenantId\":\"$other\""
	run curl -fsSi "http://localhost:$port/_admin/"
	check "$tenant's /_admin/ serves its page under the CSP" 0 "content-security-policy: default-src 'self'" '<div id="admin">'
	script="$(printf '%s' "$OUT" | sed -n 's|.*src="/_admin/\(assets/[^"]*\.js\)".*|\1|p' | head -1)"
	run curl -fsSI "http://localhost:$port/_admin/$script"
	check "$tenant's /_admin/ page script is served" 0 "text/javascript" "immutable"
done
echo "  Open http://localhost:8788/_admin/ and http://localhost:8789/_admin/ to see each tenant's Diagnostics and Secrets."

finish
