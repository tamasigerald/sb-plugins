# Add a piece

A piece is a folder in `packages/` or `plugins/`. `bun run lint:workspace` checks its name, scripts, strict TypeScript, release files and `repository`. The other rules below are yours to check.

## Every piece

- The `name` in its `package.json` is the folder's name, because the tag of its release comes from it.
- Its first version is `0.0.0`, and release-please turns it into `0.1.0`.
- Its `license` and its `author` are the same as in the root `package.json`.
- Its README says, under its first paragraph: "An independent project, not affiliated with or endorsed by Storyblok or Centra." A piece that isn't released doesn't need it.
- It has the scripts `typecheck` and `test`. A plugin also has `build`.
- Its `tsconfig.json` extends `../../tsconfig.base.json` and adds only what it needs.
- A dependency that several pieces use has the version `catalog:`. Another piece has the version `workspace:^`.
- Whatever a build bundles goes in `dependencies`, because `bun run audit` skips `devDependencies`.
- It is in `release-please-config.json` as `"plugins/<name>": {}`, and in `.release-please-manifest.json` as `"plugins/<name>": "0.0.0"`. A package with `"private": true` isn't released, so it is in neither.
- An npm package has a `repository` with this repository's URL and its folder: npm compares it with the repository that publishes.

## A field plugin

1. Generate it with Storyblok's CLI in a temporary folder outside the repository: it installs with npm, which fails on `workspace:` versions.
2. Run its tests and its build there. In the workspace its old Vitest would mix with the root's, and the tests would fail.
3. Move it to `plugins/` without `node_modules`, `package-lock.json`, `.nvmrc`, `.prettierrc` and the ESLint config with its dependencies and script. Remove its `deploy` script and its `.env.local.example` too: `bun run deploy <plugin>`, at the root, publishes every plugin with one token.
4. Fix what `bun run lint` finds, and commit it as generated.
5. Update it in a commit of its own: use `catalog:` for each version, and remove `"esModuleInterop": false`, which TypeScript 7 refuses. The tests and the build pass again, and `dist/` has one JavaScript file.
6. Add `licences()`, from `ui/licences`, at the end of the plugins of its `vite.config.ts`. It puts in the compiled file the licence of each package in it.
7. Add what every piece needs, above. One `tsconfig.json` is enough, so remove `tsconfig.node.json`.

## A starter

A starter, in `starters/`, is outside the workspace, because the deploy button copies its folder alone. `bun run check:starters` checks it that way, and `scripts/starters.test.ts` checks its versions, its links and its button.

- It has its own `bun.lock`, and plain versions such as `^5.1.2`. The ones that the catalog also has are the same.
- It has the scripts `typecheck` and `test`, and no `build`, because Vercel would run it.
- Every link of its README is a full address or a heading of the same file.
- The rules of the README, the `license` and the `author` in "Every piece" are for it too. It has its own `LICENSE`. It isn't released, so its version stays at `0.0.0`.
