# The Checkout API is kept until Centra retires it

Centra says that it will support its legacy APIs "for the foreseeable future", without a date. We keep the Checkout API adapter until Centra announces one, and give at least 6 months' notice before a major version removes it. Until then it gets fixes. New features are made for the Storefront API, and reach the Checkout API only when they cost nothing more.

## Considered options

- **Our own end date.** Easier to plan, but it would push stores to migrate before Centra asks them to.
- **No promise.** A store on the Checkout API couldn't know whether installing a plugin is worth it.

## Consequences

- Some features are missing on the Checkout API, and the plugins hide them.
- Shortening the notice would leave stores that haven't migrated without a plugin.
