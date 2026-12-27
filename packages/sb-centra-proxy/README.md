# sb-centra-proxy

A read-only API between Storyblok field plugins and [Centra](https://centra.com). It holds Centra's token, so the plugins don't, and it answers only to the editors of the store's Storyblok spaces.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

It is one function that takes a `Request` and returns a `Response`.

**On Vercel**, the [starter](../../starters/proxy-vercel/README.md) deploys it with one button, and says where to find each setting. It is a [function](https://vercel.com/docs/functions/functions-api-reference#fetch-web-standard) that gets every path:

```ts
import { createProxy } from 'sb-centra-proxy'

export default { fetch: createProxy() }
```

**In an existing Next.js store**, in `app/api/centra/[...path]/route.ts`:

```ts
import { createProxy } from 'sb-centra-proxy'

const proxy = createProxy({ basePath: '/api/centra' })

export { proxy as GET, proxy as OPTIONS }
```

If the store has [`trailingSlash: true`](https://nextjs.org/docs/app/api-reference/config/next-config-js/trailingSlash), Next.js redirects every address without a slash at the end, and browsers don't follow a redirect of the `OPTIONS` request that they send first. The plugins can't reach the proxy until `next.config.js` also has [`skipTrailingSlashRedirect: true`](https://nextjs.org/docs/app/api-reference/config/next-config-js/skipTrailingSlashRedirect). That turns off the same redirects in the store's own pages. A store that can't do without them can still ask the proxy with a slash at the end, as in `/api/centra/v1/products/`.

## Settings

They are environment variables. `createProxy({ env })` takes them from another object.

| Variable | Value | Without it |
|---|---|---|
| `CENTRA_API` | `storefront`, or `checkout` for the [Checkout API](../sb-centra-client/README.md#the-checkout-api), which is legacy | Required |
| `CENTRA_ENDPOINT` | URL of the Centra API, with `https://` | Required |
| `CENTRA_TOKEN` | Server token of that API. For the Storefront API, one in [no-session mode](https://centra.dev/storefront-api/session/authorization#no-session-mode). For the Checkout API, its shared secret | Required |
| `STORYBLOK_SPACE_IDS` | The spaces whose editors may use the proxy, separated by commas | Required |
| `CENTRA_MARKETS` | The IDs of the markets whose products editors may see, separated by commas. Centra shows them in its list of markets | All of them |
| `CENTRA_LANGUAGE` | Code of the language of the names, such as `sv` | Centra's default |
| `QA_CENTRA_ENDPOINT`, `QA_CENTRA_TOKEN` | The same two values, for Centra's QA. The other variables are shared | `/qa/v1` answers `qa_not_set_up` |

**Open `/v1/health` after you set them.** It names each variable that is missing or wrong, never its value, and lists what the connection supports. It also asks Centra whether it accepts them, and whether the store has the markets and the language, once a minute at most. A market or a language that the store doesn't have is `wrong`. The routes still answer, without that market's products or with the names in Centra's default language. `problem` is `unconfirmed` when Centra's answer doesn't tell whether the variable is right: Centra fails, is busy or doesn't answer, or it refuses the query while `CENTRA_MARKETS` or `CENTRA_LANGUAGE` is set, or through the Checkout API, whose plugin can have a feature off. `/qa/v1/health` does the same for QA. Both are open to anyone, because you have no editor's token while you set the proxy up.

It can't tell that a market of the store isn't the one you meant, or that a space isn't yours.

A space in China works only if its ID has the [new long format](https://www.storyblok.com/mp/upcoming-update-to-the-id-format-of-spaces-and-entities). The short ones are the same numbers as in Europe, so they are checked there.

## Who may ask

Every route except the health needs the token that Storyblok gives the plugin in `data.token`:

```ts
const response = await fetch(`${proxyUrl}/v1/products?search=shirt`, {
  headers: { Authorization: `Bearer ${data.token}` },
})
```

The proxy asks Storyblok which space the token is of, and remembers a right one for 5 minutes and a refused one for 1 minute. The space's public token is refused, because stores show it in their pages. The preview token is accepted, so don't show it in a page.

## Routes

`/v1` reads production and `/qa/v1` reads QA. Everything is `GET`.

| Route | Answer | Remembered |
|---|---|---|
| `/v1/products` | A page of products, or the ones of `ids` | 1 minute |
| `/v1/bundles/{id}` | One bundle, with its sections and their products | 1 minute |
| `/v1/categories`, `/v1/brands`, `/v1/collections` | A page of them, or the ones of `ids` | 5 minutes |
| `/v1/health` | What is wrong in the settings, and what the connection supports | 1 minute |

The answers have the types `Page`, `Found`, `Bundle` and `Product` of [`sb-centra-client`](../sb-centra-client/src/catalogue.ts), and `Health` of this package.

| Parameter | Where | Value |
|---|---|---|
| `page`, `limit` | Every list | From 1, and up to 100 items in a page. 20 without `limit` |
| `ids` | Every list | Up to 100 IDs. It can't be used with a page, a search or a filter. The answer says which ones are `missing` |
| `search` | Products | Up to 200 characters |
| `categories`, `brands`, `collections` | Products | Up to 100 IDs each. A product must match every filter, with any of its IDs |
| `include` | Products, bundles | Any of `brand`, `collection`, `category` |
| `attributes` | Products, bundles | Up to 20 names of custom attributes. Only those that the store [exposes in Centra](https://centra.dev/storefront-api/catalog/custom-attributes#setup) are returned. The Checkout API doesn't support them |
| `priceList` | Products, bundles | The ID of the price list whose price is read |
| `fresh` | All of them, except the health | `true` asks Centra again, and remembers the new answer |

Lists of values are separated by commas. Any other parameter or value is an error, and nothing of it reaches Centra.

Answers are remembered in the proxy's memory, 500 at most, so two instances of the proxy can have different ones. No browser or CDN may store them.

## Limit

Each space can send Centra 1,000 requests a minute, or 4,000 through the Checkout API, and as many in QA. All its editors share them, because a token isn't one person. After that the proxy answers `too_many_requests` until the minute ends, and asks Centra nothing.

- **What counts** is each request that the proxy sends to Centra: also with `fresh=true`, and also when Centra fails. Those of `/v1/health` don't count, because it has no space and its answer is remembered for a minute. An answer that is remembered doesn't count and still arrives over the limit, and requests that arrive together for the same thing share one reading, unless they ask for fresh data.
- **One answer can take many requests.** Through the Storefront API it is almost always one. Through the Checkout API it is one or more, and with `CENTRA_MARKETS` [some lists read every product](../sb-centra-client/README.md#the-checkout-api), 100 at a time: with several markets and 10,000 products, each page of products takes about 100 requests. An answer that reaches the limit halfway is `too_many_requests` too.
- **It is approximate.** Each instance of the proxy has its own count in its memory, so with several instances a space can ask for more. It isn't a setting.
- **It isn't for tokens that the proxy doesn't know.** It checks each new one with Storyblok, and a limit on them would be shared by everyone, so an attacker could keep the editors out. Put a limit for each IP address in front of the proxy, in its hosting. In a Next.js store, that is the work of the store's hosting.

## Errors

The body is `{ "error": { "code", "message" } }`, with the type `ErrorBody`. The message is in English and is for developers.

| Status | `code` | What happened |
|---|---|---|
| 400 | `unknown_parameter` | The route doesn't have one of the parameters |
| 400 | `invalid_parameter` | `parameter` has a wrong value |
| 401 | `no_token` | The token is empty. Storyblok sends none when the space has no preview token |
| 401 | `access_denied` | The token is wrong, expired, public or of another space |
| 404 | `unknown_route` | There is no such path |
| 404 | `bundle_not_found` | Centra doesn't return it, or it isn't a bundle |
| 405 | `method_not_allowed` | It wasn't a `GET` |
| 429 | `too_many_requests` | The space reached its [limit](#limit). It can ask again in `retryAfter` seconds, which are also in the header `Retry-After` |
| 500 | `misconfigured` | A variable is missing or wrong. See `/v1/health` |
| 500 | `unexpected` | The proxy failed |
| 501 | `qa_not_set_up` | The proxy has no variables for QA |
| 501 | `unsupported` | The Centra API can't return `features`, or can't apply `filters` in this store. See [Filters](../sb-centra-client/README.md#filters) |
| 502 | `centra_unreachable`, `centra_unauthorized`, `centra_refused`, `centra_unexpected` | Centra failed, as in the [errors of the client](../sb-centra-client/README.md#errors) |
| 503 | `centra_busy` | Centra asks to wait `retryAfter` seconds |
| 503 | `storyblok_unavailable` | The token couldn't be checked |

The proxy writes no logs. An error never has a token, or any text from Centra, Storyblok or the request. One of Centra has a `traceId` for its support when there is one.

## Development

Put a QA store's settings in the root `.env`, as `AGENTS.md` says, with the ID of your Storyblok space in `STORYBLOK_SPACE_IDS`. Then run the proxy at `http://localhost:3010`:

```shell
bun run dev
```

Its `/v1` and its `/qa/v1` both read that QA store. A plugin inside Storyblok can't ask a local proxy: Chrome [blocks the request without asking](https://wicg.github.io/local-network-access/), because Storyblok doesn't pass the permission for the local network on to the plugin's frame. There the proxy needs an address with `https://`.

The tests ask the function as a plugin does, with an invented Storyblok and the invented store of `sb-centra-client`. They and the types use the client's source, so only `build` needs it built.
