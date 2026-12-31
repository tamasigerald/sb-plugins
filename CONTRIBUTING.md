# Contributing

One person maintains this project, so there is no promised response time. A clear report or a small change is the quickest to answer.

## Open an issue

[The forms](https://github.com/tamasigerald/sb-plugins/issues/new/choose) ask for what is needed. These help most:

- **Try it in the [demo](https://sb-plugins.tamasigerald.com) first.** A problem that also happens there can be repeated by anyone, without a store.
- **For an idea, say what you want to do,** and not only what to add. There may be another way.
- **Leave out tokens, the names of stores and customers, and the addresses of proxies.** Everyone can read an issue, and its history keeps what you edit. Pictures of a real store show them too, so take them in the demo.
- **Report a security problem [in private](SECURITY.md).**

## Send a pull request

1. **Open an issue first and wait for an answer,** unless it is a typo or a small fix. What is [not included](README.md#not-included) needs a yes before the work.
2. Name the branch and write the commits as [`AGENTS.md`](AGENTS.md#branches-and-commits) says. The git hooks check both.
3. Add a test that fails without your change. Code that handles a token, checks access or takes input from outside also needs one for each request that it must refuse.
4. Before you change a screen, read [`DESIGN.md`](DESIGN.md). Show the screen before and after, with the invented products of the demo.
5. Run the [checks](AGENTS.md#commands). On GitHub they start once the maintainer allows them. You can leave out `check:qa`, which needs the settings of a real store.

Two rules have no exceptions:

- **Send only what you wrote yourself,** or what its licence lets you share here, with its notice. No file comes from a client's store or from a private plugin. What you send is under this repository's [MIT licence](LICENSE).
- **Tests, pictures and the demo use invented products.** No client data, name or token enters the repository, its issues or its history.

## Development

You need the version of [Node](https://nodejs.org) in `.node-version` and the version of [bun](https://bun.com) in `package.json`. The tests that end in `.browser.test.tsx` or `.browser.test.ts` also need [Google Chrome](https://www.google.com/chrome/) installed, and those of `packages/demo-page` also need WebKit: run `bunx playwright install webkit` in its folder. Then, at the root:

```shell
bun install        # also installs the git hooks
bun run test       # the tests of every piece
bun run build      # builds every piece that has a build
```

`AGENTS.md` lists the other checks. To work on one piece, run its commands in its folder:

| Piece | Run it | Test it | Build it |
|---|---|---|---|
| A plugin, in `plugins/` | `bun run dev`, then open [Storyblok's sandbox](https://plugin-sandbox.storyblok.com/field-plugin/) with the URL it prints | `bun run test` | `bun run build`, which writes one JavaScript file to `dist/` |
| A package, in `packages/` | It runs inside the plugin or the starter that uses it. `sb-centra-proxy` also has `bun run dev`, and so does `ui`, for its [demo](packages/ui/README.md#the-demo). [`demo-page`](packages/demo-page/README.md) is a site of its own | `bun run test` | `bun run build`, when it has one |
| A starter, in `starters/` | `bun install`, then `bun run dev` | `bun run test` | `bun run check:starters`, at the root, builds it as Vercel does, and runs its other checks too |

A starter is not part of the workspace. It has its own lock file and plain versions, because the deploy button copies that folder alone.

### Try a plugin in a space

One command at the root builds a plugin and publishes it to your own Storyblok account:

```shell
bun run deploy centra-bundles
```

Copy `.env.storyblok.example` to `.env.storyblok` first, at the root of the main checkout, and fill it in. Every worktree uses that one file.

The command shows the name, the place and the code that it is about to publish, and asks once. It warns you when that code isn't an up-to-date `main` without changes.

| Option | What it does |
|---|---|
| `--name acme-bundles-test` | Publishes with that name, without your prefix, so a test version doesn't replace the plugin |
| `--yes` | Doesn't ask. Without another `--name`, it refuses code that isn't an up-to-date `main` without changes |

A new plugin in `my-plugins` still has to be assigned to a space, in **My account → My plugins**. Other teams don't use this command: they install the compiled file of a [release](#versions-and-releases).

## Versions and releases

[release-please](https://github.com/googleapis/release-please) gives every piece its own version, changelog and tag, such as `centra-bundles-v0.1.0`.

- **Plugins** are published as a GitHub release with the compiled file. Each team deploys it to its own Storyblok account with Storyblok's CLI.
- **1.0.0 is a piece's first complete version, and 2.0.0 a complete rewrite or redesign.** After 1.0.0, breaking changes wait for the rewrite. One that can't wait still gives a new major version, because npm installs a new minor one by itself for whoever has `^1.0.0`.
- **Below 1.0.0,** a breaking change gives a new minor version, such as 0.1.0 to 0.2.0, and a feature or a fix gives 0.1.1.
- **1.0.0 comes out only when you ask for it,** and so does a 2.0.0 that breaks nothing. Put `Release-As: 1.0.0` or `Release-As: 2.0.0` at the end of the message of a commit that changes a file in the piece's folder. An empty commit would give that version to every piece.
- **In a plugin, a breaking change** is one in the JSON it saves or in its options that breaks a store. The saved JSON carries a format number, and the plugin converts older data when it opens.
- **The proxy's API** has its own version in the path (`/v1`), so plugins and proxy can be updated separately.

How a release works:

1. release-please keeps one release pull request open for each piece that has something to release. It reads the commits on `main`. A job then adds the new version to `bun.lock`, in a commit of its own.
2. Merging that pull request creates the tag, the changelog and the GitHub release.
3. For a plugin, CI builds it and attaches the compiled file and its `field-plugin.config.json`. For an npm package, CI packs it with `bun pm pack` and publishes that file with npm's trusted publishing. The repository variable `NPM_PUBLISH` is `true`. Any other value turns publishing off.

Good to know:

- **Only commits that change files in a piece's folder release that piece.** After a change in `packages/ui` or in the catalog that a plugin has to ship, add a commit in that plugin's folder too.
- **Merge the first release of a package before the release of an npm package that depends on it.** CI refuses to pack a package whose dependency was never released.
- **While `NPM_PUBLISH` isn't `true`, keep the release pull requests of the npm packages open.** If you merge one, that version gets its tag but never reaches npm, not even when publishing is turned on again. CI doesn't notice, and would still pack a package that depends on it.
- **After a release of the proxy, update the starter.** The deploy button copies its lock file, so new proxies get the version that is in it. Run `bun update` in `starters/proxy-vercel`, or `bun update --latest sb-centra-proxy` when the release breaks something.
- **GitHub doesn't run CI on a release pull request by itself**, because a workflow opened it. Press "Approve workflows to run" in it.
- **`.release-please-manifest.json` and the `main` branch keep their names after v0.1.** Installed plugins read the latest versions from there.
