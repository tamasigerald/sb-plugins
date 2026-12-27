# Brief: the demo page

Status: approved by the owner on 2026-12-27. It improves the page inside the look chosen in [#62](https://github.com/tamasigerald/sb-plugins/issues/62).

## Audience and goal

Developers who build Storyblok sites for stores on Centra. The one action: open the installation of a plugin on GitHub.

## Feel

Clear, exact and calm. Never promotional.

## Typography

- Roboto for everything, as is. It is in the repository already.
- Title 40 px at 1440, 28 px in one column. Names of the plugins 16 px, weight 500. Text 16 px, and 14 px in the form.
- Lines of 45 to 75 characters.

## Colour

As is, in light and dark. The accent is for links, the focus, the open field and the main button of a plugin.

## Layout

- As is: a form of 446 px on the right, what is open on the left, and one column up to 1040 px.
- Asymmetric and dense, as an editor.
- Spacing in steps of 4 px, as is. The plugins inside use it, so the page doesn't move to 8.

## What changes

| Issue | Change |
|---|---|
| Blank after "Done" | The place of the modal stays as a box of the same size: "Press a field to open it here." |
| Weak main action | "Install from GitHub" as a button with a border, 44 px high, to a new "Install" section of the root `README.md`, which only has those links in its status line today. It isn't filled, because `DESIGN.md` has one primary button per screen and that is "Done" |
| "README" on each plugin | "Install", to that plugin's `#install-it` |
| First line | Title: "Storyblok field plugins for Centra stores". Text: "Order bundles, pick products and place them on an image, without leaving the story. These are the plugins themselves, with invented products. You need no account, and nothing is saved." |
| First example | The first bundle starts with a custom order, so its mark and "Reset" are seen. The field then says "4 custom orders" |
| Flat hierarchy | The sizes under "Typography" |
| Far down on a phone | No modal is open at the start in one column, so the four fields come 600 px sooner |
| Shared link | Open Graph tags, a canonical URL and one picture of the page |

The code of the plugins doesn't change.

## Imagery

As is: the plugins with invented products. The picture for shared links is a screenshot of the page, 1200 × 630 px.

## Motion

None added, as is. Opening and closing stay instant.

## References

The pictures stay on the computer of who made them, because they show other sites and the repository is public.

| File in `references/` | Site | Borrowed |
|---|---|---|
| `one-sentence-and-action.png` | https://sonner.emilkowal.ski | One sentence that says what it is, with its actions right under it |
| `install-next-to-preview.png` | https://ui.shadcn.com/blocks | The way to install a piece next to its live preview |
| `name-and-benefit.png` | https://www.storyblok.com/app-store | A name in a stronger size, and one line with what it does |

## Clichés to avoid

A centred hero, gradients, cards with three icons, badges, customer logos, claims without a number, and a picture where the real plugin can be.

## Accessibility target

WCAG 2.2 AA, with the exception for the border of a form field in `DESIGN.md`.

## Corrections

- **Top of the page, 2026-12-27:** "Yes, darker border", for the button "Install from GitHub" in light.
