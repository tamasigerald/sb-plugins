# ui

The controls that the plugins share: [shadcn](https://ui.shadcn.com) on Tailwind 4, with the look of Storyblok's editor. `DESIGN.md`, at the root, says why each thing looks as it does. The package isn't published: each plugin compiles what it uses.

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
- `src/styles/notices.css` has the licences of the font and of Storyblok's colours. They stay in the compiled file only while it is the first import of `globals.css`.

To add a control, run `bunx shadcn@latest add <name>` in this folder, and then give it the measures of `DESIGN.md`.

## The demo

`demo/` is `centra-bundles` as [#8](https://github.com/tamasigerald/sb-plugins/issues/8) chose it, with invented products. It saves nothing. Its tabs force each state, and show the controls and alerts to compare them with Storyblok's own.

| Where | How |
|---|---|
| In a browser, or on a phone in the same network | `bun run dev`, then open the URL it prints |
| In Storyblok's sandbox | `bun run dev`, then open [the sandbox](https://plugin-sandbox.storyblok.com/field-plugin/) with that URL |
| In a real space, next to native fields | `bun run build`, then `npx @storyblok/field-plugin-cli@latest deploy`. It asks for your personal access token |
