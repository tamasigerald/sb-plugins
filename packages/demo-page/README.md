# demo-page

A page where anyone can try the plugins without a Storyblok or a Centra account. The plugins work in the page itself, with the invented products of their demo mode. "The demo page" in [`DESIGN.md`](../../DESIGN.md#the-demo-page) says how it looks and behaves.

```shell
bun run build:all   # builds the plugins, and then the page
bun run preview     # serves what was built
bun run dev         # serves the page while you work on it, with the plugins that are built
```

## Add a plugin

Add an entry to `PLUGINS` in `src/plugins.ts`, and the plugin to the `dependencies` of `package.json`, which makes the workspace build it before the page. The entry has its options, which come from an import of the plugin's `field-plugin.config.json` at the top of the file, what its field has at the start and how high that is, so that nothing moves when the plugin arrives. Where the first button of the field isn't the one that opens the modal, `opener` says which one is.

A plugin that also has an example of a store can be a part of "In the store". Add its name to `IN_STORE` in `src/plugins.ts`, and its part to `src/store/store-page.tsx` and to `src/store/loading.tsx`.

A plugin with a part in the store can have a task. Add it to `TASKS` in `src/tasks.ts`: its texts, what to press in its modal, and what the story has when it is done. What to press is found by its label, so when a label of a plugin changes, `tasks.browser.test.ts` fails.

## How it works

The page does for the plugins what Storyblok's editor does.

| Where | What it does |
|---|---|
| `src/build.ts` | Writes the text and the empty places of the plugins in the HTML, and puts the compiled file of each one at `/plugins/<name>.js` |
| `src/story.ts` | Has the value of each plugin and which modal is open, and says when one of them changes |
| `src/sides.ts`, `src/slide.ts` | The tabs "In the story" and "In the store", and how one goes to the other. Where the store isn't seen from the start, it loads after the page |
| `src/tasks.ts`, `src/card.ts` | The three tasks, and the card that shows them. The card follows the values of the story, and never writes one |
| `src/point.ts` | Marks what to press inside the frame of a plugin |
| `src/shown.ts` | What the store shows: the story, or with "Before" the value from before the change |
| `src/sheet.ts` | The sheet that has the modals in one column |
| `src/store/` | The page of the invented store, in React. `now.ts` reads the values with the examples of each plugin's `store/` folder, and `catalogue.ts` answers what they ask a store for |
| `src/main.ts` | Shows the value of each plugin as its data, copies that data with "Copy", opens and closes the modals, and answers "Change image". It only listens to the plugins that it loaded, and only to the messages of Storyblok's SDK |
| `src/data.ts` | Writes the value of a plugin as the READMEs do, and splits it into lines and parts, which the build and the page use to colour it and to keep the indent of a long line |
| `plugin.html`, `src/frame.ts` | The page of one plugin. The SDK only talks to `app.storyblok.com`, so it takes the place of `window.parent` and passes the messages on |

- **The field and the modal are two frames with one value.** In a story, Storyblok loads the plugin again for its modal. Here both are there at the same time, so they get no storage: what [ADR 8](../../docs/adr/0008-the-modal-is-a-page-of-its-own.md) leaves in it for the next page would go to the wrong one.
- **"Data in the story" is that same value.** The build writes the `start` of each plugin in the HTML, and the page writes the value again at each change, always as text. The `start` of `centra-hotspots` is the look of its demo mode, with the image in `public/looks/day.svg`, and a test compares both. Its address is the one of the site, and the page changes it for its own where it is open somewhere else, such as in development.
- **The store has no other data.** It reads the value that "Data in the story" shows, with the code that a store would copy, and takes the products from the demo mode. It is the only part of the page that needs React. The build writes its loading state in the HTML, so its tab works before its script is there, and when it never comes.
- **A modal moves between the sheet and its place next to the fields** when the columns change. A frame that moves loads again, so the page gives it its value and its focus back.
- **The store hides the fields without `display: none`,** because a plugin whose frame has no width says a wrong height.
- **A plugin only takes the focus when a visitor is in it,** because the first modal is open from the start where it fits next to the fields.
- **The console only has a card,** which `src/console-card.ts` writes: who made the page, and where its code is. Every plugin throws an error at its end, for an older API of Storyblok, and `src/frame.ts` hides that one. Any other error is still there.

## The picture of a shared link

`public/share.png` is a screenshot of the page in light, in a window of 1280 × 672 px, at 1200 × 630 px. Take it again when the top of the page or the look of the plugins changes.

## Tests

Running them builds the plugins and the page first. They open the built page in the Google Chrome that is installed, except two files, which need no browser: `licences.test.ts` reads the compiled plugins and the page's list of licences, and builds each one again to know what it includes, and `look.test.ts` compares the `start` of `centra-hotspots` and its image with the demo mode.

## Licences

The page publishes the licences of what its own scripts include at `/licences.md`, which Vite writes. The compiled file of each plugin has its own.

## Deployment

Vercel deploys it from `main` to https://sb-plugins.tamasigerald.com, with this folder as the project's Root Directory. `vercel.json` has the rest. It needs no environment variables.

[Vercel Web Analytics](https://vercel.com/docs/analytics) counts the visits to the page, and where they come from. `src/build.ts` adds its script when Vercel builds the page, so it isn't there in development. It sets no cookies and keeps nothing in the browser. It counts neither what a visitor does in a plugin nor the plugins in a Storyblok space. The page links to [what happens with this data](https://tamasigerald.com/privacy).
