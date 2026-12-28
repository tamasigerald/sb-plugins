# centra-picker

A Storyblok field plugin where editors pick products of a [Centra](https://centra.com) store and put them in order, or do the same with categories, brands or collections. The field shows what is picked, and opens the modal with the picker.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

![The field, with three picked products in their order](docs/field.png)

![The picker, with the products of the store on one side and the selection in its order on the other](docs/picker.png)

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token. Storyblok has a Centra app too: see [which one to choose](#this-plugin-or-storybloks-centra-app).

## Install it

1. Deploy the proxy to Vercel with [its button](../../starters/proxy-vercel/README.md#deploy-it), and give it the ID of your Storyblok space. To run it somewhere else, see [its README](../../packages/sb-centra-proxy/README.md). To try the plugin first, skip this step.
2. Download `index.js` and `field-plugin.config.json` from the latest `centra-picker` [release](https://github.com/tamasigerald/sb-plugins/releases?q=centra-picker) into an empty folder.
3. Choose your own name for the plugin, such as `acme-picker`. [A name is unique across every Storyblok account](https://www.storyblok.com/docs/plugins/field-plugins), so `centra-picker` works for one account only.
4. In that folder, deploy it:

   ```shell
   npx @storyblok/field-plugin-cli@latest deploy --name acme-picker --output index.js
   ```

   The command asks for a [personal access token](https://app.storyblok.com/#/me/account?tab=token). When you create it, choose **Full user permission**, because [none of Storyblok's scopes](https://www.storyblok.com/docs/concepts/access-tokens#personal-access-token) is for field plugins. It opens every space that you own, so give it an expiration date.

   When it asks where to deploy the plugin, choose **My Plugins**. The next step is only for that place: with **Partner Portal** or **Organization**, follow [Storyblok's steps for them](https://www.storyblok.com/docs/plugins/field-plugins), which end in an install link for each space.

5. In Storyblok, open **My account → My plugins** and select the plugin. In **Settings & Details → Assigned Spaces**, choose your spaces. Then press **Save**, which stores them, and **Publish**, which [applies the change to those spaces](https://www.storyblok.com/docs/plugins/field-plugins).
6. In a block's schema, add a field, choose **Plugin** as its type and then your plugin in **Custom Type**. Write the proxy's URL in the option `proxyUrl`, or `demo` to try the plugin without a proxy.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows invented items of every type, and needs no proxy | The field explains how to set it |
| `environment` | `production`, the store in the proxy's `CENTRA_ENDPOINT`, or `qa`, the one in its `QA_CENTRA_ENDPOINT` | `production` |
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

**A type that the connection doesn't support isn't offered.** Both of Centra's APIs have the four. If a type that isn't offered is the only one of the field, the field says so. If items of it are already picked and the field has other types, the field says to pick something else, and the picker opens. What the connection doesn't have of a product is left out, such as custom attributes through the Checkout API. When the proxy can't tell which of them it doesn't have, products come without any of the data of `show` and `pricelist`.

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

- **Ordering** works with the mouse, a finger or the keyboard: space picks an item up, the arrows move it, and space drops it. Screen readers hear its position. In the picker, a new position can also be typed in the number of an item.
- **Removing** an item can be undone for 6 seconds, also after the modal opens or closes, unless the story has changed since.
- **An item that Centra doesn't return** keeps its place, marked as missing. It may be inactive, or outside the markets that the proxy allows, and it may come back. Only an editor removes it.
- **A product that some markets don't sell** says which ones.
- **Fewer items than `min` or more than `max`** are explained in the field, and the selection is saved all the same. Missing items count.
- **A wrong option** keeps the picker closed, and what is picked can still be ordered and removed. A wrong `save` leaves every copy as it was, and a wrong `min` or `max` sets no limit.
- **A selection of a type that is no longer in `types`** is still shown. Picking an item of another type replaces it, which can be undone.
- **Data of `save` that is old** is told in the field: "2 products have new data in Centra. Open to update." An item counts when Centra gives it and its copy in the story is different or isn't there. "Update", over the selection in the picker, asks Centra again and writes the copies, in one change. Then the story has to be published. A missing item keeps the copy that it has.
- **Opening the field changes nothing** in the story, whatever the options or Centra say.
- **Data that it can't read is never touched.** The field says so.

## Read it in a store

```json
{ "format": 1, "type": "category", "items": [{ "id": 7, "uri": "women/shoes" }] }
```

These are the items of one type, in the editor's order, with Centra's IDs. The rest of an item is there only with the option `save`. The `name` of a category is its own, "Shoes", without its path.

The items themselves come from Centra, and these functions say which ones to ask for and put them in the editor's order. Copy them into the store as `picked-items.ts`. They have no dependencies:

```ts
type Id = number | string
export type Type = 'product' | 'category' | 'brand' | 'collection'

/** An item of the story. All but the ID is there only with the option `save`. */
export type SavedItem = {
  id: number
  uri?: string
  name?: string
  productNumber?: string
}

const isText = (value: unknown) =>
  value === undefined || typeof value === 'string'

const isItem = (value: unknown) => {
  const { id, uri, name, productNumber } = Object(value)
  return (
    Number.isSafeInteger(id) &&
    id > 0 &&
    [uri, name, productNumber].every(isText)
  )
}

/** The items of the field, or none when anything in it is wrong. */
export function savedItems(saved: unknown, type: Type): SavedItem[] {
  const field = Object(saved)
  if (field.format !== 1 || field.type !== type) return []
  if (!Array.isArray(field.items) || !field.items.every(isItem)) return []
  const items: SavedItem[] = field.items
  const seen = new Set<number>()
  return items.filter(({ id }) => !seen.has(id) && seen.add(id))
}

/** The IDs to ask Centra for, in parts. With nothing picked, there are none. */
export function idsToAsk(
  saved: unknown,
  type: Type,
  most = Number.POSITIVE_INFINITY,
): number[][] {
  const ids = savedItems(saved, type)
    .map(({ id }) => id)
    // Centra has no higher ones, and refuses the whole request because of one.
    .filter((id) => id < 2 ** 31)
  const parts: number[][] = []
  while (ids.length > 0) parts.push(ids.splice(0, most))
  return parts
}

/** The items that Centra gave, in the editor's order. */
export function pickedItems<
  T extends Type,
  Item extends { id: Id } | Record<T, Id>,
>(saved: unknown, type: T, items: readonly Item[]): Item[] {
  // The Checkout API calls the ID of a product `product`, and so on.
  const idOf = (item: Item) => Object(item)[type] ?? Object(item).id
  const byId = new Map(items.map((item) => [String(idOf(item)), item]))
  return savedItems(saved, type).flatMap(({ id }) => byId.get(String(id)) ?? [])
}
```

All of them take the field of the story and the type that the store expects there. They change nothing of what they get.

- **`idsToAsk`** gives the IDs to ask Centra for, in lists of `most` IDs. With nothing picked it gives no list, so there is no request to send. **Never ask with an empty list:** Centra answers it with everything it has.
- **`pickedItems`** takes the items of Centra's answer, in any order, and gives the picked ones in the editor's. Each one is there once, and a missing one is skipped.
- **`savedItems`** gives what the story has, for [the copies of `save`](#best-practices).
- **They never break the page.** A field that was never saved, data that isn't the plugin's, a newer `format` and a selection of another type give nothing. One wrong item is enough to leave out the whole selection, because the plugin doesn't read that field either.
- **Check `min` and `max` again** if your design depends on them, because the field saves a selection that breaks them. Count what `pickedItems` gives, which has no missing items.

### With the Storefront API

Copy this next to it as `requests-storefront.ts`. It has the request of each type, and `request` is the client that your store already has:

```ts
import { idsToAsk, pickedItems, type Type } from './picked-items'

type Item<T extends Type> = {
  id: number
  name: T extends 'category' ? string[] | null : string
  uri: string
}
type Answer<Item> = {
  items: { list: Item[] | null; pagination?: { hasNextPage: boolean } } | null
}

/** Your client: it sends a query and returns the `data` of the answer. */
export type Request = <Item>(
  query: string,
  variables: object,
) => Promise<Answer<Item>>

// The most that Centra gives at once in session mode. It is 100 without a session.
const LIMIT = 40

// Add the fields that your store shows.
const QUERIES: Record<Type, string> = {
  product: `query ($ids: [Int!], $limit: Int!) {
    items: displayItems(where: { id: $ids }, limit: $limit) {
      list { id name uri }
    }
  }`,
  category: `query ($ids: [Int!], $limit: Int!) {
    items: categories(id: $ids, limit: $limit, sort: id_ASC) {
      list { id name uri }
    }
  }`,
  collection: `query ($ids: [Int!], $limit: Int!) {
    items: collections(ids: $ids, limit: $limit, sort: id_ASC) {
      list { id name uri }
    }
  }`,
  // It takes no IDs, so every brand is read.
  brand: `query ($page: Int!, $limit: Int!) {
    items: brands(page: $page, limit: $limit, sort: id_ASC) {
      list { id name uri }
      pagination { hasNextPage }
    }
  }`,
}

/** Asks Centra for what is picked. With nothing picked, it sends no request. */
export async function readPicked<T extends Type>(
  saved: unknown,
  type: T,
  request: Request,
): Promise<Item<T>[]> {
  const parts = idsToAsk(saved, type, LIMIT)
  if (parts.length === 0) return []
  const ask = (variables: object) =>
    request<Item<T>>(QUERIES[type], { ...variables, limit: LIMIT })

  const answers: Answer<Item<T>>[] = []
  if (type === 'brand') {
    for (let page = 1, hasMore = true; hasMore; page++) {
      const answer = await ask({ page })
      answers.push(answer)
      hasMore = answer.items?.pagination?.hasNextPage ?? false
    }
  } else {
    answers.push(...(await Promise.all(parts.map((ids) => ask({ ids })))))
  }
  const found = answers.flatMap(({ items }) => items?.list ?? [])
  return pickedItems(saved, type, found)
}
```

- **Centra gives 20 items without `limit`,** and at most [40 in session mode and 100 in no-session mode](https://centra.dev/storefront-api/api-reference/queries/displayItems). It refuses a higher `limit`, so a long selection needs several requests.
- **[`brands`](https://centra.dev/storefront-api/api-reference/queries/brands) takes no IDs,** so all of them are read, page by page. Remember that list for a while if your store has many. [`displayItems`](https://centra.dev/storefront-api/api-reference/types/DisplayItemFilter), [`categories`](https://centra.dev/storefront-api/api-reference/queries/categories) and [`collections`](https://centra.dev/storefront-api/api-reference/queries/collections) take them.
- **In [no-session mode](https://centra.dev/storefront-api/session/authorization#no-session-mode), add the argument `market`** with the shopper's market to each query. Without it, Centra gives the items of every market.
- **Add `languageCode` there too,** with the shopper's language, to the queries of products and categories. Without it, [this mode gives no translations](https://centra.dev/storefront-api/catalog/product-information), so names and URIs aren't in that language. `brands` and `collections` don't have that argument.

In React:

```tsx
import { type Request, readPicked } from './requests-storefront'

type Props = { selection: unknown; request: Request }

/** A Server Component. `selection` is the field, such as `blok.products`. */
export async function PickedProducts({ selection, request }: Props) {
  const products = await readPicked(selection, 'product', request)
  if (products.length === 0) return null
  return (
    <ul>
      {products.map(({ id, name, uri }) => (
        <li key={id}>
          <a href={`/${uri}`}>{name}</a>
        </li>
      ))}
    </ul>
  )
}
```

Without Server Components, call `readPicked` where the page loads its data, and give the component the products.

### With the Checkout API

Copy this one instead, as `requests-checkout.ts`. The paths and the fields are the ones of [Centra's specification](https://old.centra.dev/swagger/?api=CheckoutAPI):

```ts
import { idsToAsk, pickedItems, type Type } from './picked-items'

type Id = number | string
type Item<T extends Type> = Record<T, Id> & {
  name: T extends 'category' ? string[] : string
  uri: string
}

/** Your client: a POST when there is a body, and a GET when there isn't. */
export type Request = <Answer>(path: string, body?: object) => Promise<Answer>

const PATHS = {
  product: 'products',
  category: 'categories',
  brand: 'brands',
  collection: 'collections',
} as const

/** Asks Centra for what is picked. With nothing picked, it sends no request. */
export async function readPicked<T extends Type>(
  saved: unknown,
  type: T,
  request: Request,
): Promise<Item<T>[]> {
  const [ids] = idsToAsk(saved, type)
  if (!ids) return []
  // Only products can be asked for by ID. The other lists come whole.
  const bodies: { [type in Type]?: object } = {
    product: { products: ids, limit: ids.length },
    category: {},
  }
  const path = PATHS[type]
  const answer = await request<Record<string, Item<T>[]>>(path, bodies[type])
  return pickedItems(saved, type, answer[path] ?? [])
}
```

- **An item has its ID under the name of its type,** such as `product`, and as a text. `pickedItems` finds it there.
- **Only products can be asked for by ID,** all of them in one request, because the specification gives `limit` no maximum. The other lists have no pages and come whole.
- **Brands and collections need the shared secret,** so ask for them on a server. There, send the shopper's `market` too, in the body of the products and of the categories.

## Best practices

- **Use `save` only for what the store shows without asking Centra.** A page that asks for the items gets everything there, so it needs only the IDs. The links of a menu are the good case: with `save` set to `uri,name`, the story has all that they need, and no request is sent. The code is below.
- **What `save` adds is a copy, and it gets old.** The plugin writes it again when an editor changes the field or presses "Update" in the picker, and not when Centra changes or when the field opens. If someone changes a URI in Centra, the saved link is broken until then. The field tells when a copy is old, but only to an editor who opens it: **a story that nobody opens keeps its old copies**. A missing item keeps its copy, and so does one that couldn't be loaded. The copy is in one language, the one of the proxy, so a store with translated URIs asks Centra for them.
- **Use two fields for two types.** A selection has one type, so a page with products and categories has a field for each one, with its own `types`.

The links of such a menu, made with the saved `uri`:

```tsx
import { savedItems } from './picked-items'

/** The links of a menu, for a field with `save` set to `uri,name`. */
export function SavedLinks({ selection }: { selection: unknown }) {
  const categories = savedItems(selection, 'category').filter(({ uri }) => uri)
  return categories.map(({ id, uri, name }) => (
    <a
      key={id}
      href={`/${uri}`}
    >
      {name}
    </a>
  ))
}
```

## This plugin or Storyblok's Centra app

| | `centra-picker` | [Storyblok's app](https://www.storyblok.com/docs/apps/centra) |
|---|---|---|
| Storyblok's plan | [Any](https://www.storyblok.com/pricing), also the free one | [Premium](https://www.storyblok.com/apps/storyblok-gmbh@centra) or Elite |
| What can be picked | Products, categories, brands or collections. One type in each selection | Products and categories, or only one of them |
| Limits | The least and the most items | The most items |
| What the story has | Centra's IDs, and what `save` adds | [Some data of each item](https://www.storyblok.com/docs/concepts/e-commerce), as a reference |
| Centra's token | In the proxy, on your server. Editors never get it | In the options of the field, which [everyone who can read the block's schema can read](https://www.storyblok.com/docs/plugins/field-plugins). It is one of the Integration API, with permission to read products and categories, and it [always expires](https://centra.dev/integration-api/#graphql-access-token) |
| What you deploy | The plugin and the proxy, and you update both | Nothing |
| Who helps | Issues on GitHub, with no promised response time | Storyblok, which makes and supports it |

**Choose Storyblok's app** if your space already has one of its plans and products and categories are enough. It works as soon as you write its options, and there is nothing to host or to update.

**Choose this plugin** if you have another plan, need brands or collections, or can't have a token of Centra in Storyblok, and hosting a proxy is fine.

## Update it

Download the files of the new release, and run the same command with the same name. **Answer yes when it asks whether to publish a new version.** The default is no, which uploads the code and leaves your spaces on the old version. Below 1.0.0, a new minor version may need changes in the store, and after that only a new major one. The [changelog](https://github.com/tamasigerald/sb-plugins/releases) says which.

**When the saved `format` changes, copy the new functions into the store before you update the plugin.** The old ones give no items for a selection saved in the new format.

The last line of the modal has the version. To tell a space admin about a new one, the plugin asks GitHub for the latest version, so **the admin's browser contacts GitHub**, at most once each time a story is opened. Other editors' browsers never do. Set `updates` to `off` to stop it.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`. The Sandbox gives the plugin no token, so there it can only show the demo and the errors. Write `product,category,brand,collection` in `types` to see every type.

To read a real store, use the plugin in a space: [publish it](../../CONTRIBUTING.md#try-a-plugin-in-a-space) with `bun run deploy centra-picker` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-selection.ts` | What the installer writes and what the story has, both checked |
| `src/use-selection.ts` | Each change to what the story has, and its undo |
| `src/use-copies.ts` | What the field and the modal say of old copies of `save`, and of their update |
| `src/field.tsx`, `src/item-row.tsx` | The button that opens the picker, and the list under it |
| `src/modal.tsx` | The modal: what the `picker` of `packages/ui` shows, and which type is open |
| `store/` | What stores copy from this README. A test checks that the code is the same in both, so change both |
| `scripts/check-qa.ts` | `bun run check:qa`: whether stores and the plugin show the same items in the same order, with the ones of a real QA store |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

The types, reading the items, the copies of `save` with their comparison and update, the requests to the proxy, the options that every plugin has and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra). So is the invented proxy of the demo, in `demo/src/`.

Most tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.

## Need help with Centra or Storyblok?

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. [Get in touch](https://tamasigerald.com/contact).
