# sb-centra-client

Reads the catalogue of a store that runs on [Centra](https://centra.com): products, bundles, categories, brands and collections. It never writes. `sb-centra-proxy` uses it, and it can be used alone on a server.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

```ts
import { createStorefrontCatalogue } from 'sb-centra-client'

const catalogue = createStorefrontCatalogue({
  endpoint: process.env.CENTRA_ENDPOINT!,
  token: process.env.CENTRA_TOKEN!,
})

const { items, lastPage } = await catalogue.products({ search: 'shirt', brand: true })
const { items: saved, missing } = await catalogue.productsById([102, 101])
const bundle = await catalogue.bundle(501)
```

**Never use it in a browser.** The token is the Storefront API's one in [no-session mode](https://centra.dev/storefront-api/session/authorization#no-session-mode), which can read every market, and Centra only allows it on a server. The Checkout API's shared secret can read every market too, and is only for a server.

A store that is still on the Checkout API uses `createCheckoutCatalogue`, which has the same methods and returns the same. See [The Checkout API](#the-checkout-api).

## Settings

| Setting | Value | Without it |
|---|---|---|
| `endpoint` | URL of the API, with `https://` | Required |
| `token` | The Storefront API's token in no-session mode, or the Checkout API's shared secret | Required |
| `markets` | The IDs of the markets that can be read | All of them |
| `language` | Code of the language of the names of products and categories, such as `sv` | Centra's default |
| `onRequest` | A function that is called before each request to Centra, to count them. If it throws, the request isn't sent and the method fails with that error | Nothing is called |

## What it returns

The types in [`src/catalogue.ts`](src/catalogue.ts) describe every method and field. Good to know:

- **Lists come in pages** of 20 items, or of up to 100 with `limit`. Products are the newest first, and the rest are by name. A page after the last one is empty, with the right `lastPage` and `total`.
- **By ID, items come in the order you asked for**, and `missing` has the IDs that Centra didn't return. An item can be missing because it is inactive or outside `markets`, and it may come back. With `markets`, a brand is missing when none of its products can be read.
- **A product has more data only if you ask for it:** `brand`, `collection`, `category`, `attributes` with their names, and `priceList` with an ID.
- **The price is the one of the price list, before any campaign,** because each market can have its own campaigns.
- **The products of a bundle come from the bundle.** One in Preview is there, but not in the list of products.
- **`supports` says what the API can do,** so you can hide the rest.
- **A filter may not work in every store.** See [Filters](#filters).
- **A market or a language that the store doesn't have isn't an error.** Nothing of that market is returned, and the names are in Centra's default language. `unknownSettings` says whether `markets` or `language` has one.
- **There is no cache.** A change in Centra can take about a minute to be returned.

## Filters

`products` can filter by `categories`, `brands` and `collections`. A product has to match every filter, with any of its IDs. An ID that the store doesn't have matches nothing, and isn't an error.

When Centra can't apply a filter, `products` gives an `unsupported` error. The token and the query are right, so asking again doesn't help. Read the products without that filter, or turn it on in the settings of the store's API plugin.

In the Storefront API, each filter works only when it is on in those settings. Centra ignores one that is off, and returns every product as if it matched, so the adapter checks what Centra says that it applied. To turn one on, open Centra's Stores settings, then the plugin of the API, and choose it in [Product filter fields](https://centra.dev/storefront-api/plugin-setup#filter-fields). Centra's guide names only custom attributes there, but the brand filter is in that list too.

In the Checkout API, Centra says that [the plugin's settings define filters](https://centra.dev/legacy/checkout-api/#functionality), brands among them. A real store refused `brands` until it was on in those settings.

## The Checkout API

```ts
import { createCheckoutCatalogue } from 'sb-centra-client'

const catalogue = createCheckoutCatalogue({
  endpoint: 'https://example.centra.com/api/checkout',
  token: process.env.CENTRA_TOKEN!, // The shared secret of the API's plugin
})
```

It is one of Centra's [legacy APIs](https://centra.dev/legacy/), kept until Centra retires it ([ADR 6](../../docs/adr/0006-checkout-api-until-centra-retires-it.md)). These are the differences:

- **It has no custom attributes.** `supports.attributes` is `false`, and `attributes` is an empty list. Centra mixes them with the product's own fields, and gives a choice without the text that a person reads.
- **A filter that Centra doesn't know is `unsupported`.** Centra refuses a field that it doesn't know, so a filter that it accepts was applied. A real store refused `brands` until the plugin's settings had it on. See [Filters](#filters).
- **An ID or a language that the store doesn't have needs one more request.** Centra refuses the whole request because of a language that it doesn't have, and also because of a category or a collection when that filter isn't on in the plugin's settings. The adapter asks again without it, so the answer is the same as with the Storefront API. With both an ID and the language, that is two more requests.
- **With `markets`, some lists are slow.** Centra takes one market or all of them, and gives no markets of a brand or of a collection. With several markets, `products` reads every product that matches the search and the filters. With any, brands and collections read every product, to keep the ones that are used.
- **With `markets`, a collection without products that can be read is left out.** The Storefront API can still give it, so a saved one can be `missing` only here.
- **A product of a bundle can have only its `id`,** with an empty name, when Centra puts it in a section and doesn't describe it. It is left out when `markets` is set, because its own aren't known.

## Errors

A failure of Centra is a `CatalogueError` with a `code`:

| `code` | What happened |
|---|---|
| `unreachable` | Centra didn't answer in 10 seconds, or the endpoint is wrong |
| `unauthorized` | Centra didn't accept the token |
| `busy` | Centra asked to wait more than 10 seconds in all. `retryAfter` says how many are left. Shorter waits are done for you |
| `refused` | Centra didn't run the query. In the Storefront API, the usual reason is a token in session mode. In the Checkout API, the usual reason is a feature that the store's plugin has off, and not the shared secret |
| `unsupported` | Centra can't filter the store's products by something. `filters` says what: `categories`, `brands` or `collections`. See [Filters](#filters) |
| `unexpected` | Centra failed, or the endpoint isn't its API |

An error never has the token, or any text from Centra, which could repeat it. It has a `traceId` for Centra's support, unless Centra answered, but without something that was asked for.

An ID, a page or a limit that can't exist is a `RangeError`, and nothing is sent.

## Development

After you change `src/storefront/queries.ts`, run this. It needs no token:

```shell
bun run generate
```

It writes two things: `schema/storefront.graphql`, with only what the queries need of Centra's schema, and the types, with [GraphQL Code Generator](https://the-guild.dev/graphql/codegen).

If a query reads something new, `generate` says that it's missing from that file. Put a QA store's settings in the root `.env`, as `AGENTS.md` says, and run this. It also generates the types:

```shell
bun run schema
```

It reads Centra's full schema from the API ([introspection](https://graphql.org/learn/introspection/)) into `schema/storefront.full.graphql`, where you can look up what a query can ask for. Run it from time to time too: the diff shows what Centra changed in what the queries need, and a test fails if they read a field that is now deprecated.

| File in `schema/` | In the repository | What it has |
|---|---|---|
| `storefront.graphql` | Yes | The types, fields and arguments that the queries need. None of Centra's descriptions. `@needsMode` is ours, and says which mode of the token a field needs |
| `storefront.full.graphql` | No, git ignores it | All of Centra's schema, with its descriptions. Don't commit it: Centra gave no licence with it |

Neither is in the npm package.

The tests run the queries against the first file, with an invented store. `src/catalogue.test.ts` has what every adapter must do, and `adapter.test.ts` in the folder of each one, what only that API has.

The Checkout API has no schema to generate types from. `src/checkout/answers.ts` has the fields that are read, from [Centra's specification](https://demo-docs.centra.com/api/checkout/swagger).

To remove the Checkout API:

- **In this package,** delete `src/checkout` with its lines in `src/index.ts`, `test/checkout-server.ts` with its lines in `src/catalogue.test.ts`, and what this README says of it. Delete what only it uses in `src/send.ts` too: the `filters` that `fail` takes, and requests with GET or without a body. The Storefront API's adapter doesn't change.
- **In `sb-centra-proxy`,** delete `src/checkout.test.ts`, the API's tests in `src/limit.test.ts` with the import of `test/checkout-server.ts`, the API's lines in `src/index.ts`, and what the README and `src/health.ts` say of it. Delete `api` of `Connection` in `src/settings.ts` too, with the line that sets it: only the check in `src/health.ts` and the limit in `src/handler.ts` read it. The API's own limit in `src/limit.ts` goes too.
- **In the root `README.md`,** take it out of "How it fits together", with its diagram and the proxy's settings, and out of the decisions.
