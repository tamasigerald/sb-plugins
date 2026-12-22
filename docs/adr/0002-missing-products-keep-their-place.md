# Missing products keep their place in a bundle order

When Centra adds a product to a bundle, it goes to the end of its section. When a product is missing from Centra, the plugin keeps it in the saved order and marks it, and the store skips it. Only an editor removes it. A product can be missing for a week because it was deactivated, and deleting it would put it last when it comes back.

Only the products inside each section are ordered, and only in flexible bundles: a fixed bundle has one product per section. The sections keep Centra's order.

## Considered options

- **Remove missing products on the next save.** The saved data stays clean, but the editor's work is lost without a warning.

## Consequences

- The rule lives in the function that each store uses to apply the order. Changing it means that every store updates its code.
- A section that Centra replaces with a new one loses its order, because the order is saved by section ID.
