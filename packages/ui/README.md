# ui

The components that the plugins share: [shadcn](https://ui.shadcn.com) on Tailwind 4, with the look of Storyblok's editor. `DESIGN.md`, at the root, says why each thing looks as it does. The package isn't published: each plugin compiles what it uses.

## Use it in a plugin

```css
/* The plugin's CSS */
@import "ui/globals.css";
```

```tsx
import { Button } from 'ui/components/button'
import { mount } from 'ui/lib/mount'

mount(<App />)
```

- Start the plugin with `mount`. Storyblok's page for a plugin has an old stylesheet that wins over Tailwind, and `mount` removes it. Storyblok's sandbox doesn't have it, so look at every plugin in a real space too.
- The font is two files that Vite has to put inside the plugin: set `build.assetsInlineLimit` as `vite.config.ts` does here.
- `src/styles/notices.css` has the licence of Storyblok's colours and the notice of the font. They stay in the compiled file only while it is the first import of `globals.css`.
- Add `licences()`, from `ui/licences`, at the end of the plugins of its `vite.config.ts`. It puts the licence of each package at the start of the compiled file, and stops the build when one has no text or isn't accepted. A package that reaches the plugins only through the CSS, or whose code is copied here, goes in `NOT_LISTED` in `licences.ts`, because Vite doesn't list it.
- Import everything that is seen from `ui`, and never from the library behind it: Biome refuses that. Icons are in `ui/lib/icons` and notices in `ui/lib/toast`, with `FIELD_NOTICE` for the ones of a field. Add there what is missing.

To add a control, run `bunx shadcn@latest add <name>` in this folder, and then give it the measures of `DESIGN.md`.

## The shared components

| Component | What it does |
|---|---|
| `modal-frame` | The bar with the title and "Done", Escape, and the last line, which a modal lower than 240 px doesn't show. Everything inside measures itself with container queries, so a component used outside it needs a parent with `@container` |
| `sortable-list` | Orders with the pointer, a finger, the keyboard or a number. Its children are a function that puts a `SortableHandle`, a `SortablePosition` and the item in each row. A plugin can make its own handle with `useSortableItem`. After a number is typed with Enter, the list scrolls to the item. With `outside`, an item can also be dropped in a place that isn't the list, such as an image: that place says at each move whether it takes the item, and shows it meanwhile |
| `section-header` | The line above a list. Without a title, it is loading. Where it is sticky, what scrolls needs `scroll-pt-12`, so that no item stops under it, nor its outline |
| `field-button` | What opens the modal: what the field has, the QA mark, and an error in the place of the text under it, with "Try again" when that can help. A `notice` takes the same place, in the colour of a warning |
| `product-row`, `product-card` | A product, in a list or alone, and a product that is dragged as a whole in a `sortable-list` with the layout `grid`. That list takes its class from `GRID` in `lib/sortable`. A row is also for what has no picture, with `hasPicture={false}`, and where the list says once why its items are missing, with `hasReason={false}`. What else a plugin says of a product goes under its texts, with `under`. `LoadingProduct` has its shape until the data arrives |
| `check-row` | A row with a box, which all of the row ticks. When it can't be ticked, it keeps the focus and says why |
| `marks` | New, missing with its reason, QA, and the markets that don't sell an item |
| `picture` | The picture of a product, or an icon when there is none or it can't be loaded |
| `search` | Escape clears it first, and then closes the modal |
| `tabs` | The ones that don't fit are reached by scrolling |
| `list-pane` | The left pane of a modal: the search, the filters, the one line for the count, the progress and the error, the rows and "Show more". Where there is little height, all of it scrolls. `useListScroll` keeps its place while something else is shown |
| `picker` | Picks items and puts them in order, inside a `modal-frame`. See [below](#the-picker) |
| `placeholder`, `states` | Loading, empty and error |
| `version-line` | The version, and the notice of a new one |

### The modal

A plugin with a modal calls `useFieldPlugin({ enablePortalModal: true })`, so Storyblok loads it again when the modal opens and closes. [ADR 8](../../docs/adr/0008-the-modal-is-a-page-of-its-own.md) has the reasons.

- Call `useModal` once, at the root of the plugin. It gives `openModal`, `closeModal` and the `ref` of the field, and does the theme, the height and the focus.
- What the next page needs goes through `lib/previous-page`: `leave(name, value)` each time it changes, and `leftByPrevious(name)` in the first render. Check what you read, because other plugins can write there, and never leave a secret.
- What the story has, each change to it and the "Undo" of a removal go through `useSavedContent`, which leaves the undo to the next page. The plugin gives it how to read what is saved, how to put back what was removed, and the text of each notice. An "Undo" that a later change leaves without a place goes away. `beforeOf` and `withId`, in the same file, keep the place of an item in a list. A plugin that removes something in the modal also calls `leavePlace('modal')` then, because "×" closes it without telling the plugin.
- While the SDK is loading, show nothing when `isModalExpected()`, and otherwise an empty field as high as `previousFieldHeight()`.

### The picker

`picker` has the look and the behaviour, and asks for nothing: the plugin reads the store, keeps what is picked and saves it.

- `kind` has the words of what is listed, and whether it has a picture and a price.
- `list` is what can be picked: its state, its search, its filters and its pages. Give it the results of the search before with `isSearching` until the new ones arrive, and never an answer to an old search.
- `picked` is the selection in its order, with `onPick`, `onRemove` and `onReorder`. `max` stops the picking and says why, unless what is picked is of another kind: then picking replaces it. `full` stops it for another reason, such as a limit of something bigger than the selection, and says which items can still be picked.
- `types` adds a tab for each type. Without it there is no choice, as in a plugin that only has products. `pickedKind` is for a selection whose type isn't the one that is listed.
- `pickedNotice` is a line between the header of the selection and its list, with a button when there is something to do. It is as high with any text of two lines, so change what it says instead of taking it away. Its `short` text is also on the button that opens the selection, where one pane fits.

`hooks/use-results` fills `list` from the proxy, and `demo/src/picking.tsx` is the smallest use of the component.

### Reading Centra

These files are for the plugins that read a store through [`sb-centra-proxy`](../sb-centra-proxy/README.md):

| Where | What is there |
|---|---|
| `lib/centra-options` | The options that all of them have, checked, and `createReader` for the ones of a plugin |
| `lib/proxy` | `connect`, which asks the proxy with the editor's token and gives it to no other address, and what to say of each error |
| `lib/pages` | `readPages`, which reads some pages of a list, and `readEveryPage`, which reads all of them, again when the list changes meanwhile |
| `lib/product-details` | What the options `show` and `pricelist` ask of each product, and its line of details |
| `lib/item-types` | The types of items, their words, their path in the proxy and what each one can save |
| `lib/item-options`, `lib/limits` | The options `save`, `min` and `max`: how each one is read, and what to say of a limit that is broken, of the missing items and of old copies |
| `lib/saved-items` | The items that a story has, checked, and what to say when they can’t be read |
| `lib/catalogue`, `hooks/use-catalogue` | Reading the items of a selection, what the connection supports, and the copies of `save`: `withCopies` makes them, `countOldCopies` compares them with the story, and `renew` asks Centra again for an editor who updates them |
| `hooks/use-saved-copies` | How many copies of `save` are old in the story, and their update, which only the editor starts. Each plugin has its own notice, and says it with `useArrivingText` |
| `hooks/use-results`, `lib/results` | What can be picked of a type, with its search, its filters and its pages. `hooks/use-products` asks Centra for the products of a search, and `hooks/use-names` reads every name of the other types. Both only use the latest answer |
| `lib/item-rows` | The name of an item, and how it is shown in a row, also when it is missing |

### The version line

It is the `footer` of the `ModalFrame`, or the last line of the field of a plugin without a modal. Call the hook once, at the root of the plugin, so that the modal, which is another page, has the answer when it opens:

```tsx
import { VersionLine } from 'ui/components/version-line'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { version } from '../package.json'

const newVersion = useNewVersion({
  plugin: 'centra-bundles',
  version,
  updates: data.options.updates,
  storyId: data.storyId,
  requestUserContext: actions.requestUserContext,
})

<VersionLine version={version} newVersion={newVersion} />
```

`plugin` is the name of the folder in `plugins/`. Only a space admin's browser asks GitHub, at most once for each plugin each time a story is opened, and never when the plugin's option `updates` is `off`. It reads the number in `.release-please-manifest.json` on `main`, and nothing else. Where the browser stores nothing, it asks once each time the plugin loads. When it can't be read, as while this repository is private, there is no notice.

## The demo

`demo/` is `centra-bundles` as [#8](https://github.com/tamasigerald/sb-plugins/issues/8) chose it, with invented products. It saves nothing. A plugin's own demo mode takes the same products from `ui/demo/catalogue`, as the proxy would give them. Its categories, brands and collections are there too, and `ui/demo/proxy` answers with all of them. `ui/demo/art` draws the products, alone or together in one scene. Its tabs force each state, and show the controls and alerts to compare them with Storyblok's own.

Its button "Open every shared component", or `#components` at the end of its URL outside Storyblok, opens a page with each shared component in hard cases.

| Where | How |
|---|---|
| In a browser, or on a phone in the same network | `bun run dev`, then open the URL it prints |
| In Storyblok's sandbox | `bun run dev`, then open [the sandbox](https://plugin-sandbox.storyblok.com/field-plugin/) with that URL |
| In a real space, next to native fields | `bun run build`, then `npx @storyblok/field-plugin-cli@latest deploy`. It asks for your personal access token |

## Tests

The files that end in `.browser.test.tsx` need a real browser, and run in the Google Chrome that is installed: dragging, touch, colours, axe, and the locks between two fields. `licences.test.ts` builds a small plugin and needs no browser. The others run in jsdom.
