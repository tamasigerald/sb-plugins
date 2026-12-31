# Design

How the plugins look and behave. It was decided in [#8](https://github.com/tamasigerald/sb-plugins/issues/8) from three working prototypes of `centra-bundles`. The pictures in [`docs/design/two-panes/`](docs/design/two-panes/) are the visual reference for every screen, with invented products. The editor of a look was decided later, in [#15](https://github.com/tamasigerald/sb-plugins/issues/15), and has its own in [`docs/design/look-editor/`](docs/design/look-editor/). The page to try the plugins has its own too, in [`docs/design/demo-page/`](docs/design/demo-page/).

## The chosen version: two panes

The list of bundles stays on the left and the open bundle is on the right, so an editor orders several bundles without going back.

| Screen | Pictures |
|---|---|
| Field | [300 px](docs/design/two-panes/field-300.png), [450 px](docs/design/two-panes/field-450.png), [empty](docs/design/two-panes/field-empty.png), [error](docs/design/two-panes/field-error.png) |
| List | [Loading](docs/design/two-panes/list-loading.png), [no bundles](docs/design/two-panes/list-empty.png), [no results](docs/design/two-panes/list-no-results.png), [error](docs/design/two-panes/list-error.png) |
| Bundle as rows | [Ready](docs/design/two-panes/rows.png), [dragging](docs/design/two-panes/rows-drag.png), [loading](docs/design/two-panes/rows-loading.png) |
| Bundle as pictures | [Ready](docs/design/two-panes/pictures.png), [dragging](docs/design/two-panes/pictures-drag.png), [loading](docs/design/two-panes/pictures-loading.png) |
| Bundle, both views | [Empty](docs/design/two-panes/bundle-empty.png), [error](docs/design/two-panes/bundle-error.png), [undo](docs/design/two-panes/undo.png) |
| Phone | [List](docs/design/two-panes/phone-list.png), [rows](docs/design/two-panes/phone-rows.png), [pictures](docs/design/two-panes/phone-pictures.png) |

- **Panes:** the list is 320 px wide. When the modal is narrower than 768 px, one pane is shown at a time, with a button that goes back to the list.
- **Phone:** Storyblok leaves the width of the screen less 50 px for the modal: 270 px on a phone of 320 px, and 352 px on one of 402 px. Below 384 px, the price and the buttons of a row go under its name, and below 320 px the filters are one under the other. In the open bundle, from 320 to 448 px, "Rows", "Pictures" and the button that goes back to Centra's order share one line. Below 400 px its whole text doesn't fit there, so it says "Reset". Below 320 px it has a line of its own, with the whole text. The pictures are older, and show the whole text on a phone.
- **Little height:** where the modal is at most 480 px high, as on a phone on its side, the search, the filters and the count scroll with the list. A missing bundle then says why only when it is open. Why a fixed one has nothing to order, and the markets where a bundle isn't sold, take one line each, because the open bundle has the whole text. So two bundles always fit. The title and the buttons of the open bundle scroll with its products too, and the name of the section stays. In every plugin, an empty state and an error in the modal have 16 px above and below there, instead of 64 px, so that at least the start of what they say is seen without scrolling.
- **The dialog is Storyblok's:** it opens above the whole editor, 24 px from the edges of the window, with its own "×" in a line of about 52 px above our title. The plugin fills what is left. "×", a press outside and Escape close it as "Done" does, because everything is saved at each change. The pictures are older, and don't show that line. [ADR 8](docs/adr/0008-the-modal-is-a-page-of-its-own.md) says why the modal is this one.
- **Rows or pictures:** the editor chooses, and the choice stays when another bundle is opened. Rows are the default. It isn't an option of the installer, because it depends on the bundle.
- **Position:** the number of a product is also a field, so a product can be moved by typing where it goes. After Enter, the list shows it there. While something is dragged, every number shows where its product would land. It always has the border of a form field, in a row too, so that it looks like something to type in. On a card it has no shadow. The pictures are older: there a row has no border, and a card has a shadow.
- **Section name:** Centra gives the sections no name, so they are "Section 1" and "Section 2", in Centra's order. The pictures are older and show invented names.
- **What changed in an ordered bundle** is also in its row of the list, under "Custom order": "3 new, 1 missing", at 12 px and in the secondary colour, on one line. It is the sum of the section headers, and isn't a warning, because leaving the new ones at the end is right too. The two lines are in the middle of the row together. The row of a bundle that can be ordered keeps the height of both and the width of "99 new, 99 missing" from the start, so nothing moves when the count arrives. Without a count, "Custom order" is therefore 8 px above the middle there, and in the row of a fixed bundle, which never has one, it is in the middle. The counts of the rows that are shown arrive together. The field doesn't say it. The pictures are older and don't show it.
- **Section header:** it stays on top while its products scroll, and counts the new and missing ones, because new products are at the end of a long section. Where they don't fit next to its name, they go under it, in the same height.
- **Version:** the last line of the modal has the plugin's version, under both panes. The pictures are older and don't show it there. For a space admin the same line also says "New version: v0.2.0", with a link to its changes. A modal lower than 240 px, as on a phone on its side with Safari's toolbars, shows neither, so that a whole button fits under its title and its tabs. A plugin without a modal has the line at the bottom of its field.
- **Variant and product number:** under the name, so that products with the same name can be told apart. What the option `show` adds is in the same line, after a "·", so a row is as high with it where it fits. Nothing of it is cut: where it doesn't fit, the product is higher.

### The picker

The modal of `centra-picker` has the same two panes, with the results on the left and the selection on the right. It has no pictures of its own: match the list and the rows of the bundles.

- **What can be picked** is on the left: the tabs with the types, the search with the button for fresh data, the filters, the count and the results. The tabs are only there when a field takes several types.
- **Filters** are only for products: category, brand and collection, and only the ones that the connection supports. An odd one takes the whole line, so that no place is empty.
- **A result** is a row with a box, and all of the row picks it. A picked one keeps its place in the results, and goes to the end of the selection, which scrolls to show it.
- **What is picked** is on the right, in its order, with a handle, its position and a button that removes it. The button is only an icon, so on a phone it stays at the end of the row, as in a field with a list, and only the price goes under the name. The header of the pane has the count, how many are missing and, with a limit, the most: "6 of 8 products, 1 missing". When there are too few, it adds in red how many more to pick.
- **Where one pane fits,** the results are first. A button in the line of the count, "6 picked", opens the selection, and an arrow goes back to the same place in the results. The button isn't at the bottom, where a notice would cover it. In that line there is room for two lines of text.
- **Old copies** of the option `save` have a line between the header of the selection and its list: "2 products have new data in Centra.", in the colours of a warning, with "Update" at its end. Where one pane fits, the button that opens the selection says it too, under its count: "2 to update".
- **The most that is allowed** takes the place of the count of the results: "8 of 8 picked. Remove one to pick another." The other results have an arrow over them and are all grey, the markets too, with their pictures at half strength. They keep the focus, and a screen reader hears why. When an error takes that line, the same text is under the results, where it moves nothing. A selection of a type that the field no longer takes doesn't count, because picking a result replaces it.
- **Another type** empties the selection at once, with a notice: "6 products removed. A selection has one type." Its "Undo" also opens the type that comes back. A type always opens at the top of its results. With nothing picked, opening a type changes nothing in the story, so it has no notice.
- **A new search** keeps the results of the one before until the new ones are there, and the line over them says "Getting the products…". Only an answer to the latest search is shown. A new search of products, a filter and another type also take the place of "Getting fresh data…".
- **Nothing picked** and nothing found are the usual empty states. When the results can't be loaded, the selection stays, and can still be ordered and removed.

### The field of a look

The field of `centra-hotspots` has no picture of its own. Its box, its texts and its errors match the field of the bundles, and without an image it is the same button.

- **One box:** the image with its points on top, and under it the counts, a text of two lines and two buttons, "Change image" and the primary one. That one is the next step: "Pick products", "Edit look" or, with an error of the proxy, "Try again".
- **The place of the image** has the proportions that Storyblok writes in the address of the file, or 4:3, between 96 and 320 px high. It never changes: an image with other proportions is whole inside it, on grey. The image is seen once all of it is there.
- **A point** is a circle of 16 px in the primary colour, with a white border and a thin dark line around it, so that it is seen on any image. It can't be pressed in the field, and has no number.
- **The counts** are "4 products, 1 unplaced". The unplaced ones are only counted when the store shows the points. The text under them says how many points the placed ones share, since a point can have several, and what the store does with the rest: "3 placed on 2 points. The store shows unplaced ones only in its list." What arrives later takes its place: the missing ones, a limit or an error. When another error has that place, the missing ones are next to the other counts: "4 products, 1 unplaced, 1 missing". Where the column is narrow, they are then at 12 px, so that they fit in one line. With 100 products or more they are also shorter next to the mark of QA, up to 350 px: "119 of 120 unplaced, 20 missing".
- **Changing the image** of a look with points asks in the same place, over the new image: "Keep the 2 points?", with "Remove points", "Keep points" and "Cancel".
- **Old copies** of the option `save` are said in the text under the counts, in its grey: "2 products have new data in Centra." With missing ones too, both are there: "1 missing. 2 have new data in Centra." "Update" is at the end of the line of the counts, where the question about the points has "Cancel", and "Change image" and "Edit look" stay as they are. The notice comes once every product has its data. An error, a broken limit, a wrong option or that question takes its place. After the question it is there again with "Cancel", because the other answers change the look, which writes the copies. While "Update" is there, two counts are also at 12 px where the column is narrow, and have the same shorter form next to the mark of QA: "119 of 120 unplaced".
- **"Update" in the field** says "Updating…" in the same room, and a second press does nothing. Then the text is "Updated. Publish the story to show it in the store.", with the missing ones next to the other counts, until something changes. When there was nothing to write, the usual text is back, and a screen reader hears "No new data in Centra." The focus goes to "Edit look". When it fails, the usual error is there without the notice, and "Try again" has the focus and updates again.
- **An image that can't be loaded** has an icon in its place. The points stay on it.

### The editor of a look

The modal of `centra-hotspots` has the list of products on the left and the image on the right. A press on the image makes a point there and asks what it shows, and a product can also be dragged from the list to the image. It was chosen from four working prototypes.

| Screen | Pictures |
|---|---|
| Points view | [Ready](docs/design/look-editor/ready.png), [nothing placed](docs/design/look-editor/unplaced.png), [tall image](docs/design/look-editor/tall.png), [very wide image](docs/design/look-editor/wide.png) |
| List view | [Ready](docs/design/look-editor/list-view.png) |
| A point | [New](docs/design/look-editor/new-point.png), [with its first product](docs/design/look-editor/new-point-filled.png), [open](docs/design/look-editor/point.png), [with a missing product](docs/design/look-editor/missing.png) |
| Dragging | [To the image](docs/design/look-editor/drag-to-image.png), [to a point](docs/design/look-editor/drag-to-point.png), [in the list](docs/design/look-editor/drag-in-list.png) |
| Keyboard | [The cross on the image](docs/design/look-editor/keyboard.png) |
| States | [Loading](docs/design/look-editor/loading.png), [empty](docs/design/look-editor/empty.png), [error](docs/design/look-editor/error.png), [limit](docs/design/look-editor/limit.png), [undo](docs/design/look-editor/undo.png) |
| Narrow modal | [An open point](docs/design/look-editor/sheet.png) |
| Phone | [Products](docs/design/look-editor/phone-products.png), [image](docs/design/look-editor/phone-image.png), [new point](docs/design/look-editor/phone-new-point.png), [open point](docs/design/look-editor/phone-point.png), [moving a point](docs/design/look-editor/phone-move.png) |

- **The list** has the order of the list view. A row has its handle, its position, the product and the button that removes it from the look. The position has the border of a form field, as in a bundle. The pictures are older, and show it without one. Under the product are the numbers of its points, or the mark "Unplaced". A number opens its point, and pointing at a row lights its points on the image.
- **A press on the image** makes a point there, a dashed circle with a plus, and opens its card. The card asks "What is here?" and has the products of the look to tick. The unplaced ones are first, with their mark, because they are what is usually looked for. The others follow in the order of the look, and say where they already are: "In points 1 and 3". Under them, "Add from Centra" opens the picker for that point. A point isn't saved until it has a product, and goes away if its card is closed without one.
- **The card of a point** is next to it, on the side that has room, and covers a part of the image. The products of the point are on top, in its own order, with a handle and a "×" that takes them out of the point and not out of the look. The others are under "Add to this point", a line that stays at the bottom of the card until they are seen. While a card is open, a press on the image only closes it.
- **Dragging a product** from the list to the image makes a point, and to a point adds it there. The image then has an outline in the colour of the focus, which is also seen in the dark theme, and a label next to the pointer says what a drop does: "New point", "Add to point 4" or "Already in point 4". A product that is dragged out of a card leaves that point: "Move to point 4". It stays in the other ones. On the dashed circle of a new point, it is its first product.
- **Dragging a point** moves it. Two points never become one.
- **Points that are close:** the nearest to the pointer is selected, and pressing again selects the next one. The selected one is on top and keeps the pointer, so it can be dragged away from the others.
- **A point at an edge** is drawn whole, and is saved at the exact place.
- **A missing product** has its usual mark in the list and in the card, and its points have a warning mark.
- **The switch** between "List" and "Points" is over the image. In the list view the image has no points, and says so: "Shown as a list" and "The 5 points are kept, but not shown." The picture is older, and has a longer text that moves the switch on a phone of 375 px. In a modal narrower than 320 px, the text has a line of its own, under the title and the switch, and the title has room for two lines, so that the switch and the image stay in place there too. When the installer has fixed the view, the switch isn't there.
- **A very wide image** keeps a height where a point can be pressed, and scrolls sideways, also when a drag reaches its edge.
- **Where the modal is narrower than 960 px,** the card is a sheet over the lower part of the image. The image moves up until the point is seen over the sheet, and nothing changes its size. Under its last button there are always 64 px, or 72 px with a mouse, so that the button can be scrolled over a notice of up to three lines and nothing moves when one arrives. The focus from the keyboard stops over it too. There the notices are shown one at a time, as in a field without a modal: the "Undo" of an older one is there again when the newest goes away, for the time it has left. A longer notice, of a product with a long name, still covers part of the button.
- **Little height:** what is over the list and over the image scrolls with them, and the sheet of a point covers all of the image.
- **Where one pane fits,** below 768 px, "Products" and "Image" are tabs. A product can't be dragged from one to the other, so it is placed with a press on the image. The line over the image says how many are left: "3 unplaced. Press the image to add a point."
- **With a finger,** two lines cross at a point while it moves, and what is dragged from a list has its point over the finger, because the finger hides what is under it.
- **With the keyboard,** the image takes the focus and shows a cross. The arrows move the cross, and Enter makes a point there, with the focus on the title of its card. Enter ticks a product, and the focus goes to the one that takes its place, which scrolls into view. After a press, the first product of a new point is what stays in view. Escape closes the card before the modal, and the focus goes back to the point. On a point, the arrows move it, Enter opens it and Delete removes it. A screen reader hears the place, "49% across, 40% down", and the names of the products. There is no search in this modal, so when it opens the focus is on the modal itself.
- **Undo** is there for a product removed from the look, a product taken out of a point or dragged to another one, and a point removed. It gives back the order and the points too, whichever is undone first. The undo of a drag puts the product back only in the point where it was, also when it was dragged on since. A point whose only products left the look after it brings them back with it. An "Undo" goes away when what it gives back is there again.
- **No products** is "No products yet" in the list, with "Pick the ones that appear in the image. Then press the image where each one is." and the button "Pick products". The image can also be pressed first. With nothing placed, the title over the image is "No points yet".
- **The limit** takes the place of the count, "12 of 12 products. Remove 1 to add more.", and "Add products" is disabled. When an error takes that line, the same text is under the list, where it moves nothing. The picture is older, and has a text that a phone of 320 px cuts. The products of the look can still be placed.
- **Loading and errors:** the image, the points and the numbers in the rows are there at once, because the story has them. With an error, the line of the count says it and has "Try again".

| What | Value |
|---|---|
| List | 400 px wide |
| Point | 28 px, white border of 2 px, thin dark line around it. The selected one is white, with the border in the primary colour |
| What selects a point | a press at most 18 px from its centre, or 26 px with a finger |
| What adds to a point | a drop at most 28 px from its centre |
| A drag starts | after 3 px on a point, or 6 px with a finger. On a handle, as in every list |
| Dragged with a finger | its point is 44 px over the finger |
| An arrow key | 1% of the image, or 5% with Shift |
| Saved place | percentages with one decimal |
| Card | 320 px wide, 12 px from its point |
| Sheet | 62% of the height of the pane |
| Very wide image | at least 200 px high |

### The demo page

The page of `packages/demo-page`, where anyone can try the plugins without an account. It looks like the form of a story, and does for the plugins what Storyblok's editor does. The colours, the font and the focus are the ones of this document, and only the numbers of the JSON have a colour of their own. It was chosen in [#62](https://github.com/tamasigerald/sb-plugins/issues/62) from working prototypes.

| Screen | Pictures |
|---|---|
| Computer | [Light](docs/design/demo-page/computer.png), [dark](docs/design/demo-page/computer-dark.png), [the fields](docs/design/demo-page/computer-story.png), [nothing open](docs/design/demo-page/computer-closed.png), [error](docs/design/demo-page/error.png) |
| Phone | [Light](docs/design/demo-page/phone.png), [dark](docs/design/demo-page/phone-dark.png), [a modal](docs/design/demo-page/phone-editor.png) |
| Data in the story | [Computer](docs/design/demo-page/computer-data.png), [dark](docs/design/demo-page/computer-data-dark.png), [phone](docs/design/demo-page/phone-data.png) |
| Its end | [Computer](docs/design/demo-page/computer-end.png), [phone](docs/design/demo-page/phone-end.png) |

- **The page** has its title, a text, the button "Install from GitHub", who made it with "An independent project, not affiliated with or endorsed by Storyblok or Centra.", and [the card of the tasks](#the-tasks-of-the-demo-page) on the left. The column on the right has two tabs. "In the story" has one field under another. "In the store" is in [its own section](#the-store-of-the-demo-page). On a computer the page opens with the store, because the modal of the first task is next to it. In one column it opens with the story, under the card. Each field has the name of its plugin with the link "Install" at the end of the line, which opens the steps in its README, and a sentence about what an editor does with it. The order is `centra-bundles`, `centra-picker`, `centra-hotspots` and `string-list`.
- **At the start** the fields have content: 4 custom orders, 4 products, a look with 4 products on 2 points, and 4 texts. The look has the products, the points and the image that the demo mode shows when nothing is saved, with the image in a file, so that its data has an address. The first bundle has a custom order, so its mark and "Reset to Centra's order" are seen at once.
- **A plugin with a modal** is there twice, as its field and as its modal, with one value for both. What changes in one is seen at once in the other.
- **The modal** is in the page, under the card on the left, and on a computer never over the page, so that what it changes is seen. One is open at a time, and its field has a line of 2 px around it in the primary colour, over its own border. The first one is open from the start, without the focus.
- **With nothing open,** the place of the modal is a box of the same size, on the soft background, which says "Press a field to open it here." While the store is shown, it says "Press the name of a plugin in the store to open it here."
- **A press on a field** opens its modal, and closes it when it is already open. "Done" and Escape close it too. Opening takes the focus to the modal, and closing takes it back to the field. Both are instant. After a press, the field has it without its outline, which looks like the line of an open field.
- **Up to 1040 px wide** it is one column, and the modal is in a sheet over the end of the window. None is open at the start. The page scrolls so that its field, or its part of the store, is seen over the sheet. What the sheet covers can't take the focus. What a plugin brings into view scrolls only its own lists. Safari would also scroll the page around the frame, and what changes would go out of view.
- **A phone on its side** has its camera next to the page. The text and the buttons of the page, of the sheet and of the card stay out of its area, and the background of the sheet and of the card goes to the edges.
- **The sheet** has a handle. It follows the finger, can be caught while it moves, and stops at two heights. A quick finger sends it on in its direction, and down from the lower height it closes, as "Done" and Escape do. A press on the handle, also with the keyboard, changes the height.
- **At its end** the page has a footer as wide as the window, with "© 2026 Gerald Tamasi" and the link to the privacy page of that site.
- **"Data in the story"** is a line under each field, with an arrow at its start. It opens the JSON that the plugin has just given to the page, whole, with "How a store reads it" under it, which opens "Read it in a store" in the README of the plugin. The four are closed when the page opens. Each one opens on its own, at once, and stays open in another theme and when the columns change.
- **The JSON** follows each change of the plugin, in its field or in its modal. It has an indent of 2 spaces and each list of IDs in one line, as in the READMEs. A long line wraps, and each of its rows keeps the indent of the line. The keys, the texts and the numbers have a colour each. It fades at the end that has more, in a browser with scroll-driven animations. The box keeps its height and its scroll when the data changes. A screen reader hears which plugin each line, box and link are of, and isn't told of the changes.
- **Over the JSON,** in the same box, are the title "JSON" with an icon and the button "Copy", as in the [Code Block of shadcn/ui](https://ui.shadcn.com/docs/components/code-block). "Copy" copies the JSON as it is shown. Then it says "Copied" with a check, in green, for 2 seconds. When the browser refuses, "Couldn’t copy" is next to the button, in red, until the next press. The button keeps its width, so nothing moves. A screen reader hears "Copy the data of centra-bundles", with the name of each plugin, and then "Copied" or "Couldn’t copy", also when the answer is the same as before.
- **"Change image"** answers at once with one of two images, which take turns.
- **Loading:** the text and the links are there from the start. A field and a modal are an empty box with the size of what comes, and nothing moves when it arrives. "Data in the story" is there too, with the data that the plugin starts with.
- **Empty:** the fields have no empty state of the page. A visitor can remove everything from one, and then the plugin shows its own.
- **Error:** the place of a plugin that doesn't load keeps its size and says, in red and with an icon, "This plugin didn't load. Reload the page to try again." Its "Install" link and its data stay, and the others work.
- **Light and dark** follow the visitor's system, also while the page is open. The values stay, there and when the columns change.
- **A shared link** has the title, one sentence and a picture of the page, `packages/demo-page/public/share.png`, of 1200 × 630 px.
- **The browser's console** has a card in plain text: the name of who made the page at 16 px, what they do, their site and the link to GitHub. It has no picture made of letters, and the plugins never write one.

| What | Value |
|---|---|
| Column on the left | what the other one leaves, and at most 1148 px, which is the widest modal with 24 px at its sides, so the card is never wider than the modal |
| Column of the form | 446 px, and from 1594 px wide what the left one leaves, up to 640 px. It has 24 px at its sides, on the soft background, and a border on its left and its right |
| Window over 1788 px wide | both columns are in the middle, and the footer starts where they do |
| Tabs on a computer | 48 px high, at the top of the column, where they stay while it scrolls |
| Tabs in one column | 52 px high, at the bottom of the window, over its safe area. Each one takes half of it |
| Field | at most 398 px wide |
| Between plugins | 40 px |
| Modal beside the form | the height that is left in the window, at most 1100 × 820 px, with a radius of 12 px and a border. At its sides, the border is outside the column, so that the two panes also fit in a window of 1280 px with a scrollbar of 17 px |
| Sheet | its top is at 42% of the window, or at 26% where the window is lower than 700 px. Under 392 px high it leaves 290 px for the sheet, up to 16%. Raised, it is at 8%. Its corners are 16 px, and its handle is 36 × 5 px in a row 28 px high, or 20 px where one column is at most 480 px high, with 44 px for a finger |
| Title | 40 px from 1400 px wide, and 28 px under that, with a weight of 500. Next to the store, it is 20 px once a task starts. "Install from GitHub" is at its right where there are two columns |
| Name of a plugin | 16 px, with a weight of 500 |
| "Install" of a plugin | 14 px, in the primary colour |
| "Data in the story" | 14 px, in the secondary colour, 32 px high, or 44 px with a finger. The link under the JSON has the same height |
| Box of the JSON | 282 px high, or 294 px with a finger, and as wide as the field, with its background, its border and its radius |
| Title "JSON" and "Copy" | 14 px, with a weight of 500, in a row 40 px high, or 52 px with a finger. "Copy" is 32 px high, or 44 px with a finger, in the secondary colour |
| JSON | 240 px high, and it scrolls inside. A monospaced font of the system at 13 px, with lines of 20 px. Its fade is 24 px high |
| Colours of the JSON | keys `#32449b`, or `#b9c8f5` in dark. Texts `#15674a`, or `#86d8b5`. Numbers, `true`, `false` and `null` `#8f4a10`, or `#f0b072`, because no other value is as far from the blue and the green. The brackets and commas are in the secondary colour |
| Text under the title, and in the place of the modal | 16 px |
| "Install from GitHub" | 44 px high, with its text at 16 px and a weight of 500. Its border is `#8f93a2` in both themes, which has 3:1, because the usual one is too light for the main action. It isn't filled, because the primary button is the "Done" of the plugin |
| Who made it, with a link, and that the project is independent | 14 px, in the secondary colour. One line in a window of 1280 px, and as many as it needs where it is narrower |
| Footer | 14 px, in the secondary colour, with a border over it. The link is 45 px high |

### The tasks of the demo page

A card with three short tasks, so that a visitor sees what each plugin solves: a problem that shoppers have, one change in the real modal, and what the store shows after it. It was chosen in [#121](https://github.com/tamasigerald/sb-plugins/issues/121) from working prototypes.

| Screen | Pictures |
|---|---|
| Computer | [A task](docs/design/demo-page/computer-task.png), [dark](docs/design/demo-page/computer-task-dark.png), ["Before"](docs/design/demo-page/computer-task-before.png), [the end](docs/design/demo-page/computer-task-end.png), [closed](docs/design/demo-page/computer-task-closed.png), [a wide window](docs/design/demo-page/computer-wide.png) |
| Tablet | [On its side](docs/design/demo-page/tablet-task.png) |
| Phone | [A task](docs/design/demo-page/phone-task.png), [dark](docs/design/demo-page/phone-task-dark.png), [done](docs/design/demo-page/phone-task-done.png), [the end](docs/design/demo-page/phone-task-end.png), [on its side](docs/design/demo-page/phone-side-task.png), [done, on its side](docs/design/demo-page/phone-side-task-done.png) |

| Task | Plugin | Problem | What to do | What the store says |
|---|---|---|---|---|
| Order | `centra-bundles` | "Shoppers see the Ink table first." | Drag Clay to first place | "Now first" |
| Pick | `centra-picker` | "Shoppers can’t buy the lamp.", which is sold out | Take it out, and tick "Breakfast for two" | "Just added" |
| Place | `centra-hotspots` | "The photo doesn’t sell the chair." | Press the chair, and choose it | "Just added" |

- **The card has two lines:** the problem or the result, and what to do. Only one is strong: what to do while there is something to do, and the other one the rest of the time. Over them is the name of the plugin with "Install", so that who only wants that plugin has it at once.
- **"Try it"** opens the modal at what has to be pressed. Its row has the grey of a selected one, with its position still like a field, and the outline of the focus. It gets the focus. The plugins don't know about the tasks: the page marks what is in their frame.
- **The page sees when it is done** from the value in the story, and not from what was pressed. So a change without the card counts too, "Undo" goes back, and "Next" goes to the first one that is left. Any other change has its answer, such as "Clay is third. Drag it to first."
- **When it is done,** a mark in the store says what changed. "Before" and "After" show the store as it was and as it is, and nothing in the story changes. Another change goes back to "After".
- **"Sold out"** is only in the store, on one product. The plugins don't read the stock, and the page doesn't say that they do.
- **At the end** the card has what each plugin did, its "Install" and its "Data in the story". "Install from GitHub" moves from the title to the card, so there is only one. In one column the image of the look ends under the round corners of the card, so that the point on the chair is seen. The modal is closed, because nothing is left to do in it. From 1280 px wide each plugin is under its step, so that a modal has room next to them. On a computer the steps start where the text of the card does, and "Install" is next to the name of its plugin.
- **On a computer** the text under the title goes away once a task starts, and the title is no bigger than what to do, so that this is seen first and the modal gets the room.
- **"×"** closes the card once a task starts, and so does Escape when no editor is open. A closed card doesn't come back by itself, also when a change finishes a task. A press on a step brings it back. The story keeps every change, and the marks of the store go away.
  - **On a computer** a closed card is only the line of its steps, and the modal gets its room.
  - **Up to 1040 px wide** a closed card is back in its place in the page, in "In the story", with the next task or with the end. The store has the whole window.
  - **At the end, up to 1040 px wide,** the card has the handle of the sheet. It follows the finger, and goes away down, behind the tabs, with a quick finger or after a quarter of its height.
- **Up to 1040 px wide** the card is at the end of the window once a task starts, over the tabs. While a modal is open, the sheet has the two lines over it. When the change is done, it is seen over the sheet for 700 ms, and then the sheet closes.
- **In one column at most 480 px high,** as on a phone on its side, the two lines of the sheet are one next to the other, and the text of the card is next to its buttons. So the row to press is whole in the sheet, and what changed is whole over the card. An image that doesn't fit in the modal shows its lower part, where the chair is.
- **A screen reader** hears both lines once, each time that they change, and nothing when the page opens. When the sheet closes, the focus is at the card.
- **Loading, empty and error** are the ones of the plugins and of the store. The card says what to do from the start, and marks it when the plugin is there. Without the store, the tasks can be done, without marks.

| What | Value |
|---|---|
| Names of the tasks | 14 px, with a weight of 500, 40 px high, or 44 px in one column. The one that is shown has the line of a tab, and one that is done has a check |
| Strong line | 20 px, with a weight of 500, or 18 px under 360 px wide and from 1041 to 1120 px, where each result then takes one line and the modal doesn't move |
| Other line | 16 px, in the secondary colour |
| Buttons | 44 px high, with the border of "Install from GitHub". None is filled, because the primary button is the "Done" of the plugin |
| Mark in the store | 12 px, with a weight of 500, white on `#1c1b19`, 20 px high, 8 px from the corner of the picture or 6 px over a point |
| Row to press, in dark | `#4f5059`, with the focus in `#60b2ae`, because the usual one has too little contrast there |

### The store of the demo page

"In the store" turns the column of the form into one page of an invented store, "Example Home", so that a visitor sees what changes for a shopper. It was chosen in [#117](https://github.com/tamasigerald/sb-plugins/issues/117) from working prototypes.

| Screen | Pictures |
|---|---|
| Computer | [Light](docs/design/demo-page/computer.png), [dark](docs/design/demo-page/computer-dark.png), [products of a point](docs/design/demo-page/computer-store-point.png) |
| Phone | [Top](docs/design/demo-page/phone-store.png), [look](docs/design/demo-page/phone-store-look.png) |
| States | [Loading](docs/design/demo-page/store-loading.png), [nothing picked](docs/design/demo-page/store-empty.png), [error](docs/design/demo-page/store-error.png) |

- **It has three parts,** in the order of the tasks: a bundle of `centra-bundles`, what is picked in `centra-picker` and the look of `centra-hotspots`. They are made with the examples of each plugin's `store/` folder. `string-list` has no example, so it isn't there.
- **It has a look of its own,** so that nobody takes it for the editor: black on white in both themes, and no colour but the products'. Only the part whose modal is open has the line of 2 px of an open field.
- **It follows the plugins at once.** On a computer the modal is next to it, so a change is seen while it is made. The page scrolls to the part that changes, only when it isn't in view.
- **The first product of each section is the chosen one,** so a new order changes the picture and the price of the bundle. What a visitor chooses stays until the order changes.
- **The bundle that changed last** is the one that is shown. A menu has all of them, in the groups "Custom order" and "Centra’s order".
- **Each part has a button with the name of its plugin** and a pencil. It opens the modal, or gives it the focus when it is already open. In one column the modal is in the sheet, with its part of the store over it. Closing the modal from the store gives the focus to that button.
- **After a change in the fields,** "In the store" has a dot, and a screen reader hears "changed". The store then opens at the part that changed. Without a change, it opens at the part whose modal is open. Each tab keeps its scroll.
- **A link goes nowhere.** For 4 seconds, the line over its part says "In a store, this opens the product.", with the word of its type. The line stays in view until then.
- **Up to 1040 px wide** the store takes the whole page, without the title and the text. Once a task starts, the card is over its end. In a window at most 480 px high, a task brings the pictures of its part to the top, and not its name.
- **Loading** has the shape of what comes, from the build. The script of the store loads after the page, and usually nobody sees this state.
- **Empty:** "Nothing is picked, so the store shows nothing here.", with a button such as "Pick products". A look without products is only its image. A product without a picture has the icon that the plugins have for it.
- **Error:** "The store didn’t load. Reload the page to try again.", in red and with an icon. The plugins still work.

| What | Value |
|---|---|
| Name of the store | 16 px, with a weight of 500, in the middle of a line 56 px high |
| Line over a part | 44 px high. Its button is 32 px high, or 44 px with a finger |
| Titles | 20 px, with a weight of 400 |
| Text | 14 px, `#1c1b19`, secondary `#66625b`. The menu has 16 px with a finger, because iOS zooms in on a smaller one |
| Behind a picture | `#f1f0ed`, with a line of black at 10% and a radius of 6 px |
| A product to choose | 56 px. The chosen one has a line of 2 px |
| Grid of what is picked | two columns, 12 px apart, or four in one column from 600 px wide or at most 480 px high |
| Image of a look | as wide as the column, at 4:3 |
| Pictures of a bundle, and image of a look, in one column from 600 px wide or at most 480 px high | 42% of the window less 56 px high, and at least 200 px, so that they are seen whole over the sheet. In a window at most 480 px high, 120 px, also those of what is picked. The image keeps its 4:3, in the middle |
| Products of a point | 264 px wide, next to their point and whole in the window |

### Rejected

- **One list**, where the bundle replaces the list. It is the closest to Storyblok, but an editor goes back between bundles, and moving a product far needs a long drag.
- **Storefront**, with cards for bundles and products. It shows few items at a time and depends on good pictures. Its product card is now the pictures view.
- **Several layouts that the installer chooses.** Every state, test and fix would be done several times, for the same task.

For the editor of a look:

- **[Carry](docs/design/look-editor/rejected-carry.png)**, where "Place" puts a product in the hand and the next press on the image leaves it there. The chosen version keeps its list and its drag. But a product in the hand is one more mode, the editor can't start from what is seen in the image, and on a phone goes back to the list for each product.
- **[Press](docs/design/look-editor/rejected-press.png)**, with the image over a tray of products. The chosen version takes from it the press on the image. But its image is the smallest of all, and the tray cuts the names, just when several products have similar ones.
- **[Outline](docs/design/look-editor/rejected-outline.png)**, with the products in sections, one for each point, and fields to type its place. It is good for a look with many points, but too dense for a usual one, and the order of the whole look can only be changed in the list view.

For the demo page:

- **Window**, with big pictures of the modals on bands of colour, and **Stage**, with one plugin at a time on a dark background. Each has a look of its own that the page doesn't need.
- **Pictures with a button that opens Storyblok's sandbox.** Nothing in the page could be used, the pictures would get old with each change of a plugin, and the sandbox is a tool for developers.
- **The modal over the whole page**, as in Storyblok. It hides the field, so the change in its value isn't seen.

For the tasks of the demo page:

- **Slide**, where a line says the task and the two tabs slide from one to the other. On a phone the change and its result are never seen together. The chosen version keeps the slide.
- **Sheet**, with the editor over the store on a phone. It shows both, but with one task only, and doesn't say what each plugin solves. The chosen version keeps the sheet.
- **Peek**, with a small card of the store in the corner of the form. The result is too small to be seen as a shopper sees it.
- **An empty place for the product of the third task, or for a missing favourite.** It looked like an error of the store. A sold-out product is a problem that every store has.
- **What to do in the secondary colour**, under the problem. It was the weakest text, next to a filled "Done".

For the store of the demo page:

- **Flip**, with the two tabs over the place of the modal. The store is as wide as a real one, but the change and its result are never seen together. On a phone, the store is only there while a field is open.
- **Inline**, with a small store under each field, always there. Nothing has to be pressed, but the form gets much longer, the pictures are small and the image of the look is there twice.

## From Storyblok

The values come from [`@storyblok/mui`](https://github.com/storyblok/mui) 1.0.0, MIT License, Copyright (c) 2024 Storyblok GmbH. [ADR 7](docs/adr/0007-shadcn-with-storybloks-look.md) says why they are copied.

| What | Value |
|---|---|
| Primary | `#05807f`, on hover `#0a6465` |
| Text | `#1b243f`, secondary `#5f616e` |
| Borders | `#dbdde2` |
| Backgrounds | `#ffffff`, soft `#f6f7f8`, selected `#ebecee` |
| Error | `#c11c14`, in an alert `#faecec` with text `#521d1a` |
| Warning | `#fabd25`, in an alert `#fef9ed` with text `#645020` |
| Information | `#3751be`, in an alert `#eff1f9` with text `#262e51`, in a mark `#e0e9f9` with text `#32449b` |
| Success | `#15674a`, in an alert `#ecf2f0` with text `#1a352c` |
| Tabs | a 2 px line under the open one, with its text in the primary colour |
| Font | Roboto, at 14 px, small text at 12 px. Weights 400 and 500 |
| Button | 32 px high, 16 px of side padding |

The editor's own fields differ from the theme. A plugin is always next to them, so these values were measured in the editor in December 2026:

| What | Value |
|---|---|
| Form field | 46 px high, with a border of `#dde3ee` |
| Corners | 8 px |
| Focus | a 2 px outline of `#037d7c`, 2 px away |
| Background around a field | `#f6f7f8` |
| Primary text on that background | `#037d7c`, because `#05807f` has too little contrast there |

The pictures are older, and show the theme's values: 36 px, `#c3c7cd` and 5 px.

The theme doesn't write the colours of an alert: MUI works them out from the light tone of each colour, 10% of it for the background and 40% for the text.

**The font is inside the plugin's file**, so the browser asks no other server for it. Only the Latin and Latin Extended letters are there, 72 kB in all. Other alphabets use the system's font.

The values are in `packages/ui/src/styles/storyblok.css`, and the demo in `packages/ui/demo/` shows them working.

### Light and dark

Storyblok's editor has a dark theme, and gives it to a plugin as `theme` in its URL. `lib/theme.ts` in `packages/ui` reads it.

- **The field follows the editor**, with the background of the page around it, so it doesn't look like a box on top.
- **The modal follows it too**, with the background of Storyblok's dialog around it, white or `#242429`, so that no edge is seen between them. A form field in the dark modal has that same background, and its white border tells it apart.
- **A change of theme while the story is open** reaches the plugin when the story is loaded again. Until then the plugin keeps its own background, so it can still be read.

`@storyblok/mui` has no dark theme, so these values were measured in the editor. The other ones of the dark theme are in `storyblok.css`.

| What | Dark value |
|---|---|
| Background around a field | `#333338` |
| Background of the modal | `#242429` |
| Form field | `#242429`, with a white border |
| Text | `#ffffff`, secondary `#dbdde2` |
| Primary | text `#60b2ae`, focus `#359993`. A button keeps `#05807f` |
| Error | text `#ff7a72`, button `#d4352c` |
| Alerts | error `#480a07`, warning `#451903`, information `#1b243f`, success `#08261d` |
| What is dragged | also an outline of `#8f93a2`, because its shadow can’t be seen |

### Contrast

Text has at least 4.5:1 with what is behind it, and the focus 3:1, in both themes. `demo/test/theme.test.ts` checks every pair. The light border of a form field has 1.3:1, as Storyblok's own fields do: WCAG asks for 3:1, and being like the fields next to it was chosen over that.

## Ours

- **Main buttons** are 44 px high on touch screens, and there the text of fields is 16 px so that iOS doesn't zoom.
- **The field** is 86 px high, or 102 px in QA where it is narrower than 305 px. `USUAL_HEIGHT` in `packages/ui/src/lib/previous-page.ts` has the first number too, and so does `packages/demo-page/src/plugins.ts`, so change the three. That file also has the height of the field of every other plugin on the demo page, which changes with the field.
- **A field with a list**, as in `centra-picker`, is one box: the button that opens the modal, and the rows under it, inside the same border. A row has its handle, the item and the button that removes it, on the same margins as what the button above has. The number of its position has no room there.
- **Rows** are at least 56 px high with a 40 px picture. **Cards** are at least 148 px wide, or 132 px on a phone.
- **Modal corners** are 8 px, and are Storyblok's. The plugin rounds its two lower ones to 7 px, because the dialog has a border of 1 px and doesn't cut what is in it. Only what floats has a shadow: the modal, menus, notices and the item that is dragged.
- **Focus** looks the same on a button and on a form field, and is never a shadow, which Windows' high contrast hides. There, what is selected has the system's highlight or an outline. Where a list or tabs that scroll would cut the outline, it is inside. The title of a pane has it with no space between, because there is text right under it.
- **What can be touched** is at least 44 px in both directions on a touch screen.
- **One primary button** per screen. In the modal it is "Done".
- **Tabs that don't fit** scroll sideways, and fade at the end that has more. The fade follows the scroll, so it isn't motion.
- **The cursor** is a hand on what can be pressed, an open hand on what can be dragged, which closes while it moves, a cross on the image of a look, where a press makes a point, and an arrow on what is disabled.

## Motion

Motion explains a change and nothing else. Only `transform` and `opacity` move.

| What | Duration | Curve |
|---|---|---|
| A dropped item settles | 220 ms | `cubic-bezier(0.25, 1, 0.5, 1)` |
| The others make room | 260 ms | the same |
| The sheet of a point comes from below, and the image moves up above it | 220 ms | the same |
| In the store of the demo page, what changes its place | 260 ms | the same |
| There, a new item fades in | 220 ms | `ease-out` |
| On the demo page, the sheet of a modal comes, or changes its height | 460 ms | `cubic-bezier(0.32, 0.72, 0, 1)` |
| It goes away | 320 ms | the same |
| From one tab to the other | 320 ms | the same |
| A mark in the store, from 6 px under its place and at 95% | 260 ms | `cubic-bezier(0.25, 1, 0.5, 1)` |
| Hover and press | 150 ms | `ease-out` |

- A dragged item follows the pointer without delay. With a finger, a handle drags as soon as it moves. A card has to be held first, because moving over it scrolls. Escape cancels the drag and leaves the modal open. Storyblok's SDK would close it, so `mount` in `packages/ui` hides from it every Escape that was already used.
- A reset, an undo and a typed position move the products as a drag does.
- Opening a bundle and changing the view are instant.
- Storyblok fades its dialog in, in 300 ms. The plugin adds no motion of its own to it.
- The sheet follows the finger without delay. From 0.5 px/ms it goes on in its direction, and over its end it gives less and less.
- The keyboard changes the tab at once, without the slide.
- With reduced motion, nothing slides: not the items, nor the sheet when it is let go, nor the tabs.

## States

- **Nothing jumps.** What arrives by itself takes the place of something with the same height. The field has the same height with and without an error, and its count stays in the same place: "Try again" is next to it, and not in the middle as in the picture, so that the error fits in two lines. Where the column is narrow, the QA mark goes under the text. The list has one line for its count, its progress and its error.
- **The rows of a field** are as high before their data as with it: 69 px for a product, which is a name of two lines, 93 px where its price goes under it, and 61 px for what has no picture. A row is higher only for the markets that don't sell a product and for what `show` adds.
- **Opening and closing the modal** loads the plugin again. The dialog is empty for about 0.2 s, and then all of the modal is there at once, with what the field already knew. On closing, the field's place is empty for as long, and it has its height from the start, because the page of the modal keeps it.
- **The exception to "Nothing jumps":** when the modal opens, the fields under ours move up by the height of our field, because Storyblok takes its frame away. It is seen for a moment behind the dialog while it fades in. They come back when the modal closes. A plugin can't avoid it.
- **Fresh data** doesn't change the open bundle, unless Centra no longer has it and it has no order. With an order it stays open, as a missing one. Without one it goes away, and the bundle that was open by default takes its place, or the first that can be ordered if that one is gone too. Where only one pane fits, the list is there instead. The focus goes there too if the open bundle had it.
- **Loading** has the shape of what is coming: rows or cards, in their sections. A loading row is as high as a product with a name of one line. Only a saved order says how many sections a bundle has before it is there, so without one it loads as a single section.
- **The version line** has room for the notice of a new version before it arrives: two lines where it is narrow.
- **Empty** says what belongs there and has a button for the next step.
- **A limit** that a selection breaks is an error in the button of its field, which still opens the modal: "Pick at least 2 products." or "Only 8 products are allowed. Remove 1." The selection is saved all the same. When the connection doesn't support the type of the selection, the button says only that, and the limit isn't announced either.
- **Old copies** of the option `save` are said in the field of `centra-picker`, in the place of "Open to change them or add more". The text has the colour of the text of a warning, `#645020`, and not the red of an error, because the selection still works. The field has no button for it: all of the box opens the modal, which updates them. The notice comes once every item has its data, and an error, a broken limit or a wrong option takes its place.
- **"Update"**, in the modal of `centra-picker`, says "Updating…" while it works, in the same room, and a second press does nothing. The line is there from the start when something is old, or when nobody knows it yet: "Checking for new data…". It then stays while something is picked, always as high, so the list under it doesn't move. What it says changes: that they are updated, an error with "Try again", which updates again, or "No new data in Centra." It goes away with the last item, and comes back with the "Undo" of that removal or with a new pick. When it wasn't there from the start, only fresh data, or a change from outside, can bring it, and then the list moves once. When "Update" goes away with the focus, the title of the selection gets it. The update has no "Undo", and closing the modal before the end updates nothing.
- **Error** says what happened and who can fix it, and has "Try again", unless only a new option or other saved data can correct it. What was loaded stays on the screen, and the saved order isn't touched. When fresh data of the open bundle fails, the line over the list says it, because the bundle has no line of its own. It also says it when the changes of some ordered bundles can't be read. Their rows have no count, or keep the one from before, and "Try again" asks only for those bundles. The line over a list has no room for both, so there it says who can fix it, or has "Try again" when that can help.
- **A field that isn't saved** because of its errors says so once, under its list and in the place of the count: "Not saved until you fix the errors". Each error stays next to its row, and nothing moves. When a limit has changed and allows those texts, the same place has the button "Save the list".
- **A button that goes away** when it is pressed, such as "Try again" over a list, gives the focus to the one that does the same, or to what it brought.
- **Removing a product** with the keyboard gives the focus to the one that takes its place.
- **Removing and resetting** happen at once, with a notice that has "Undo" for 6 seconds. In `string-list`, a paste that makes new rows has one too: "3 texts added". Its "Undo" takes those rows away, and the text that was pasted into is as before. The notice also has to be there after the modal closes: [ADR 8](docs/adr/0008-the-modal-is-a-page-of-its-own.md) says how. When a notice goes away with the focus, the focus goes back at once to where it was before the notice, also while other notices stay. When the undo of a paste takes that row away, or disables the button that had the focus, the focus goes to the text that was pasted into. A press, or Tab, takes it out of a notice as out of anything else.
- **A field with a list and a modal** has a place for its notice under the list. It is there from the first removal until the field is loaded again, so what is below moves once.
- **A field without a modal** shows its notices over the version line, one at a time, so that they cover neither its list nor its button. When the newest goes away, the one before it is shown for the time it has left.
- **Missing** items keep their place, with the name that the story saved, as the option `save` of `centra-picker` can do, and otherwise with their ID as the name. Missing bundles have no place in Centra's list, so they are at its top.
- **A bundle with nothing to order,** fixed or missing, opens as any other and says why. The pictures are older, and there a fixed one can't be opened.
- **Order of the keyboard:** when the modal opens, the search has the focus. When it closes, the field has it. In Safari neither happens, because it doesn't give the focus to a new page that nobody has touched: it is on Storyblok's "×", and then on the first link or button of the editor. Opening a bundle takes the focus to its title, and Shift and Tab from there go back to its row. A product is picked up with space, moved with the arrows and dropped with space, and a screen reader hears its new position. The name of the handle ends with that position: after a drop the focus goes back to the handle, and VoiceOver reads it instead of the notice.

## Wording

- Sentence case, short sentences, and no "please".
- **Custom order** is the mark of a bundle that has an order, and **Centra's order** is the other one. "Ordered" reads as "bought".
- Use "New", "Missing in Centra", "Unplaced" and "QA" for the marks.
- A missing item adds: "It may be inactive, or outside the markets that the proxy allows." In a field with a list, the button says it once for all of them, and it has to fit in two lines: "2 missing, maybe inactive or outside the proxy’s markets." With a limit that is broken it says both, in the same two lines: "Pick 1 more. 2 missing, maybe inactive or not sold here."
- Old copies are "2 products have new data in Centra. Open to update." in the field of `centra-picker`, with the name of the type. With missing ones too, both are in the same two lines: "1 missing. 2 have new data. Open to update." The field of `centra-hotspots` has "Update" next to it, so there both end with "in Centra." The modal says "2 products have new data in Centra.", because "Update" is next to it and its header counts the missing ones. After "Update" it says "Updated. Publish the story to show it in the store.", until the selection changes or the modal closes. When there was nothing to write, the modal says "No new data in Centra."
- A button says what it does: "Remove order", "Reset to Centra's order", "Clear search and filters". On a phone held upright, where it is next to "Rows" and "Pictures", the second one says only "Reset". A screen reader hears the whole text at every width.
- A new major version adds this, and below 1.0.0 a new minor one too: "The store may need changes."
- Name the person who can fix a problem: "Ask your developer to check the option proxyUrl."
