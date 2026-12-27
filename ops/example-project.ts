import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packAll, tarballName, tarballOverrides } from "../tests/packaging/consumer.ts";

// A clean Takebase project in projects/example, built from this checkout, for trying
// the framework the way a developer would (see projects/README.md).
//   node ops/example-project.ts reset   empty projects/example and pack the packages
//   node ops/example-project.ts init    generate the project there and install it
// Both folders are git-ignored. Local emulators and local D1 only.

const root = fileURLToPath(new URL("..", import.meta.url));
const example = join(root, "projects", "example");
const packs = join(root, "projects", ".packs");

const run = (label: string, cwd: string, command: string, args: string[]) => {
	console.log(`[example] ${label}`);
	const result = spawnSync(command, args, { cwd, stdio: "inherit" });
	if (result.status !== 0) throw new Error(`${label} failed (exit ${result.status})`);
};

const reset = () => {
	// A stack left running from the example would hold the ports after its files are gone.
	if (existsSync(join(example, "node_modules", ".bin", "takebase"))) {
		spawnSync("pnpm", ["dev:stop"], { cwd: example, stdio: "inherit" });
	}
	rmSync(example, { recursive: true, force: true, maxRetries: 3 });
	mkdirSync(example, { recursive: true });
	rmSync(packs, { recursive: true, force: true });
	console.log("[example] pack the current packages");
	packAll(packs);
	console.log(`[example] ${example} is empty. Next: pnpm example:init`);
};

const init = () => {
	if (!existsSync(join(packs, tarballName("cli")))) throw new Error("No packed packages: run pnpm example:reset first");
	mkdirSync(example, { recursive: true });
	if (readdirSync(example).length > 0) throw new Error(`${example} is not empty: run pnpm example:reset first`);
	const cli = join(packs, "cli");
	rmSync(cli, { recursive: true, force: true });
	mkdirSync(cli);
	run("unpack the CLI", packs, "tar", ["-xzf", tarballName("cli"), "-C", cli]);
	run("takebase init", example, process.execPath, [join(cli, "package", "dist", "bin.js"), "init"]);
	// A user gets the packages from the registry; nothing is published yet, so they come from the tarballs.
	appendFileSync(join(example, "pnpm-workspace.yaml"), `${tarballOverrides(packs).join("\n")}\n`);
	run("pnpm install", example, "pnpm", ["install", "--no-frozen-lockfile"]);
	console.log("[example] ready. Next: cd projects/example && pnpm dev");
};

const command = process.argv[2];
if (command === "reset") reset();
else if (command === "init") init();
else {
	console.error("usage: node ops/example-project.ts reset|init");
	process.exit(2);
}
