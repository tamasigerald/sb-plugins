# centra-bundles

A Storyblok field plugin where editors order the products inside a [Centra](https://centra.com) bundle. The field says how many bundles have an order, and opens the modal where they are ordered.

**In development.** Nothing can be installed yet.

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

## The order of a bundle

- **Each section is ordered on its own,** by dragging, with the keyboard or by writing the number of a product. Centra gives the sections no name, so the plugin numbers them, in Centra's order. Each change saves the order of every section of the bundle.
- **A product that Centra adds** is at the end of its section, marked as new until an editor moves a product of that bundle, in any section. In a section that Centra adds, every product is new.
- **A product that Centra doesn't return** keeps its place, marked as missing. Only an editor removes it. That can be undone for 6 seconds, and so can going back to Centra's order.
- **The order of a section that Centra no longer has** isn't shown and stays in the story, so it is there if the section comes back. Going back to Centra's order removes it.
- **What `show` adds** is after the product number. Of a custom attribute, the plugin shows its name and its texts, and not the address of an image or a file. Nothing is cut, so an attribute with a long text makes every product higher. The Checkout API has no custom attributes, and the plugin leaves them out there.
- **A bundle is read when it is opened,** and again with the button for fresh data.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`. The Sandbox gives the plugin no token, so there it can only show the demo and the errors. To read a real store, use the plugin in a space: [publish it](../../README.md#try-a-plugin-in-a-space) with `bun run deploy centra-bundles` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-orders.ts` | What the installer writes and what the story has, both checked |
| `src/proxy.ts`, `src/use-proxy-check.ts` | Whether the proxy can be used. The requests, the options and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra), for every plugin |
| `src/demo/` | The invented proxy. Its products are the ones of the demo of `packages/ui` |
| `src/bundles.ts`, `src/use-bundle-list.ts` | Reading the bundles, and the search and the filters |
| `src/use-bundle.ts`, `src/bundle-items.ts` | Reading the open bundle, and its products in the editor's order |
| `src/use-orders.ts` | Each change to what the story has, and its undo |
| `src/list-pane.tsx`, `src/bundle-pane.tsx` | The two panes of the modal. `src/products.tsx` has a product as a row and as a picture |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

The tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.
