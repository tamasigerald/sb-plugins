# centra-hotspots

A Storyblok field plugin where editors link an image to the products of a [Centra](https://centra.com) store that appear in it: "shop the look". A store can show the products as a list, or as points on the image.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

![The field, with an image, two points on it and four products](docs/field.png)

![The editor of the look, with its products next to the image and one of its points open](docs/editor.png)

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token.

## Install it

1. Deploy the proxy to Vercel with [its button](../../starters/proxy-vercel/README.md#deploy-it), and give it the ID of your Storyblok space. To run it somewhere else, see [its README](../../packages/sb-centra-proxy/README.md). To try the plugin first, skip this step.
2. Download `index.js` and `field-plugin.config.json` from the latest `centra-hotspots` [release](https://github.com/tamasigerald/sb-plugins/releases?q=centra-hotspots) into an empty folder.
3. Choose your own name for the plugin, such as `acme-hotspots`. [A name is unique across every Storyblok account](https://www.storyblok.com/docs/plugins/field-plugins), so `centra-hotspots` works for one account only.
4. In that folder, deploy it:

   ```shell
   npx @storyblok/field-plugin-cli@latest deploy --name acme-hotspots --output index.js
   ```

   The command asks for a [personal access token](https://app.storyblok.com/#/me/account?tab=token). When you create it, choose **Full user permission**, because [none of Storyblok's scopes](https://www.storyblok.com/docs/concepts/access-tokens#personal-access-token) is for field plugins. It opens every space that you own, so give it an expiration date.

   When it asks where to deploy the plugin, choose **My Plugins**. The next step is only for that place: with **Partner Portal** or **Organization**, follow [Storyblok's steps for them](https://www.storyblok.com/docs/plugins/field-plugins), which end in an install link for each space.

5. In Storyblok, open **My account → My plugins** and select the plugin. In **Settings & Details → Assigned Spaces**, choose your spaces. Then press **Save**, which stores them, and **Publish**, which [applies the change to those spaces](https://www.storyblok.com/docs/plugins/field-plugins).
6. In a block's schema, add a field, choose **Plugin** as its type and then your plugin in **Custom Type**. Write the proxy's URL in the option `proxyUrl`, or `demo` to try the plugin without a proxy.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows an invented look, and needs no proxy | The field explains how to set it |
| `environment` | `production`, the store in the proxy's `CENTRA_ENDPOINT`, or `qa`, the one in its `QA_CENTRA_ENDPOINT` | `production` |
| `view` | `list` or `points`, for a store that only shows one of them. A look that is already saved [keeps its view](#in-react) until an editor changes something in it | The editor chooses. A new look starts as a list |
| `show` | Data to add to each product: `brand`, `collection`, `category` or up to 20 names of custom attributes, separated by commas | Picture, name, variant and product number |
| `save` | Data to save next to each ID: one or more of `uri`, `name` and `productNumber`, separated by commas | Only the ID |
| `max` | The most products, from 1 to 10000 | No limit |
| `pricelist` | ID of the price list whose prices are shown | No prices |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

Options are part of the block's schema, and everyone who can read the schema can read them. Don't put a secret there.

## The field

- **Opening the field changes nothing** in the story, whatever the options or Centra say. If someone else wrote a point with a product that isn't in the look's list, the field adds it there, and saves it with the next change.
- **Data that it can't read is never touched.** The field says so.
- **The image** comes from Storyblok's assets. Another kind of file is refused. The field loads a smaller copy from Storyblok's image service, and saves the address of the file.
- **Storyblok counts the image as used.** Once the story is saved, the "References" tab of the asset lists it, as with an ordinary asset field.
- **When the file of the image is replaced in Storyblok,** nothing has to be saved again: the asset keeps its ID and its address. The field and the editor show the new file when the story is opened again, and the points keep their place in percentages. [A store can show the old one for longer](#when-the-file-of-an-image-is-replaced).
- **Changing the image** keeps the products. When there are points, the field shows them on the new image and asks whether to keep them. Nothing is saved until the editor answers, and removing them can be undone for 6 seconds, also after the modal opens or closes.
- **The counts** are there at once: the products, how many are unplaced when the store shows the points, and then how many Centra no longer returns. An error doesn't hide any of them. A missing one stays until an editor removes it.
- **Data of `save` that is old** is told in the field: "2 products have new data in Centra." A product counts when Centra gives it and its copy in the story is different or isn't there. "Update", next to the counts, asks Centra again and writes the copies, in one change, and nothing else of the look changes. Then the story has to be published. A missing product keeps the copy that it has.
- **An image that can't be loaded** leaves its place, its points and the counts as they are.
- **An error of the proxy or a wrong option** keeps the modal from opening, and the image can still be changed.

## The editor

The modal "Edit look" has the products on the left and the image on the right. On a phone they are two tabs.

- **A press on the image** makes a point there and asks what it shows. The point is saved with its first product. Products are added from the look, or from Centra with the same picker as `centra-picker`, which puts them in the look too.
- **A product can be dragged** from the list to the image or to a point, and from the card of a point to another place. A point is dragged to move it.
- **The keyboard does all of it.** On the image, the arrows move a cross and Enter makes a point. On a point, the arrows move it by 1%, or by 5% with Shift, Enter opens it and Delete removes it.
- **Two orders:** the list has the order of the list view, and each point has its own. In the list, a new position can also be typed in the number of a product.
- **Taking a product out of a point** leaves it in the look. Removing it from the look also takes it out of its points. A point without products goes away. Each of these can be undone for 6 seconds, in any order, and the order of the products and the points comes back too.
- **Changing the view** changes nothing else: the points stay saved while the store shows a list. With the option `view`, there is no switch.
- **With `max`,** the list says when it is reached and what to do. The products of the look can still go on points.

[`DESIGN.md`](../../DESIGN.md#the-editor-of-a-look) has how it looks and behaves.

## Read it in a store

```json
{
  "format": 1,
  "view": "points",
  "image": { "id": 9, "filename": "https://a.storyblok.com/f/1001/1200x800/abc/table.jpg" },
  "products": [{ "id": 101 }, { "id": 102 }, { "id": 103 }],
  "points": [
    { "x": 24.5, "y": 61, "products": [102, 101] },
    { "x": 70, "y": 40, "products": [101] }
  ]
}
```

- **`products`** has each product once, in the order of the list, with Centra's IDs. The rest is there only with the option `save`, and is a copy: it is written again when an editor changes the field or presses "Update" in it, and not when the field opens. The field tells when a copy is old.
- **`points`** are in percentages of the width and the height of the image. Each one has at least one product, in its own order, and the same product can be in several.
- **Every product of a point is also in `products`,** so a store asks Centra for that list once. One that is in no point is unplaced: only the list shows it.

### When the file of an image is replaced

The address in `image.filename` stays the same, and serves the new file at once. There are two limits:

- **A browser that has already shown the image can keep the old one for up to a year,** because Storyblok sends it with `max-age=31536000`. When everybody has to see the change, upload the new image as another file, and choose it with "Change image".
- **The address keeps the size of the first file.** When the new one has other proportions, a place that is made from the address, as in [`LookImage`](#in-react), is wrong until the image arrives.

### Ask for the products

The products themselves come from Centra, and these functions say which ones to ask for and put them in the look. Copy them into the store as `look.ts`. They have no dependencies:

```ts
type Id = number | string

export type Look<Product> = {
  view: 'list' | 'points'
  image: { id: number; filename: string }
  products: Product[]
  /** `x` and `y` are percentages of the width and the height of the image. */
  points: { x: number; y: number; products: Product[] }[]
}

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const isListOf = (value: unknown, isRight: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every((item) => isRight(item))

const isImage = (value: unknown) => {
  const { id, filename } = Object(value)
  return (id === 0 || isId(id)) && typeof filename === 'string' && !!filename
}

const isCopy = (value: unknown) =>
  value === undefined || typeof value === 'string'

const isProduct = (value: unknown) => {
  const { id, uri, name, productNumber } = Object(value)
  return isId(id) && [uri, name, productNumber].every(isCopy)
}

const isPercentage = (value: unknown) =>
  typeof value === 'number' && value >= 0 && value <= 100

const isPoint = (value: unknown) => {
  const { x, y, products } = Object(value)
  return isPercentage(x) && isPercentage(y) && isListOf(products, isId)
}

/** The look with the IDs of its products, or null when anything in it is wrong. */
function readIds(saved: unknown): Look<number> | null {
  const { format, view, image, products, points } = Object(saved)
  if (format !== 1 || (view !== 'list' && view !== 'points')) return null
  if (!isImage(image) || !isListOf(products, isProduct)) return null
  if (!isListOf(points, isPoint)) return null
  const listed: number[] = products.map(({ id }: { id: number }) => id)
  const placed = (points as Look<number>['points']).flatMap(
    (point) => point.products,
  )
  // Each one once, also when only a point has it.
  const all = [...new Set([...listed, ...placed])]
  return { view, image, products: all, points }
}

/** The IDs to ask Centra for, each one once, in parts. Without products, there are none. */
export function idsToAsk(
  saved: unknown,
  most = Number.POSITIVE_INFINITY,
): number[][] {
  const all = readIds(saved)?.products ?? []
  // Centra has no higher ones, and refuses the whole request because of one.
  const ids = all.filter((id) => id < 2 ** 31)
  const parts: number[][] = []
  while (ids.length > 0) parts.push(ids.splice(0, most))
  return parts
}

/** The look with the products that Centra gave, or null when there is none. */
export function readLook<Product extends { id: Id } | { product: Id }>(
  saved: unknown,
  products: readonly Product[],
): Look<Product> | null {
  const look = readIds(saved)
  if (!look) return null
  // The Checkout API calls the ID of a product `product`.
  const idOf = (one: Product) => Object(one).product ?? Object(one).id
  const byId = new Map(products.map((one) => [String(idOf(one)), one]))
  const find = (ids: number[]) =>
    [...new Set(ids)].flatMap((id) => byId.get(String(id)) ?? [])
  return {
    ...look,
    products: find(look.products),
    points: look.points
      .map(({ x, y, products }) => ({ x, y, products: find(products) }))
      .filter((point) => point.products.length > 0),
  }
}
```

Both take the field of the story, and change nothing of what they get.

- **`idsToAsk`** gives the IDs to ask Centra for, each one once, in lists of `most` IDs. Without products it gives no list, so there is no request to send. **Never ask with an empty list:** Centra answers it with everything it has.
- **`readLook`** takes the products of Centra's answer, in any order, and gives the look with them in the editor's orders. A missing product is skipped in the list and in every point, and a point that has none left isn't given.
- **They never break the page.** With a field that was never saved, data that isn't the plugin's or a newer `format`, there is no look: `readLook` gives `null`. One wrong entry is enough, because the plugin doesn't read that field either.

### With the Storefront API

Copy this next to it as `look-storefront.ts`. `request` is the client that your store already has:

```ts
import { idsToAsk } from './look'

type Product = { id: number; name: string; uri: string }
type Answer = { displayItems: { list: Product[] | null } | null }

/** Your client: it sends a query and returns the `data` of the answer. */
export type Request = (query: string, variables: object) => Promise<Answer>

// The most that Centra gives at once in session mode. It is 100 without a session.
const LIMIT = 40

// Add the fields that your store shows.
const QUERY = `query ($ids: [Int!], $limit: Int!) {
  displayItems(where: { id: $ids }, limit: $limit) {
    list { id name uri }
  }
}`

/** Asks for each product of a look once. Without products, it sends no request. */
export async function readProducts(
  saved: unknown,
  request: Request,
): Promise<Product[]> {
  const answers = await Promise.all(
    idsToAsk(saved, LIMIT).map((ids) => request(QUERY, { ids, limit: LIMIT })),
  )
  return answers.flatMap(({ displayItems }) => displayItems?.list ?? [])
}
```

- **Centra gives 20 products without `limit`,** and at most [40 in session mode and 100 in no-session mode](https://centra.dev/storefront-api/api-reference/queries/displayItems). It refuses a higher `limit`, so a look with more products needs several requests.
- **In [no-session mode](https://centra.dev/storefront-api/session/authorization#no-session-mode), add the arguments `market` and `languageCode`** with the ones of the shopper. Without them, Centra gives the products of every market, and [no translations](https://centra.dev/storefront-api/catalog/product-information).

### With the Checkout API

Copy this one instead, as `look-checkout.ts`. The path and the fields are the ones of [Centra's specification](https://old.centra.dev/swagger/?api=CheckoutAPI):

```ts
import { idsToAsk } from './look'

type Id = number | string
type Product = { product: Id; name: string; uri: string }

/** Your client: it sends a POST and returns the answer. */
export type Request = (
  path: string,
  body: object,
) => Promise<{ products?: Product[] }>

/** Asks for each product of a look once. Without products, it sends no request. */
export async function readProducts(
  saved: unknown,
  request: Request,
): Promise<(Product & { id: Id })[]> {
  const [ids] = idsToAsk(saved)
  if (!ids) return []
  const body = { products: ids, limit: ids.length }
  const { products = [] } = await request('products', body)
  // With the `id` that the components take.
  return products.map((one) => ({ ...one, id: one.product }))
}
```

A product has its ID in `product`, as a text. `readLook` finds it there too. When you ask on a server, send the shopper's `market` in the body.

### In React

There is an example of each view, and both open their products with the browser's own [popover](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API). It works with a mouse, a finger, the keyboard and a screen reader, and needs no JavaScript in the page. The examples need React 19. They have only the styles that make them work, so the rest of the style is yours.

This is the image with what goes on it, `look-image.tsx`. It keeps its place while it loads, and the points stay on it when a grid makes its box higher:

```tsx
import type { ReactNode } from 'react'
import type { Look } from './look'

/** Storyblok writes it in the address, as "/f/1001/1200x800/". Not for an SVG. */
const SIZE = /\/[fg]\/\d+\/([1-9]\d*)x([1-9]\d*)\//

type Props = {
  image: Look<unknown>['image']
  alt: string
  /** What goes on the image. */
  children: ReactNode
}

/** The image, which keeps its place while it loads, with what goes on it. */
export function LookImage({ image, alt, children }: Props) {
  const [, width, height] = SIZE.exec(image.filename) ?? []
  // A grid can stretch the outer box. The inner one is always as high as the image.
  return (
    <div>
      <div style={{ position: 'relative' }}>
        <img
          src={image.filename}
          width={width}
          height={height}
          alt={alt}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        {children}
      </div>
    </div>
  )
}
```

This is what a button opens, `look-products.tsx`:

```tsx
export type Product = { id: number | string; name: string; uri: string }

type Props = { id: string; label: string; products: Product[] }

const TOUCH = {
  display: 'inline-flex',
  alignItems: 'center',
  minWidth: 44,
  minHeight: 44,
}

/** What a button with this ID as its `popoverTarget` opens. Put it right after the button. */
export function LookProducts({ id, label, products }: Props) {
  return (
    <div
      id={id}
      popover="auto"
      style={{ boxSizing: 'border-box', maxHeight: '100%' }}
    >
      <ul aria-label={label}>
        {products.map(({ id, name, uri }) => (
          <li key={id}>
            <a
              href={`/${uri}`}
              style={TOUCH}
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
      <button
        type="button"
        popoverTarget={id}
        popoverTargetAction="hide"
        style={{ ...TOUCH, cursor: 'pointer' }}
      >
        Close
      </button>
    </div>
  )
}
```

The view "list" is one button on the image, `look-list.tsx`:

```tsx
import { useId } from 'react'
import type { Look } from './look'
import { LookImage } from './look-image'
import { LookProducts, type Product } from './look-products'

type Props = { look: Look<Product>; alt: string }

/** The view "list": a button on the image opens all the products. */
export function LookList({ look, alt }: Props) {
  const id = useId()
  return (
    <LookImage
      image={look.image}
      alt={alt}
    >
      {look.products.length > 0 && (
        <>
          <button
            type="button"
            popoverTarget={id}
            style={{
              position: 'absolute',
              left: 8,
              bottom: 8,
              minHeight: 44,
              cursor: 'pointer',
              touchAction: 'manipulation',
            }}
          >
            Shop the look
          </button>
          <LookProducts
            id={id}
            label="Shop the look"
            products={look.products}
          />
        </>
      )}
    </LookImage>
  )
}
```

The view "points" is a button for each point, `look-points.tsx`:

```tsx
import { useId } from 'react'
import type { Look } from './look'
import { LookImage } from './look-image'
import { LookProducts, type Product } from './look-products'

/** In px. A finger needs 44. */
const SIZE = 44

/** The centre of a point, moved only as far as it needs to be whole at an edge. */
const placeOf = (percentage: number) =>
  `clamp(0px, ${percentage}% - ${SIZE / 2}px, 100% - ${SIZE}px)`

type PointProps = {
  point: Look<Product>['points'][number]
  number: number
}

function Point({ point: { x, y, products }, number }: PointProps) {
  const id = useId()
  const label = `${number}: ${products.map(({ name }) => name).join(', ')}`
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        style={{
          position: 'absolute',
          left: placeOf(x),
          top: placeOf(y),
          boxSizing: 'border-box',
          width: SIZE,
          height: SIZE,
          padding: 0,
          cursor: 'pointer',
          touchAction: 'manipulation',
        }}
      >
        {number}
      </button>
      <LookProducts
        id={id}
        label={label}
        products={products}
      />
    </>
  )
}

type Props = { look: Look<Product>; alt: string }

/** The view "points": each point on the image opens its own products. */
export function LookPoints({ look, alt }: Props) {
  return (
    <LookImage
      image={look.image}
      alt={alt}
    >
      {look.points.map((point, index) => {
        const number = index + 1
        return (
          <Point
            key={number}
            point={point}
            number={number}
          />
        )
      })}
    </LookImage>
  )
}
```

And this asks for the products once and shows the view that the editor chose, `store-look.tsx`. With the Checkout API, import `look-checkout` in it:

```tsx
import { readLook } from './look'
import { LookList } from './look-list'
import { LookPoints } from './look-points'
import { type Request, readProducts } from './look-storefront'

type Props = { saved: unknown; alt: string; request: Request }

/** A Server Component. `saved` is the field, such as `blok.look`. */
export async function StoreLook({ saved, alt, request }: Props) {
  const look = readLook(saved, await readProducts(saved, request))
  if (!look) return null
  const View = look.view === 'points' ? LookPoints : LookList
  return (
    <View
      look={look}
      alt={alt}
    />
  )
}
```

Without Server Components, call `readProducts` and `readLook` where the page loads its data, and give the look to the component of its view.

- **A store with only one view** renders `LookList` or `LookPoints` itself, whatever `look.view` says.
- **`alt` is the store's.** The look doesn't save the alternative text of the image, so give it another field of the block, next to the plugin's.
- **A point can be smaller than its button.** Draw it inside, and leave the button at 44 px, which is what a finger needs. The button of a point at an edge moves just enough to be whole.
- **Don't open anything on hover only.** A phone has none.
- **In [browsers from before 2025](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)** that don't have popovers, the products can be there without pressing the button.

## Best practices

- **Use the list when the image as a whole is what sells,** when its products are small or close to each other, or when some of them can't be seen in it. It is also the quick one: the editor only picks the products.
- **Use the points when each product has a clear place,** such as the furniture of a room. A point shows only its own products, so with this view the store never shows an unplaced one, and shows only the image when nothing is placed.
- **Keep an image to about five points.** Two of them overlap on a phone that is 360 px wide when they are closer than an eighth of the image's width. For things that are close to each other, such as an outfit or all that is on a table, use one point with several products.
- **Show the whole image, with its proportions.** Points are percentages of all of it, so an image that is cropped, such as with `object-fit: cover`, leaves them in the wrong place.
- **Load a smaller image, and keep its place.** The field has the address of the original file. [Storyblok's image service](https://www.storyblok.com/docs/api/image-service) makes an AVIF, JPG, PNG or WebP smaller with `/m/1200x0` at the end. Use the others as they are, as the plugin does: an SVG has no size in pixels, and a GIF can be animated. [The address has the size of the file](https://www.storyblok.com/faq/image-dimensions-assets-js), such as `1200x800`, and `LookImage` puts it in the `img`, so nothing moves when the image arrives. The address of an SVG has no size, so give its proportions to the `img` yourself.
- **A gallery is a list of Storyblok blocks.** One field holds one image, so make a block with this field and add it once for each look.
- **Translating the field copies the whole look.** Each language then has its own image, products and points, and a change in one doesn't reach the others. Centra already gives the names in the shopper's language, so make the field translatable only when a language needs another look. The alternative text is in another field, which can be translated alone.
- **The functions don't use the copies of `save`,** because a store that shows products asks Centra for them. [When a copy is useful, and why it gets old](../centra-picker/README.md#best-practices), is the same as in `centra-picker`. This field also tells when a copy is old, but only to an editor who opens it: a story that nobody opens keeps its old copies.

## Update it

Download the files of the new release, and run the same command with the same name. **Answer yes when it asks whether to publish a new version.** The default is no, which uploads the code and leaves your spaces on the old version. Below 1.0.0, a new minor version may need changes in the store, and after that only a new major one. The [changelog](https://github.com/tamasigerald/sb-plugins/releases) says which.

**When the saved `format` changes, copy the new functions into the store before you update the plugin.** The old ones give no look for one saved in the new format.

The last line of the modal has the version. To tell a space admin about a new one, the plugin asks GitHub for the latest version, so **the admin's browser contacts GitHub**, at most once each time a story is opened. Other editors' browsers never do. Set `updates` to `off` to stop it.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`: a field with nothing saved shows an invented look, and saves it when something changes. The Sandbox has no assets, so its selector always gives the same icon.

`http://localhost:8080/demo.html` has the modal in a dialog like Storyblok's, with invented products, and a link for each of its states. A phone in the same network opens it with the address of the computer. It is only for development: a build doesn't have it.

To read a real store, use the plugin in a space: [publish it](../../CONTRIBUTING.md#try-a-plugin-in-a-space) with `bun run deploy centra-hotspots` at the root, and then write the URL of a proxy with `https://` in the option of the field.

| Where | What is there |
|---|---|
| `src/look.ts` | What the story has, checked, and the rules between the products and the points. Every change to a look goes through it |
| `src/options.ts` | What the installer writes, checked |
| `src/use-look.ts` | Each change to what the story has, and its undo |
| `src/use-image-choice.ts` | Choosing an image, and the question about the points |
| `src/image-file.ts`, `src/use-image-file.ts` | The size that an address says, what is loaded, and what happens when it can't be |
| `src/look-image.tsx` | The image with its points |
| `src/field.tsx`, `src/summary.ts` | The box under the image, and what it says |
| `src/modal.tsx` | The modal "Edit look": the editor, with the picker over it |
| `src/editor.tsx` | The list and the image, next to each other or as tabs, and what a change does with the focus |
| `src/look-list.tsx`, `src/point-card.tsx` | The products of the look, and the ones of the open point |
| `src/image-pane.tsx`, `src/use-card-place.ts` | The image with its switch, and where the card of a point goes |
| `src/image-stage.tsx`, `src/geometry.ts` | The points on the image, and from pixels to percentages and back |
| `src/use-stage-press.ts`, `src/use-stage-drop.ts` | A press on the image and a point that is dragged, and a product that is dragged over it |
| `src/removed.ts` | The look with all that was removed, marked and in its place. An undo takes the marks of its removal away. Each point, and each product in it, has a key that never reaches the story |
| `demo/` | The page `demo.html`, with its states |
| `src/demo/look.ts` | The invented look. Its products are the ones of `packages/ui/demo/src/catalogue.ts` |
| `store/` | What stores copy from this README. A test checks that the code is the same in both, so change both |
| `scripts/check-qa.ts` | `bun run check:qa`: whether stores and the plugin show the same look, with the products of a real QA store |
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

Reading the products, the copies of `save`, the options that every plugin has and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra).

Most tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.

## Need help with Centra or Storyblok?

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. [Get in touch](https://tamasigerald.com/contact).
