# One proxy per Centra, with QA in the URL

A proxy serves one Centra and its QA copy to one or more Storyblok spaces. The plugin has two options, the proxy's URL and the environment, and builds the address from them: `/v1` for production and `/qa/v1` for QA. The store then deploys and updates a single proxy, and a store with only one space can still use QA.

## Considered options

- **Two proxies, one per environment.** It needs no new settings, but the store has two deployments to keep up to date.
- **The space decides the environment.** An editor could never read QA from the production space by mistake, but a store with one space couldn't use QA at all.
- **Several Centras in one proxy.** The settings and the URL would need a name for each one, for a case that few stores have.

## Consequences

- An option is part of the block's schema, so `qa` can reach production when a schema is copied between spaces. Without the option the plugin uses production, and with `qa` it always shows a QA mark.
- Each Centra creates its own IDs, so what is picked in QA may not exist in production.
- The names of the settings and the paths can't change without breaking every deployed proxy.
