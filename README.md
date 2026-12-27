# sb-plugins

Storyblok field plugins, most of them for stores that run on [Centra](https://centra.com).

An independent project, not affiliated with or endorsed by Storyblok or Centra.

**[Try the plugins in your browser](https://sb-plugins.tamasigerald.com)**, with invented products and without an account.

## Install

A plugin is a file that you add to your own Storyblok account. The three that read products from Centra also need the proxy, which keeps your Centra token on a server. You can try them first without it, with invented products.

| To install | Follow | Needs the proxy |
|---|---|---|
| `centra-bundles` | [Its steps](plugins/centra-bundles/README.md#install-it) | Yes |
| `centra-picker` | [Its steps](plugins/centra-picker/README.md#install-it) | Yes |
| `centra-hotspots` | [Its steps](plugins/centra-hotspots/README.md#install-it) | Yes |
| `string-list` | [Its steps](plugins/string-list/README.md#install-it) | No |
| The proxy | [The button that deploys it to Vercel](starters/proxy-vercel/README.md#deploy-it) | |

One proxy is enough for all the plugins of a store.

## What it contains

| Piece | Path | What it does | Released as |
|---|---|---|---|
| `centra-bundles` | `plugins/` | Editors order the products inside a Centra bundle | GitHub release |
| `centra-picker` | `plugins/` | Editors pick and order products, or categories, brands or collections | GitHub release |
| `centra-hotspots` | `plugins/` | "Shop the look": editors link an image to Centra products, and can place them on the spots where they appear | GitHub release |
| `string-list` | `plugins/` | Editors write a list of texts and order it. It doesn't need Centra | GitHub release |
| `sb-centra-proxy` | `packages/` | Read-only API between the plugins and Centra | npm |
| `sb-centra-client` | `packages/` | Typed access to Centra's catalogue, used by the proxy | npm |
| `ui` | `packages/` | Components with Storyblok's look, and the product picker that two plugins share | Not released |
| `demo-page` | `packages/` | [A page](https://sb-plugins.tamasigerald.com) to try each plugin without an account | Not released |
| `proxy-vercel` | `starters/` | [The proxy, ready to deploy to Vercel with one button](starters/proxy-vercel/README.md) | Copied by the deploy button |

## How it fits together

```text
Storyblok editor
  field plugin  ──►  proxy  ──►  Centra Storefront API
  (the proxy's URL   (holds      or Checkout API (legacy)
   and environment)   the token)
```

- **The plugins never hold a Centra token.** Everyone who can open the space can read a plugin's options, and Centra forbids its server token in a browser. The proxy is therefore required, not optional.
- **The proxy checks who is asking.** Its URL is on the internet, so without a check anyone could read the store's catalogue, with its hidden markets. The plugin sends the token Storyblok gives each editor, and the proxy asks Storyblok whether it belongs to one of the configured spaces. The public token, which stores show in their pages, isn't accepted.
- **Both Centra APIs return the same shape.** The Storefront API is the main one. The Checkout API is an adapter that can be deleted when Centra retires it. What an API can't return, the plugin hides.
- **The proxy's logic lives in the npm package.** The starter only imports it, so a deployed copy is updated by bumping one dependency. An existing Next.js store can mount the same handler as a route instead.

### Proxy settings

| Variable | Value |
|---|---|
| `CENTRA_API` | `storefront` or `checkout` |
| `CENTRA_ENDPOINT` | URL of the Centra API |
| `CENTRA_TOKEN` | Server token of that API. For the Storefront API, one in no-session mode. For the Checkout API, its shared secret |
| `STORYBLOK_SPACE_IDS` | The spaces whose editors may use the proxy, separated by commas |

These are optional:

| Variable | Value | Without it |
|---|---|---|
| `CENTRA_MARKETS` | The IDs of the markets whose products editors may see | All of them |
| `CENTRA_LANGUAGE` | The language of the names that editors see | Centra's default |
| `QA_CENTRA_ENDPOINT`, `QA_CENTRA_TOKEN` | The same two values, for Centra's QA | A plugin set to QA shows an error |

`/v1/health` says which setting is wrong and what the connection supports. The [proxy's README](packages/sb-centra-proxy/README.md) has its routes and errors.

## Design

A plugin should look like part of Storyblok's editor, not like a separate product.

- **The look comes from Storyblok.** The components are [shadcn](https://ui.shadcn.com) on Tailwind 4, with the colours and measures of [Storyblok's own React theme](https://github.com/storyblok/mui). [ADR 7](docs/adr/0007-shadcn-with-storybloks-look.md)
- **The work goes into how it feels:** dragging, keyboard use, loading without jumps, and empty and error states that say what to do.
- **Plugins import from `packages/ui` only**, so the base can be replaced in one place.

## Documentation

Each plugin has a README for the developers and agencies that install it. It is short and pleasant to read, and covers what the plugin does, how to install it, its options, how a store reads what it saves, and best practices, such as which story to put it in.

## Development

You need the version of [Node](https://nodejs.org) in `.node-version` and the version of [bun](https://bun.com) in `package.json`. The tests that end in `.browser.test.tsx` or `.browser.test.ts` also need [Google Chrome](https://www.google.com/chrome/) installed. Then, at the root:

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

1. release-please keeps one release pull request open for each piece that has something to release. It reads the commits on `main`.
2. Merging that pull request creates the tag, the changelog and the GitHub release.
3. For a plugin, CI builds it and attaches the compiled file and its `field-plugin.config.json`. For an npm package, CI packs it with `bun pm pack` and publishes that file with npm's trusted publishing. The repository variable `NPM_PUBLISH` is `true`. Any other value turns publishing off.

Good to know:

- **Only commits that change files in a piece's folder release that piece.** After a change in `packages/ui` or in the catalog that a plugin has to ship, add a commit in that plugin's folder too.
- **Merge the first release of a package before the release of an npm package that depends on it.** CI refuses to pack a package whose dependency was never released.
- **While `NPM_PUBLISH` isn't `true`, keep the release pull requests of the npm packages open.** If you merge one, that version gets its tag but never reaches npm, not even when publishing is turned on again. CI doesn't notice, and would still pack a package that depends on it.
- **After a release of the proxy, update the starter.** The deploy button copies its lock file, so new proxies get the version that is in it. Run `bun update` in `starters/proxy-vercel`, or `bun update --latest sb-centra-proxy` when the release breaks something.
- **GitHub doesn't run CI on a release pull request by itself**, because a workflow opened it. Press "Approve workflows to run" in it.
- **`.release-please-manifest.json` and the `main` branch keep their names after v0.1.** Installed plugins read the latest versions from there.

## Plan

Steps 1 to 6 are done.

1. Monorepo, CI and releases.
2. Two pieces that can be built at the same time: the proxy with both Centra adapters, and the design base in `ui`.
3. The four plugins, and a page to try them without an account.
4. The plugins are tried on a real phone. Then the repository is checked for private names and becomes public. A person still has to [try them with a screen reader](https://github.com/tamasigerald/sb-plugins/issues/87).
5. `string-list` is released first, because it needs no proxy.
6. The proxy goes to npm, and the Vercel starter uses it from there.
7. `centra-bundles`, `centra-picker` and `centra-hotspots` are released, in any order. Each one starts at 0.1.0. With the release of `centra-picker` comes an entry in [Storyblok's list of community plugins](https://github.com/storyblok/pluginsblok/tree/main/apps/field-plugins).
8. A command that finds products saved in Storyblok that no longer exist in Centra.

Out of scope for now:

- **Space and tool plugins.** They need Storyblok's Premium or Elite plan, OAuth and hosting.
- **Shopify.** [Storyblok's own app](https://www.storyblok.com/apps/storyblok-gmbh@shopify-v2) works on every plan except the free one. Its Centra app needs Premium.
- **Plain image annotations.** Storyblok maintains [a plugin that places numbers on an image](https://github.com/storyblok/pluginsblok/tree/main/apps/field-plugins/annotated-image). `centra-hotspots` is for products.

## Decisions

The ones that are expensive to change have a record that explains why.

1. **Bundle order: where it is saved.** A list of bundles in one field, in whatever story the store chooses. One field for all of them is recommended. [ADR 1](docs/adr/0001-bundle-orders-are-a-list-in-any-story.md)
2. **Bundle order: when Centra changes.** New products go to the end of their section. Missing ones keep their place, and the store skips them. [ADR 2](docs/adr/0002-missing-products-keep-their-place.md)
3. **Picker: what is saved.** One type per selection, and only IDs. An installer can add the URI, the name or the product number. [ADR 3](docs/adr/0003-save-ids-and-other-data-only-on-request.md)
4. **Market, language and price list.** Editors see every market and are told where a product isn't sold. Names are in one language. Prices are hidden unless the installer chooses a price list. None of it is saved.
5. **Proxy: how many spaces.** One Centra and its QA for each proxy, and as many spaces as the store has. An option in the plugin chooses the environment. [ADR 4](docs/adr/0004-one-proxy-per-centra-with-qa-in-the-url.md)
6. **Proxy: caching.** Products and bundles can be 1 minute old, and categories, brands and collections 5. A button in the plugin asks for fresh data.
7. **Hotspots: what a point holds.** One or more products, in their own order. The image is chosen in the plugin, and the editor chooses between the list and the points. [ADR 5](docs/adr/0005-points-hold-products-from-one-list.md)
8. **Support.** Issues on GitHub, with no promised response time, and fixes for the latest major version only. Security problems are [reported in private](SECURITY.md). The Checkout API is kept until Centra retires it. [ADR 6](docs/adr/0006-checkout-api-until-centra-retires-it.md)

## Rules

- The code is written from scratch. No file comes from a client's store or from earlier private plugins.
- Tests, screenshots and the demo use invented products. No client data, name or token enters the repository, its issues or its history.

## Licence

[MIT](LICENSE)
