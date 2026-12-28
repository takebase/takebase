import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// The global Worker's standalone admin (segudesk-admin contract), built into
// ../public/_admin/ for the ASSETS binding. Wrangler's build step runs this
// before `wrangler dev` and `wrangler deploy`. Everything must run under the
// contract's CSP: no inline script, no data: URLs, no eval.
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
