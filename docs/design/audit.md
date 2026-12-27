# Audit: the demo page

The live page on 2026-12-27, in Chrome. Pictures at 1440 × 900 and 375 × 812 px are in [`audit/`](audit/).

## Issues, worst first

1. **Closing the modal empties the page.** "Done" is the strongest button on the first screen. After it, the left column has about 680 px of blank white and nothing says what to do. [Picture](audit/1440-closed.png).
2. **The main action is weak.** "Code and installation on GitHub" is a text link, and opens the repository's front page and not the installation. Each plugin's own installation is behind a small grey "README".
3. **The first line doesn't say what the plugins do, or for whom.** Neither the title nor the text names Centra. It is first read in the disclaimer and in the form.
4. **The example that opens first doesn't show the feature.** The field says "3 custom orders", but the open bundle has none: it shows the same table five times, one without a picture, and "Reset to Centra's order" is disabled.
5. **"Press a field to open it" is read while one is already open.** Only a 2 px line ties the field to its modal.
6. **The hierarchy is flat.** After the title, everything is 16 or 14 px. The names of the plugins have the size of their text, so the four are hard to scan.
7. **On a phone, the most visual plugin is far down.** `centra-hotspots` starts at 1634 px of 2699, because the open modal of `centra-bundles` takes 600 px.
8. **A shared link has no picture.** The page has no Open Graph tags and no canonical URL.

## What works and stays

- The real plugins in the page, with the field and its modal side by side.
- Two columns on a computer and one on a phone, with nothing that moves while it loads.
- Light and dark, the contrast, and the length of the lines.
- Two typographic weights of one font, and the one accent colour.

## Baseline

Lighthouse 13.9.1, one run each.

| | Phone | Computer |
|---|---|---|
| Performance | 99 | 100 |
| Accessibility, best practices, SEO | 100 | 100 |
| First Contentful Paint | 0.9 s | 0.3 s |
| Largest Contentful Paint | 0.9 s | 0.3 s |
| Total Blocking Time | 40 ms | 0 ms |
| Cumulative Layout Shift | 0 | 0 |
| Speed Index | 3.3 s | 0.7 s |
| Time to Interactive | 7.4 s | not listed as failing |
| Transferred | 1181 KiB | 1181 KiB |

Interaction to Next Paint needs real visits, so it isn't here.

## Brand inputs

- **Font:** Roboto, 400 and 500. Title 32 px, or 28 px in one column. Text 16 and 14 px.
- **Colours:** the ones of "From Storyblok" in [`DESIGN.md`](../../DESIGN.md).
- **Spacing in use:** 2, 4, 8, 12, 20, 24, 32, 40 and 64 px.
