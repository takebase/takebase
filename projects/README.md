# Example project

`projects/example` is a clean Takebase project, generated from this checkout, for trying
the framework the way a developer does. Everything in it is git-ignored and can be thrown
away at any time.

```sh
pnpm example:reset    # empty projects/example and pack the current packages
pnpm example:init     # generate the project there (takebase init) and install it
cd projects/example
pnpm dev              # http://localhost:5173, sign in as demo@example.test / local-only-password
pnpm health           # in a second terminal
pnpm dev:stop         # frees the ports
```

`pnpm example:init` does what a user would do with `takebase init` and `pnpm install`,
with one extra step: the `@takebase/*` packages are not on a registry yet, so it points
the project's `pnpm-workspace.yaml` at the tarballs packed into `projects/.packs`. Run
`pnpm example:reset` again after changing the packages.

The example uses the same local ports as this repository's `pnpm dev:stack` (8787, 8788,
5173 and the Firebase emulators), so run one at a time.

`pnpm demo:m8` runs this whole flow and checks each step: it is the demo of Milestone 8.
