# centra-bundles

A Storyblok field plugin where editors order the products inside a [Centra](https://centra.com) bundle. The field says how many bundles have an order, and opens the modal where they are ordered.

**In development.** The modal has the list of bundles, but their products can’t be ordered yet, and nothing can be installed.

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows invented products, and needs no proxy | The field explains how to set it |
| `environment` | `production` or `qa` | `production` |
| `show` | Data to add to each product: `brand`, `collection`, `category` or up to 20 names of custom attributes, separated by commas | Picture, name, variant and product number |
| `pricelist` | ID of the price list whose prices are shown | No prices |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

Options are part of the block's schema, and everyone who can read the schema can read them. Don't put a secret there.

## What it saves

```json
{ "format": 1, "bundles": [{ "id": 501, "sections": [{ "id": 12, "products": [102, 101] }] }] }
```

Only Centra's IDs, with the products of each section in the editor's order. When a newer version of the plugin changes the format, it converts older data when the field opens, and saves it only when an editor changes something. Data that it can't read is never touched.

## The list of bundles

- **Every product of the store is read,** 100 at a time, because Centra can't list only the bundles. A store with many products waits longer when the modal opens. The proxy remembers each answer for a minute.
- **A bundle with an order that Centra doesn't return is marked as missing.** It is asked for by its ID first. Its order stays until an editor removes it, and that can be undone for 6 seconds, also after the modal closes.
- **The categories** are the ones that the bundles have in Centra.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`. The Sandbox gives the plugin no token, so there it can only show the demo and the errors. To read a real store, use the plugin in a space: [publish it](../../README.md#try-a-plugin-in-a-space) with `bun run deploy centra-bundles` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-orders.ts` | What the installer writes and what the story has, both checked |
| `src/proxy.ts` | The requests to the proxy, and what each error says |
| `src/demo/` | The invented products, as the proxy would give them. They are the ones of the demo of `packages/ui` |
| `src/bundles.ts`, `src/use-bundle-list.ts` | Reading the bundles, and the search and the filters |
| `src/use-orders.ts` | Each change to what the story has, and its undo |
| `src/list-pane.tsx`, `src/bundle-pane.tsx` | The two panes of the modal |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

The tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.
