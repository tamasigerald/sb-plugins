# Progress: the demo page

Improve, inside Storyblok's look. The brief is approved, and the tokens are at the top of `packages/demo-page/src/style.css`.

One page, in build order:

| Section | Status | Critique rounds | Open fails |
|---|---|---|---|
| Top: title, text, install button, who made it | approved | 3 | |
| Place of the modal: what it says when nothing is open | approved | 2 | |
| Form: names, "Install" links, first example, closed modal on a phone | approved | 2 | One long bundle name ends in "…". It is in the demo data of the plugins, which the brief leaves alone. The wider touch area of "Install" came after the last round, and has a test |
| Shared link: Open Graph, canonical URL, picture | approved | not a screen | |
| Root README: the "Install" section | approved | not a screen | |

Every section also updates its tests and "The demo page" in `DESIGN.md`. The pictures of `docs/design/demo-page/` show the page as it is now.

Motion: none is added, as the brief says. Edge cases: no component of the page takes content from outside, and a low window, 320 px and a plugin that fails were checked.

The owner approved the page on 2026-12-27, with no corrections. Suggested by the critic and not applied: a weight of 500 for "Install", and the main text colour for the sentence of the empty box.

## Launch

Checked on 2026-12-27, on the build of the branch, in Chrome. Verdict: ship.

| Check | Result |
|---|---|
| Accessibility | Pass. No WCAG 2.2 AA failure in the page, its fields and its first modal, at 9 sizes and themes. Tab goes into the open modal and through its controls |
| Performance and stability | Pass. No layout shift at 8 Mbit/s with 150 ms of latency |
| Mobile | Pass. Nothing scrolls sideways from 320 px, also in landscape, and links are at least 44 px on touch |
| Forms, states and motion | Pass. The page has no form, and nothing was added to its motion |
| Theming | Fixed: `color-scheme` in the HTML, so that a dark system has no white page before the CSS |
| Content and leftovers | Pass. The card in the console is meant to be there |
| SEO | Fixed: an `apple-touch-icon` of 180 × 180 px, made from `favicon.svg` without its corners, because iOS cuts them |
| Redirects | Not needed. No address changed |
| Clichés of the brief | Pass. None of them is in the page |

Lighthouse 13.9.1, one run each. The branch ran on this computer with Brotli, so run it again on the live page after the deployment.

| | Phone, baseline | Phone, branch | Computer, baseline | Computer, branch |
|---|---|---|---|---|
| Performance | 99 | 100 | 100 | 100 |
| Accessibility, best practices, SEO | 100 | 100 | 100 | 100 |
| First and Largest Contentful Paint | 0.9 s | 0.9 s | 0.3 s | 0.2 s |
| Total Blocking Time | 40 ms | 20 ms | 0 ms | 0 ms |
| Cumulative Layout Shift | 0 | 0 | 0 | 0 |
| Speed Index | 3.3 s | 0.9 s | 0.7 s | 0.3 s |
| Time to Interactive | 7.4 s | 4.5 s | not listed as failing | 0.2 s |
| Transferred | 1181 KiB | 1098 KiB | 1181 KiB | 1098 KiB |

Needs a device or a person, after the deployment:

- On an iPhone and an Android phone: open and close each modal, drag a row, and write in `string-list`. The page must not zoom.
- With VoiceOver: go from the title to the end of the form.
- Paste the address in Slack and iMessage, and look at the picture.
