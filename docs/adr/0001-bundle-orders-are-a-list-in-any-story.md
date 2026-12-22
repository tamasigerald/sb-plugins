# Bundle orders are a list, in whatever story the store chooses

`centra-bundles` saves a list of bundles, each with its ID, its sections and the products of each section in order. The field can go in any story, and one field can hold one bundle or all of them. We recommend a single field in a story for the store's settings, because editors then see in one place which bundles have an order, and no bundle can have two.

```json
{ "format": 1, "bundles": [{ "id": 501, "sections": [{ "id": 12, "products": [102, 101] }] }] }
```

## Considered options

- **One field per bundle, holding only that bundle.** Each bundle is published and undone separately, and two editors only collide on the same one. But a store needs a story for every bundle, even those that exist only in Centra, and two stories can order the same bundle.
- **An object made for a single field with every bundle.** It works the same on the first day, but a store that wants to divide it later needs a new format.

## Consequences

- With one field, every bundle is published at the same time. Storyblok warns the second of two editors who save the same story.
- About 1,000 bundles of 3 sections with 30 products take 600 KB. Storyblok's limit is 5 MB per story.
- Moving from one field to several keeps the format. Each store has to create the stories, divide its data and read it from another place.
