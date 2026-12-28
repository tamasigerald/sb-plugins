# Decisions

The ones that are expensive to change have a record that explains why.

1. **Bundle order: where it is saved.** A list of bundles in one field, in whatever story the store chooses. One field for all of them is recommended. [ADR 1](0001-bundle-orders-are-a-list-in-any-story.md)
2. **Bundle order: when Centra changes.** New products go to the end of their section. Missing ones keep their place, and the store skips them. [ADR 2](0002-missing-products-keep-their-place.md)
3. **Picker: what is saved.** One type per selection, and only IDs. An installer can add the URI, the name or the product number. [ADR 3](0003-save-ids-and-other-data-only-on-request.md)
4. **Market, language and price list.** Editors see every market and are told where a product isn't sold. Names are in one language. Prices are hidden unless the installer chooses a price list. None of it is saved.
5. **Proxy: how many spaces.** One Centra and its QA for each proxy, and as many spaces as the store has. An option in the plugin chooses the environment. [ADR 4](0004-one-proxy-per-centra-with-qa-in-the-url.md)
6. **Proxy: caching.** Products and bundles can be 1 minute old, and categories, brands and collections 5. A button in the plugin asks for fresh data.
7. **Hotspots: what a point holds.** One or more products, in their own order. The image is chosen in the plugin, and the editor chooses between the list and the points. [ADR 5](0005-points-hold-products-from-one-list.md)
8. **Support.** Issues on GitHub, with no promised response time, and fixes for the latest major version only. Security problems are [reported in private](../../SECURITY.md). The Checkout API is kept until Centra retires it. [ADR 6](0006-checkout-api-until-centra-retires-it.md)
9. **Look.** shadcn on Tailwind 4, with the colours and measures of Storyblok's own theme. [ADR 7](0007-shadcn-with-storybloks-look.md)
10. **The modal.** Storyblok loads the plugin again when its modal opens or closes, so what both need is kept between the two pages. [ADR 8](0008-the-modal-is-a-page-of-its-own.md)
