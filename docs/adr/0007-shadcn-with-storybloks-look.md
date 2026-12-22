# The interface is shadcn with Storyblok's look

The plugins' components are [shadcn](https://ui.shadcn.com) on Tailwind 4, with the colours, type, corners and measures of Storyblok's own React theme, [`@storyblok/mui`](https://github.com/storyblok/mui). shadcn copies its components into `packages/ui`, so whoever works on a plugin, person or agent, reads and changes the real code instead of overriding a library. Most of the work goes into parts that no library has, such as ordering a bundle or placing products on an image.

## Considered options

- **`@storyblok/mui` itself.** It gives almost all of Storyblok's look for free, and it works with MUI 9 and React 19. But every change to a component is an override of MUI, and the theme is still developed with MUI 5. The size is not a reason: the same small screen takes 171 kB with it and 151 kB with shadcn, compressed.

## Consequences

- When Storyblok changes its look, we copy the change by hand. `DESIGN.md` says which version of the theme the values come from.
- shadcn's own heights, tabs and alerts look different from Storyblok's, so they are adapted once, in `packages/ui`.
- Storyblok's theme has the MIT licence, so its notice is kept next to the values that we copy.
- Plugins import from `packages/ui` only, so going back changes one package.
