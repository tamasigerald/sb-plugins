# centra-picker

A Storyblok field plugin where editors pick products of a [Centra](https://centra.com) store and put them in order, or do the same with categories, brands or collections. The field shows what is picked, and opens the modal with the picker.

**In development.** Nothing can be installed yet.

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows invented items of every type, and needs no proxy | The field explains how to set it |
| `environment` | `production` or `qa` | `production` |
| `types` | What editors can pick: one or more of `product`, `category`, `brand` and `collection`, separated by commas | `product` |
| `show` | Data to add to each product: `brand`, `collection`, `category` or up to 20 names of custom attributes, separated by commas | Picture, name, variant and product number |
| `save` | Data to save next to each ID: one or more of `uri`, `name` and `productNumber`, separated by commas | Only the ID |
| `min`, `max` | The least and the most items, from 1 to 10000 | No limit |
| `pricelist` | ID of the price list whose prices are shown | No prices |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

Options are part of the block's schema, and everyone who can read the schema can read them. Don't put a secret there.

### What each type has

`show` and `save` are one list for every type in `types`. Each type uses what it has and ignores the rest. A value that none of the field's types has is a wrong option.

| Type | Always shown | `show` adds | `save` accepts |
|---|---|---|---|
| `product` | Picture, name, variant and product number | `brand`, `collection`, `category` and custom attributes | `uri`, `name`, `productNumber` |
| `category` | Name with its path, such as "Women / Shoes" | Nothing | `uri`, `name` |
| `brand`, `collection` | Name | Nothing | `uri`, `name` |

**A type that the connection doesn't support isn't offered,** such as brands and collections through Centra's Checkout API. If it is the only one of the field, the field says so. If items of it are already picked and the field has other types, the field says to pick something else, and the picker opens. Prices and custom attributes that the connection doesn't have are left out. When the proxy can't tell which of them it doesn't have, products come without any of the data of `show` and `pricelist`.

## What it saves

```json
{ "format": 1, "type": "category", "items": [{ "id": 7, "uri": "women/shoes" }] }
```

The items of one type, in the editor's order, with Centra's IDs. The rest is there only with the option `save`. The `name` of a category is its own, "Shoes", without its path.

- **What `save` adds is a copy.** It is written again when an editor changes the field, and not when the field opens, so it gets old when Centra changes. A missing item keeps the copy that it had, and so does one that couldn't be loaded.
- **Opening the field changes nothing** in the story, whatever the options or Centra say.
- **Data that it can't read is never touched.** The field says so.

## The picker

It has what can be picked on one side, and the selection in its order on the other. On a phone they are shown one at a time.

- **Products** are searched by Centra, and filtered by category, brand and collection. Only the filters that the connection supports are there. Centra ignores a filter that isn't turned on in the settings of its API, so the proxy refuses it and the picker says so.
- **Categories, brands and collections** are searched by their names. The proxy has no search for them, so the plugin reads all the names once, and searches in the browser.
- **25 are shown at a time,** and "Show 25 more" adds the next ones.
- **What is picked stays** through searches, filters and pages. Each change is saved at once, so "Done" only closes the modal.
- **A selection has one type.** Opening the tab of another one empties it, which can be undone for 6 seconds, also after the modal closes. With nothing picked, the story isn't changed until something is.
- **At `max` nothing more can be picked,** and the picker says so in its place. Something has to be removed first.
- **Fresh data** is for a store that has just changed: the proxy remembers what Centra says for a while. The button asks again for the results, the filters and what is picked.

## The selection

In the field and in the picker:

- **Ordering** works with the mouse, a finger or the keyboard: space picks an item up, the arrows move it, and space drops it. Screen readers hear its position.
- **Removing** an item can be undone for 6 seconds, also after the modal opens or closes, unless the story has changed since.
- **An item that Centra doesn't return** keeps its place, marked as missing. It may be inactive, or outside the markets that the proxy allows, and it may come back. Only an editor removes it.
- **A product that some markets don't sell** says which ones.
- **Fewer items than `min` or more than `max`** are explained in the field. The selection is saved all the same, so check the number in the store too. Missing items count.
- **A wrong option** keeps the picker closed, and what is picked can still be ordered and removed. A wrong `save` leaves every copy as it was, and a wrong `min` or `max` sets no limit.
- **A selection of a type that is no longer in `types`** is still shown. Picking an item of another type replaces it, which can be undone.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`. The Sandbox gives the plugin no token, so there it can only show the demo and the errors. Write `product,category,brand,collection` in `types` to see every type.

To read a real store, use the plugin in a space: [publish it](../../README.md#try-a-plugin-in-a-space) with `bun run deploy centra-picker` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-selection.ts` | What the installer writes and what the story has, both checked |
| `src/types.ts` | The types, their words, their path in the proxy and what each one can save |
| `src/catalogue.ts`, `src/use-catalogue.ts` | Reading the items of a selection, what the connection supports, and the copies of `save` |
| `src/use-selection.ts` | Each change to what the story has, and its undo |
| `src/field.tsx`, `src/item-row.tsx` | The button that opens the picker, and the list under it |
| `src/modal.tsx` | The modal: what the `picker` of `packages/ui` shows, and which type is open |
| `src/use-results.ts` | What can be picked of a type, with its search, its filters and its pages. `src/use-products.ts` asks Centra for the products of a search, and `src/use-names.ts` reads every name of the other types. Both only use the latest answer |
| `src/results.ts` | The requests of both |
| `src/demo/` | The invented proxy. Its items are in `packages/ui/demo/src/catalogue.ts` |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

The requests to the proxy, the options that every plugin has and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra).

Most tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.
