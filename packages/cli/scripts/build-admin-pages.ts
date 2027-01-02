// Builds both example Workers' /_admin pages (their admin/ folders) into the
// starter template, so every generated project serves /_admin/ without Svelte
// or Vite of its own. The output is git-ignored; `prepack` runs this, so the
// CLI tarball (and `pnpm example:init`, which installs it) always carries it.
//
//   node packages/cli/scripts/build-admin-pages.ts

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const template = fileURLToPath(new URL("../templates/starter/", import.meta.url));

for (const worker of ["global", "tenant"] as const) {
	const example = join(repository, "examples", "workers", worker);
	const vite = join(example, "node_modules", ".bin", "vite");
	if (!existsSync(vite)) throw new Error(`${example} has no vite: run pnpm install at the repository root`);
	const outDir = join(template, "workers", worker, "public", "_admin");
	const result = spawnSync(
		vite,
		["build", "--config", "admin/vite.config.ts", "--outDir", outDir, "--emptyOutDir", "--logLevel", "warn"],
		{ cwd: example, stdio: "inherit" },
	);
	if (result.status !== 0) throw new Error(`The ${worker} admin pages build failed`);
	console.log(`[admin pages] ${worker}: ${outDir}`);
}
