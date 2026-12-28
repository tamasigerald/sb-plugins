# Save IDs, and other data only on request

The plugins save Centra's IDs, as numbers, and nothing else. In `centra-picker` and `centra-hotspots`, an installer can add `uri`, `name` or `productNumber` with the option `save`. Everything else is asked to Centra when it is shown, because a saved copy doesn't change when Centra does. The market, the language and the price list are never saved.

In `centra-picker`, a selection has a single type: products, categories, brands or collections.

```json
{ "format": 1, "type": "category", "items": [{ "id": 7, "uri": "women/shoes" }] }
```

## Considered options

- **Always save the URI.** A store can link to a category without asking Centra. But a URI can be changed and translated in Centra, and the saved link breaks.
- **Let the installer save any field.** Prices, stock and pictures would go out of date in a published page.
- **Mix types in one selection.** The store would need one request per type. A store that wants both uses two fields.
- **Include campaigns.** The Storefront API gives them no ID, only a URI.

## Consequences

- A store that turns `save` on accepts that the copy may be old. It is written again only when an editor changes the field or presses "Update", which is in the modal of `centra-picker` and in the field of `centra-hotspots`. Both fields tell when a copy is old, and never update it by themselves, so a story that nobody opens keeps its old copies.
- Adding a field to the list is cheap. Removing one breaks the stores that read it.
- Mixing types later needs a new format.
- The Checkout API returns IDs as text and the Storefront API as numbers. The documentation doesn't say that they match, but they did in a real store ([issue #16](https://github.com/tamasigerald/sb-plugins/issues/16)), so a store that changes API keeps what its editors chose.
