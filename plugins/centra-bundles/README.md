# centra-bundles

A Storyblok field plugin where editors order the products inside a [Centra](https://centra.com) bundle. The field says how many bundles have an order, and opens the modal where they are ordered.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

![The field, which says "3 custom orders"](docs/field.png)

![A bundle in the modal, next to the list of bundles, while one of its products is dragged to the second place](docs/bundle.png)

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token.

## Install it

1. Deploy the proxy to Vercel with [its button](../../starters/proxy-vercel/README.md#deploy-it), and give it the ID of your Storyblok space. To run it somewhere else, see [its README](../../packages/sb-centra-proxy/README.md). To try the plugin first, skip this step.
2. Download `index.js` and `field-plugin.config.json` from the latest `centra-bundles` [release](https://github.com/tamasigerald/sb-plugins/releases?q=centra-bundles) into an empty folder.
3. Choose your own name for the plugin, such as `acme-bundles`. [A name is unique across every Storyblok account](https://www.storyblok.com/docs/plugins/field-plugins), so `centra-bundles` works for one account only.
4. In that folder, deploy it:

   ```shell
   npx @storyblok/field-plugin-cli@latest deploy --name acme-bundles --output index.js
   ```

   The command asks for a [personal access token](https://app.storyblok.com/#/me/account?tab=token). When you create it, choose **Full user permission**, because [none of Storyblok's scopes](https://www.storyblok.com/docs/concepts/access-tokens#personal-access-token) is for field plugins. It opens every space that you own, so give it an expiration date.

   When it asks where to deploy the plugin, choose **My Plugins**. The next step is only for that place: with **Partner Portal** or **Organization**, follow [Storyblok's steps for them](https://www.storyblok.com/docs/plugins/field-plugins), which end in an install link for each space.

5. In Storyblok, open **My account → My plugins** and select the plugin. In **Settings & Details → Assigned Spaces**, choose your spaces. Then press **Save**, which stores them, and **Publish**, which [applies the change to those spaces](https://www.storyblok.com/docs/plugins/field-plugins).
6. In a block's schema, add a field, choose **Plugin** as its type and then your plugin in **Custom Type**. Write the proxy's URL in the option `proxyUrl`, or `demo` to try the plugin without a proxy.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows invented products, and needs no proxy | The field explains how to set it |
| `environment` | `production`, the store in the proxy's `CENTRA_ENDPOINT`, or `qa`, the one in its `QA_CENTRA_ENDPOINT` | `production` |
| `show` | Data to add to each product: `brand`, `collection`, `category` or up to 20 names of custom attributes, separated by commas | Picture, name, variant and product number |
| `pricelist` | ID of the price list whose prices are shown | No prices |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

Options are part of the block's schema, and everyone who can read the schema can read them. Don't put a secret there.

## The list of bundles

- **Every product of the store is read,** 100 at a time, because Centra can't list only the bundles. A store with many products waits longer when the modal opens. The proxy remembers each answer for a minute.
- **A bundle with an order that Centra doesn't return is marked as missing.** It is asked for by its ID first. Its order stays until an editor removes it, and that can be undone for 6 seconds, also after the modal closes.
- **A bundle that Centra changed after it was ordered says so under "Custom order":** "3 new, 1 missing". It is the sum of the headers of its sections. It goes away when an editor moves a product of that bundle, which leaves nothing new, and removes the missing ones. It isn't an error: the store puts the new ones at the end of their section, which can be right too. The field doesn't say it.
- **The categories** are the ones that the bundles have in Centra.

## The order of a bundle

- **Each section is ordered on its own,** by dragging, with the keyboard or by writing the number of a product. Centra gives the sections no name, so the plugin numbers them, in Centra's order. Each change saves the order of every section of the bundle.
- **A product that Centra adds** is at the end of its section, marked as new until an editor moves a product of that bundle, in any section. In a section that Centra adds, every product is new.
- **A product that Centra doesn't return** keeps its place, marked as missing. Only an editor removes it. That can be undone for 6 seconds, and so can going back to Centra's order.
- **The order of a section that Centra no longer has** isn't shown and stays in the story, so it is there if the section comes back. Going back to Centra's order removes it.
- **A section that Centra replaces with a new one loses its order,** even with the same products, because the order is saved by the section's ID. An editor has to order the new one.
- **What `show` adds** is after the product number. Of a custom attribute, the plugin shows its name and its texts, and not the address of an image or a file. Nothing is cut, so an attribute with a long text makes every product higher. The Checkout API has no custom attributes, and the plugin leaves them out there.
- **A bundle is read when it is opened,** or before, when it has an order and its row is shown, because the list counts what changed in it. Then it opens at once. At most 5 are read at a time. The button for fresh data reads again the open bundle and the ones that the list counts. When some can't be read, the line over the list says why, and its "Try again" asks only for those. When Centra no longer has one of them, it reads the list again too, and that bundle is then marked as missing.

## Read it in a store

```json
{ "format": 1, "bundles": [{ "id": 501, "sections": [{ "id": 12, "products": [102, 101] }] }] }
```

These are Centra's IDs: of each bundle, of its sections, and of their products in the editor's order. The products themselves come from Centra, and this function puts them in that order. Copy it into the store as `order-sections.ts`. It has no dependencies:

```ts
type Id = number | string
type Section =
  | { id: Id; items: readonly { id: Id }[] } // Storefront API
  | { section: Id; products?: readonly Id[] } // Checkout API

type SectionOrder = { id: number; products: number[] }
type BundleOrder = { id: number; sections: SectionOrder[] }

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const isListOf = (value: unknown, isRight: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every((item) => isRight(item))

const isSection = (value: unknown) =>
  isId(Object(value).id) && isListOf(Object(value).products, isId)

const isBundle = (value: unknown) =>
  isId(Object(value).id) && isListOf(Object(value).sections, isSection)

/** The bundles of the field, or none when anything in it is wrong. */
function read(saved: unknown): BundleOrder[] {
  const { format, bundles } = Object(saved)
  return format === 1 && isListOf(bundles, isBundle) ? bundles : []
}

const findById = <T extends { id: number }>(list: T[] | undefined, id: Id) =>
  list?.find((one) => String(one.id) === String(id))

/** The items whose ID isn't saved go to the end, as Centra has them. */
function sort<T>(
  items: readonly T[],
  saved: number[] | undefined,
  idOf: (item: T) => Id,
) {
  const ids = (saved ?? []).map(String)
  const placeOf = (item: T) => {
    const place = ids.indexOf(String(idOf(item)))
    return place === -1 ? ids.length : place
  }
  return [...items].sort((a, b) => placeOf(a) - placeOf(b))
}

/** The sections of a bundle, with their products in the editor's order. */
export function orderSections<S extends Section>(
  saved: unknown,
  bundleId: Id,
  sections: readonly S[],
): S[] {
  const order = findById(read(saved), bundleId)
  const savedOf = (id: Id) => findById(order?.sections, id)?.products
  return sections.map((section) =>
    'items' in section
      ? {
          ...section,
          items: sort(section.items, savedOf(section.id), ({ id }) => id),
        }
      : {
          ...section,
          products: sort(
            section.products ?? [],
            savedOf(section.section),
            (id) => id,
          ),
        },
  )
}
```

It takes the field of the story, the bundle's ID and the bundle's sections, and returns the same sections with their products in order. It changes nothing of what it gets.

- **New products** are at the end of their section, and **missing ones** are skipped.
- **Centra's order stays** in a bundle or a section without a saved one, and for the sections themselves.
- **It never breaks the page.** With a field that was never saved, data that isn't the plugin's or a newer `format`, it returns Centra's order. One wrong entry is enough to leave every bundle of the field in Centra's order, because the plugin doesn't read that field either.

### With the Storefront API

The bundle's ID is the one of the [`DisplayItem`](https://centra.dev/storefront-api/api-reference/types/DisplayItem). Its `bundle` has [an `id` too](https://centra.dev/storefront-api/api-reference/types/Bundle), which is another number.

```graphql
query Bundle($id: Int!) {
  displayItem(id: $id) {
    id
    bundle {
      sections {
        id
        items {
          id
          name
        }
      }
    }
  }
}
```

In React, with `orders` as the field of the story, such as `blok.bundle_orders`, and `item` as that `displayItem`:

```tsx
import { orderSections } from './order-sections'

type Props = {
  orders: unknown
  item: {
    id: number
    bundle: {
      sections: { id: number; items: { id: number; name: string }[] }[]
    } | null
  }
}

export function BundleSections({ orders, item }: Props) {
  const sections = orderSections(orders, item.id, item.bundle?.sections ?? [])
  return sections.map((section) => (
    <ul key={section.id}>
      {section.items.map((product) => (
        <li key={product.id}>{product.name}</li>
      ))}
    </ul>
  ))
}
```

### With the Checkout API

In the answer of [`POST /bundles/{product}`](https://old.centra.dev/swagger/?api=CheckoutAPI), a section has only the IDs of its products. Send `"includeSectionProducts": true` to get the products too, in `sectionProducts`. This puts them in their sections, in order:

```ts
import { orderSections } from './order-sections'

type Id = number | string
type Answer<P> = {
  bundle: {
    product: Id
    bundleInfo: {
      sections: { section: Id; quantity: number; products?: Id[] }[]
    }
  }
  sectionProducts: P[]
}

export function sectionsOf<P extends { product: Id }>(
  orders: unknown,
  { bundle, sectionProducts }: Answer<P>,
) {
  const byId = new Map(sectionProducts.map((one) => [String(one.product), one]))
  return orderSections(orders, bundle.product, bundle.bundleInfo.sections).map(
    (section) => ({
      ...section,
      products: (section.products ?? []).flatMap(
        (id) => byId.get(String(id)) ?? [],
      ),
    }),
  )
}
```

A product that Centra doesn't describe in `sectionProducts` is skipped.

### With several fields

The function reads one field, so the store chooses which one. If each story has the orders of its own page, give it the field of the story that is shown. To use several at the same time, apply them one after the other. This does it with two fields, such as `settings.bundle_orders` and `campaign.bundle_orders`, and the `displayItem` of the Storefront API:

```ts
import { orderSections } from './order-sections'

type Section = { id: number; items: { id: number }[] }
type Item<S> = { id: number; bundle: { sections: S[] } | null }

export function orderWithFields<S extends Section>(
  general: unknown,
  campaign: unknown,
  item: Item<S>,
) {
  const centras = item.bundle?.sections ?? []
  const ordered = orderSections(general, item.id, centras)
  return orderSections(campaign, item.id, ordered)
}
```

A field that doesn't have the bundle changes nothing. **When two fields order the same bundle, the last one decides,** and the products that it doesn't have follow in the order of the one before. The plugin sees only its own field, so it doesn't warn the editor.

## Best practices

- **Use one field for every bundle,** in a story for the store's settings. Editors then see in one place which bundles have an order, and no bundle can have two.
- **Use several fields when the orders have to be apart:** each market or campaign has its own, or different teams publish theirs at different times. With one field, all the orders are published together.
- **Two editors in the same story:** the second one to save gets Storyblok's [Content Conflict warning](https://www.storyblok.com/docs/manuals/content-authoring). **Copy Over** opens the version of the first editor in a new window, to add the changes there. **Overwrite** replaces the orders of every bundle in the field with the second editor's, and the rest of the first one's changes. Storyblok's Content Locking app avoids this, because it locks a story while someone edits it.

## Update it

Download the files of the new release, and run the same command with the same name. **Answer yes when it asks whether to publish a new version.** The default is no, which uploads the code and leaves your spaces on the old version. Below 1.0.0, a new minor version may need changes in the store, and after that only a new major one. The [changelog](https://github.com/tamasigerald/sb-plugins/releases) says which.

**When the saved `format` changes, copy the new function into the store before you update the plugin.** The old one shows Centra's order for a story saved in the new format. The plugin converts older data when the field opens, and saves it only when an editor changes something. Data that it can't read is never touched.

The last line of the modal has the version. To tell a space admin about a new one, the plugin asks GitHub for the latest version, so **the admin's browser contacts GitHub**, at most once each time a story is opened. Other editors' browsers never do. Set `updates` to `off` to stop it.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`. The Sandbox gives the plugin no token, so there it can only show the demo and the errors. To read a real store, use the plugin in a space: [publish it](../../CONTRIBUTING.md#try-a-plugin-in-a-space) with `bun run deploy centra-bundles` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-orders.ts` | What the installer writes and what the story has, both checked |
| `src/proxy.ts`, `src/use-proxy-check.ts` | Whether the proxy can be used. The requests, the options and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra), for every plugin |
| `src/demo/` | The invented proxy. Its products are the ones of the demo of `packages/ui` |
| `src/bundles.ts`, `src/use-bundle-list.ts` | Reading the bundles, and the search and the filters |
| `src/use-bundle.ts`, `src/bundle-items.ts` | Reading the open bundle and the ones that the list counts, and their products in the editor's order |
| `src/use-orders.ts` | Each change to what the story has, and its undo |
| `src/list-pane.tsx`, `src/bundle-pane.tsx` | The two panes of the modal. `src/products.tsx` has a product as a row and as a picture |
| `store/` | What stores copy from this README. A test checks that the code is the same in both, so change both |
| `scripts/check-qa.ts` | `bun run check:qa`: whether stores and the plugin give the same order, with the bundles of a real QA store |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

The tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.

## Need help with Centra or Storyblok?

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. [Get in touch](https://tamasigerald.com/contact).
