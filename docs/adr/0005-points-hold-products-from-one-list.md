# A look has one list of products, and its points refer to it

A look saves each of its products once, in `products`. A point saves its position and the IDs of its products in their own order, because one point can stand for a whole outfit or for everything on a table. The same product can be in several points. A store asks Centra for `products` once, and uses the points only to place and order them.

```json
{
  "format": 1,
  "view": "points",
  "image": { "id": 9, "filename": "…" },
  "products": [{ "id": 101 }, { "id": 102 }, { "id": 103 }],
  "points": [
    { "x": 24.5, "y": 61, "products": [102, 101] },
    { "x": 70, "y": 40, "products": [101] }
  ]
}
```

The order of `products` is the order of the list view. A product that is in no point, such as 103, is shown there only.

The editor chooses the image inside the plugin, because a plugin isn't told when another field changes and the points would be left in the wrong place. The editor also chooses the view, unless the installer fixes it.

## Considered options

- **One product per point.** Simpler to save and to show, but an outfit would need a pile of points on the same person.
- **Products saved only inside the points.** A store would have to collect them and remove duplicates, and a product without a point would have no place.
- **Points with a name, such as "Dining table".** Storyblok translates the whole field, so each language would have its own copy of the points. A name can be added later without a new format.

## Consequences

- Every ID in a point is also in `products`. The plugin keeps it true: adding to a point adds to the list, and removing from the list removes from the points.
- Stores read this JSON directly, so a change to it means that each one changes its code.
