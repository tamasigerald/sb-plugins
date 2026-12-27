# centra-hotspots

A Storyblok field plugin where editors link an image to the products of a [Centra](https://centra.com) store that appear in it: "shop the look". A store can show the products as a list, or as points on the image.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

**In development.** Nothing can be installed yet.

It reads the store's catalogue through [`sb-centra-proxy`](../../packages/sb-centra-proxy/README.md), so the plugin never has Centra's token.

## Options

They are written in the field's settings, in the block's schema. The field says when one is wrong, and what it accepts.

| Option | Value | Without it |
|---|---|---|
| `proxyUrl` | URL of the proxy, with `https://` and without `/v1` or `/qa` at the end. `http://localhost` is accepted too, but [Chrome blocks it inside Storyblok](../../packages/sb-centra-proxy/README.md#development). `demo` shows an invented look, and needs no proxy | The field explains how to set it |
| `environment` | `production` or `qa` | `production` |
| `view` | `list` or `points`, for a store that only shows one of them | The editor chooses. A new look starts as a list |
| `show` | Data to add to each product: `brand`, `collection`, `category` or up to 20 names of custom attributes, separated by commas | Picture, name, variant and product number |
| `save` | Data to save next to each ID: one or more of `uri`, `name` and `productNumber`, separated by commas | Only the ID |
| `max` | The most products, from 1 to 10000 | No limit |
| `pricelist` | ID of the price list whose prices are shown | No prices |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

Options are part of the block's schema, and everyone who can read the schema can read them. Don't put a secret there.

## What it saves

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

- **`products`** has each product once, in the order of the list, with Centra's IDs. The rest is there only with the option `save`, and is a copy: it is written again when an editor changes the field, and not when the field opens.
- **`points`** are in percentages of the width and the height of the image. Each one has at least one product, in its own order, and the same product can be in several.
- **Every product of a point is also in `products`,** so a store asks Centra for that list once. One that is in no point is unplaced: only the list shows it.
- **Opening the field changes nothing** in the story, whatever the options or Centra say. If someone else wrote a point with a product that isn't in `products`, the field adds it there, and saves it with the next change.
- **Data that it can't read is never touched.** The field says so.

## The field

- **The image** comes from Storyblok's assets. Another kind of file is refused. The field loads a smaller copy from Storyblok's image service, and saves the address of the file.
- **Changing the image** keeps the products. When there are points, the field shows them on the new image and asks whether to keep them. Nothing is saved until the editor answers, and removing them can be undone for 6 seconds, also after the modal opens or closes.
- **The counts** are there at once: the products, how many are unplaced when the store shows the points, and then how many Centra no longer returns. An error doesn't hide any of them. A missing one stays until an editor removes it.
- **An image that can't be loaded** leaves its place, its points and the counts as they are.
- **An error of the proxy or a wrong option** keeps the modal from opening, and the image can still be changed.

## The editor

The modal "Edit look" has the products on the left and the image on the right. On a phone they are two tabs.

- **A press on the image** makes a point there and asks what it shows. The point is saved with its first product. Products are added from the look, or from Centra with the same picker as `centra-picker`, which puts them in the look too.
- **A product can be dragged** from the list to the image or to a point, and from the card of a point to another place. A point is dragged to move it.
- **The keyboard does all of it.** On the image, the arrows move a cross and Enter makes a point. On a point, the arrows move it by 1%, or by 5% with Shift, Enter opens it and Delete removes it.
- **Two orders:** the list has the order of the list view, and each point has its own.
- **Taking a product out of a point** leaves it in the look. Removing it from the look also takes it out of its points. A point without products goes away. Each of these can be undone for 6 seconds, in any order, and the order of the products and the points comes back too.
- **Changing the view** changes nothing else: the points stay saved while the store shows a list. With the option `view`, there is no switch.
- **With `max`,** the list says when it is reached and what to do. The products of the look can still go on points.

[`DESIGN.md`](../../DESIGN.md#the-editor-of-a-look) has how it looks and behaves.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`, where `proxyUrl` is `demo`: a field with nothing saved shows an invented look, and saves it when something changes. The Sandbox has no assets, so its selector always gives the same icon.

`http://localhost:8080/demo.html` has the modal in a dialog like Storyblok's, with invented products, and a link for each of its states. A phone in the same network opens it with the address of the computer. It is only for development: a build doesn't have it.

To read a real store, use the plugin in a space: [publish it](../../README.md#try-a-plugin-in-a-space) with `bun run deploy centra-hotspots` at the root, and then write the URL of a proxy with `https://` in the option of the field.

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
| `src/plugin.tsx` | Whether to show the field or the modal, and what both know |

Reading the products, the copies of `save`, the options that every plugin has and what each error says are in [`packages/ui`](../../packages/ui/README.md#reading-centra).

Most tests run the plugin inside the SDK's test container, and ask the real `sb-centra-proxy` with its invented store. The ones that end in `.browser.test.tsx` need Google Chrome.
