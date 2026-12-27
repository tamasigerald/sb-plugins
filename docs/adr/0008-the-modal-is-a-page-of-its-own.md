# The modal is a page of its own, above Storyblok's interface

A plugin with a modal asks Storyblok's SDK for `enablePortalModal`. Storyblok then opens the modal above its whole interface. Without it, the modal opens inside the area of the editor that scrolls, and on an iPhone Storyblok's header hides its top, with "Done".

The portal has a price: Storyblok puts the modal in another `iframe`, so it loads the plugin again when the modal opens and when it closes. Nothing in memory survives. What the next page needs is left in the tab's `sessionStorage` instead, through `lib/previous-page.ts` and `hooks/use-modal.ts` in `packages/ui`: the height of the field, the answer of the proxy, the new version, when the field was opened, which is in the address that the image of a look loads, and whether the modal has just closed, so that the field takes the focus back.

## Considered options

- **White space above "Done" on an iPhone.** The same page is kept, with its undo and its focus. But the plugin isn't told how much the header hides, so the space is a guess that is often seen, and a banner of Storyblok hides "Done" anyway.
- **The portal only on phones.** The focus would be kept in Safari on a Mac. But every plugin would have two kinds of modal to build and test, and on a computer the modal would still open inside the editor.

## Consequences

- When the modal closes in Safari, the focus isn't in the field: Safari doesn't give it to a page that nobody has touched. Storyblok moves it to the first link or button of its own page. In Chrome the field has it, until Chrome follows the same rule of the HTML standard.
- The dialog is empty for a moment when it opens, and the field when it closes, about 0.2 s in our measures.
- The fields under ours move up by the height of our field when the dialog opens, and come back when it closes, because Storyblok takes the frame of the field away. It is seen for a moment behind the dialog while it fades in. The plugin has no page left there to keep the place.
- Storyblok's "×", a press outside the modal and Escape outside the plugin close the modal without telling the plugin. So what has to survive is written when it changes, never only when the page goes away: the old page can also go after the new one has started.
- Every plugin of a space shares that storage. What is read is checked as any input from outside, and nothing secret, such as the editor's token, is written.
- Chrome denies the storage when the editor blocks third-party cookies. The plugin then works, but it loses the focus on closing, asks the proxy again, and a field that isn't 86 px high moves what is under it when the modal closes.
- An undo that is offered in the modal has to be data and not a function: what to put back, what the story had right after the action, and until when it is offered. It is written with the action, and so is the time when the modal was last there, because a page that is more than 30 seconds old counts as another visit. The page that reads it checks its shape, and offers it only while the story still has what the action left and its time hasn't passed. Without storage, it is lost when the modal closes. `hooks/use-saved-content.ts` in `packages/ui` does it for every plugin, and each plugin says what was removed and how it goes back: `use-orders.ts` in `centra-bundles` for the order of a missing bundle, for a reset to Centra's order and for a missing product, `use-selection.ts` in `centra-picker` for an item, and for the whole selection that another type replaced, and `use-look.ts` in `centra-hotspots` for a product, for a point, and for the points that a new image removed. Two points can be in the same place, and one can move before the undo, so `use-look.ts` leaves the look with all that was removed, marked, and a key for each point and for each product in it. An undo only says which marks go away. The story never gets the marks or the keys.
