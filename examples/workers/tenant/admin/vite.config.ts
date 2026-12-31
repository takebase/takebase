import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// The tenant Worker's standalone admin (segudesk-admin contract): Diagnostics
// and Secrets, built into ../public/_admin/ for the ASSETS binding. The CLI runs
// this once before `takebase dev`, `build` and `deploy` (every tenant shares
// this folder), and `pnpm test` before the Worker tests. Everything must run
// under the contract's CSP: no inline script, no data: URLs, no eval.
export default defineConfig({
	root: import.meta.dirname,
	base: "/_admin/",
	plugins: [svelte({ compilerOptions: { css: "injected", runes: true } })],
	build: {
		outDir: "../public/_admin",
		emptyOutDir: true,
		manifest: "manifest.json",
		assetsInlineLimit: 0,
		modulePreload: { polyfill: false },
		sourcemap: false,
	},
});
