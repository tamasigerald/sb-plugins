# sb-plugins

Storyblok field plugins, most of them for stores that run on [Centra](https://centra.com).

An independent project, not affiliated with or endorsed by Storyblok or Centra.

**[Try the plugins in your browser](https://sb-plugins.tamasigerald.com)**, with invented products and without an account.

[![The modal of centra-bundles, where a product is dragged to the second place of a bundle](plugins/centra-bundles/docs/bundle.png)](https://sb-plugins.tamasigerald.com)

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

The proxy needs [four settings](starters/proxy-vercel/README.md#the-four-variables), and has some optional ones. Its routes and errors are in [its README](packages/sb-centra-proxy/README.md).

## Design

A plugin should look like part of Storyblok's editor, not like a separate product.

- **The look comes from Storyblok.** The components are [shadcn](https://ui.shadcn.com) on Tailwind 4, with the colours and measures of [Storyblok's own React theme](https://github.com/storyblok/mui). [ADR 7](docs/adr/0007-shadcn-with-storybloks-look.md)
- **The work goes into how it feels:** dragging, keyboard use, loading without jumps, and empty and error states that say what to do.
- **Plugins import from `packages/ui` only**, so the base can be replaced in one place.

## Not included

- **Space and tool plugins.** They need Storyblok's Premium or Elite plan, OAuth and hosting.
- **Shopify.** [Storyblok's own app](https://www.storyblok.com/apps/storyblok-gmbh@shopify-v2) works on every plan except the free one. Its Centra app needs Premium.
- **Plain image annotations.** Storyblok maintains [a plugin that places numbers on an image](https://github.com/storyblok/pluginsblok/tree/main/apps/field-plugins/annotated-image). `centra-hotspots` is for products.

A person still has to [try the plugins with a screen reader](https://github.com/tamasigerald/sb-plugins/issues/87).

## Support

- **Bugs, ideas and questions** go in an [issue](https://github.com/tamasigerald/sb-plugins/issues/new/choose). There is no promised response time.
- **Security problems** are [reported in private](SECURITY.md), never in an issue.
- **Fixes** are for the latest major version of each piece.

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. If you need help with yours, [get in touch](https://tamasigerald.com/contact).

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says how to report a problem, send a change and run the project. The decisions that are expensive to change, and why each one was made, are in [`docs/adr`](docs/adr/README.md).

## Licence

[MIT](LICENSE)
