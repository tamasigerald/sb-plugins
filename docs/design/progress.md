# Progress: the demo page

Improve, inside Storyblok's look. The brief is approved, and the tokens are at the top of `packages/demo-page/src/style.css`.

One page, in build order:

| Section | Status | Critique rounds | Open fails |
|---|---|---|---|
| Top: title, text, install button, who made it | built, waits for the owner | 3 | In light, the border of the button has 1.4:1. 3:1 needs `--sb-grey-500`, which isn't the border colour of `DESIGN.md`: the owner decides |
| Place of the modal: what it says when nothing is open | to build | 0 | |
| Form: names, "Install" links, first example, closed modal on a phone | to build | 0 | |
| Shared link: Open Graph, canonical URL, picture | to build | 0 | |
| Root README: the "Install" section | to build | 0 | |

Every section also updates its tests and "The demo page" in `DESIGN.md`. The pictures of `docs/design/demo-page/` are made again at the end.
