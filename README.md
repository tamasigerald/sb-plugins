# sb-plugins

Storyblok field plugins, most of them for stores that run on [Centra](https://centra.com).

**Status: planning.** Nothing can be installed yet. The repository stays private until the first plugin is released.

## What it will contain

| Piece | Path | What it does | Released as |
|---|---|---|---|
| `centra-bundles` | `plugins/` | Editors order the products inside a Centra bundle | GitHub release |
| `centra-picker` | `plugins/` | Editors pick and order products, categories, brands or collections | GitHub release |
| `centra-hotspots` | `plugins/` | "Shop the look": editors link an image to Centra products, and can place each one on the spot where it appears | GitHub release |
| `string-list` | `plugins/` | Editors write a list of texts and order it. It doesn't need Centra | GitHub release |
| `sb-centra-proxy` | `packages/` | Read-only API between the plugins and Centra | npm |
| `sb-centra-client` | `packages/` | Typed access to Centra's catalogue, used by the proxy | npm |
| `ui` | `packages/` | Components built on Storyblok's React theme, and the product picker that two plugins share | Not released |
| `proxy-vercel` | `starters/` | The proxy, ready to deploy with one button | Copied by the deploy button |

## How it fits together

```text
Storyblok editor
  field plugin  ──►  proxy  ──►  Centra Storefront API
  (one option:       (holds      or Checkout API (legacy)
   the proxy's URL)   the token)
```

- **The plugins never hold a Centra token.** Everyone who can open the space can read a plugin's options, and Centra forbids its server token in a browser. The proxy is therefore required, not optional.
- **The proxy checks who is asking.** The plugin sends the token Storyblok gives it, and the proxy asks Storyblok whether it belongs to the configured space.
- **Both Centra APIs return the same shape.** The Storefront API is the main one. The Checkout API is an adapter that can be deleted when Centra retires it. What an API can't return, the plugin hides.
- **The proxy's logic lives in the npm package.** The starter only imports it, so a deployed copy is updated by bumping one dependency. An existing Next.js store can mount the same handler as a route instead.

### Proxy settings

| Variable | Value |
|---|---|
| `CENTRA_API` | `storefront` or `checkout` |
| `CENTRA_ENDPOINT` | URL of the Centra API |
| `CENTRA_TOKEN` | Server token of that API |
| `STORYBLOK_SPACE_ID` | The space whose editors may use the proxy |

`/v1/health` says which setting is wrong and what the connection supports.

## Design

A plugin should look like part of Storyblok's editor, not like a separate product.

- **The look comes from Storyblok.** The base is [`@storyblok/mui`](https://github.com/storyblok/mui), its own React theme.
- **The work goes into how it feels:** dragging, keyboard use, loading without jumps, and empty and error states that say what to do.
- **Plugins import from `packages/ui` only**, so the base can be replaced in one place.

## Versions and releases

[release-please](https://github.com/googleapis/release-please) gives every piece its own version, changelog and tag, such as `centra-bundles-v0.1.0`.

- **Plugins** are published as a GitHub release with the compiled file. Each team deploys it to its own Storyblok account with Storyblok's CLI.
- **A plugin's major version** changes when the JSON it saves or its options change in a way that breaks a store. The saved JSON carries a format number, and the plugin converts older data when it opens.
- **The proxy's API** has its own version in the path (`/v1`), so plugins and proxy can be updated separately.

## Plan

1. Monorepo, CI and releases.
2. Two pieces that can be built at the same time: the proxy with both Centra adapters and the Vercel starter, and the design base in `ui`.
3. `centra-bundles` v0.1. The repository becomes public here, because the deploy button and the releases need it.
4. `centra-picker` v0.2, and an entry in [Storyblok's list of community plugins](https://github.com/storyblok/pluginsblok/tree/main/apps/field-plugins).
5. `centra-hotspots` v0.3, which reuses the picker.
6. `string-list`.
7. A command that finds products saved in Storyblok that no longer exist in Centra.

Out of scope for now:

- **Space and tool plugins.** They need Storyblok's Premium or Elite plan, OAuth and hosting.
- **Shopify.** [Storyblok's own app](https://www.storyblok.com/apps/storyblok-gmbh@shopify-v2) works on every plan except the free one. Its Centra app needs Premium.
- **Plain image annotations.** Storyblok maintains [a plugin that places numbers on an image](https://github.com/storyblok/pluginsblok/tree/main/apps/field-plugins/annotated-image). `centra-hotspots` is for products.

## Open decisions

These are expensive to change after the first release, so they are settled before step 2.

1. **Bundle order: where it is saved.** One field that holds the order of every bundle in the store, or one field per bundle.
2. **Bundle order: when Centra changes.** Where a product added to the bundle later appears, and what happens to one that was removed.
3. **Picker: what is saved.** Only IDs, or also the URI that a store needs to link to a category.
4. **Market, language and price list.** Which ones the editor sees, and who chooses them.
5. **Proxy: how many spaces.** One space per deployment, or several.
6. **Proxy: caching.** How long an editor may see old data after a change in Centra.
7. **Hotspots: what a point holds.** One product or several, whether the image is chosen in the plugin or comes from another field, and whether the editor or the store chooses between the list and the points.
8. **Support.** What is promised to people who use the plugins, and for how long the Checkout API is kept.

## Rules

- The code is written from scratch. No file comes from a client's store or from earlier private plugins.
- Tests, screenshots and the demo use invented products. No client data, name or token enters the repository, its issues or its history.
