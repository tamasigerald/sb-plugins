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

Next: phase 7, launch.
