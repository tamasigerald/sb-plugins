# proxy-vercel

[`sb-centra-proxy`](https://github.com/tamasigerald/sb-plugins/tree/main/packages/sb-centra-proxy), ready to deploy to [Vercel](https://vercel.com) with one button and four variables. It is the proxy that the [Storyblok field plugins](https://github.com/tamasigerald/sb-plugins) for [Centra](https://centra.com) read the store through. It keeps Centra's token, and answers only to the editors of your Storyblok spaces.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ftamasigerald%2Fsb-plugins%2Ftree%2Fmain%2Fstarters%2Fproxy-vercel&project-name=proxy-vercel&repository-name=proxy-vercel&env=CENTRA_API%2CCENTRA_ENDPOINT%2CCENTRA_TOKEN%2CSTORYBLOK_SPACE_IDS&envDefaults=%7B%22CENTRA_API%22%3A%22storefront%22%7D&envDescription=Where%20the%20proxy%20reads%20the%20store%2C%20and%20which%20Storyblok%20spaces%20may%20use%20it.&envLink=https%3A%2F%2Fgithub.com%2Ftamasigerald%2Fsb-plugins%2Fblob%2Fmain%2Fstarters%2Fproxy-vercel%2FREADME.md%23the-four-variables)

## Deploy it

If your store runs on Next.js, you can [mount the proxy in it](#in-an-existing-nextjs-store) instead.

1. Find the [four values](#the-four-variables).
2. Press the button. Vercel copies this folder to a new repository of yours, asks for the four variables and deploys it. A store needs Vercel's Pro plan, because [its terms](https://vercel.com/legal/terms) keep the free one, Hobby, for personal or non-commercial use. To try the proxy, Hobby has all that it needs.
3. Open `/v1/health` in the domain of your new project, such as `https://acme-proxy.vercel.app/v1/health`. When it says `"ok":true`, the proxy can read the store. If not, `problems` names each variable that is missing or wrong. After you change one in Vercel, [redeploy](https://vercel.com/docs/deployments/managing-deployments#redeploy-a-project), because a deployment keeps the values that it started with.
4. [Make `CENTRA_TOKEN` a Secret](#make-centra_token-a-secret).
5. [Limit the requests of each IP address](#limit-the-requests-of-each-ip-address).
6. In Storyblok, write the domain in the option `proxyUrl` of the plugin's field, without `/v1`, such as `https://acme-proxy.vercel.app`. Take it from **Domains** in the project. The address of one deployment, which is longer, asks for a Vercel account, so a plugin can't use it.

## The four variables

| Variable | Value | Where to find it |
|---|---|---|
| `CENTRA_API` | `storefront`, or `checkout` if your store still uses the [Checkout API](https://centra.dev/legacy/checkout-api/), which is legacy | The button fills in `storefront` |
| `CENTRA_ENDPOINT` | The URL of that API, with `https://` | In Centra, in the settings of your store, open the plugin "Storefront API" and copy its **API endpoint**. [Centra's guide](https://centra.dev/storefront-api/plugin-setup) shows it, and says how to add the plugin when the store has none. The Checkout API's is like `https://example.centra.com/api/checkout` |
| `CENTRA_TOKEN` | The token for servers. Nobody else should see it | In the same plugin, **No-session mode token**. For the Checkout API, it is the shared secret of its plugin |
| `STORYBLOK_SPACE_IDS` | The spaces whose editors may use the proxy, separated by commas | In Storyblok, in each space, **Settings → Space → Space ID** |

## The optional variables

The button doesn't ask for them. Add the ones that you need in **Environment Variables**, in the project, and then redeploy. For `QA_CENTRA_TOKEN`, choose the type **Secret**.

| Variable | Value | Without it |
|---|---|---|
| `CENTRA_MARKETS` | The IDs of the markets whose products editors may see, separated by commas. Centra shows them in its list of markets | All of them |
| `CENTRA_LANGUAGE` | Code of the language of the names, such as `sv` | Centra's default |
| `QA_CENTRA_ENDPOINT`, `QA_CENTRA_TOKEN` | The endpoint and the token of Centra's QA. A field reads QA when its option `environment` is `qa` | A field that reads QA says that it isn't set up |

## Make `CENTRA_TOKEN` a Secret

The button saves the four variables as Config, and the people of your Vercel team who have access to the project [can read their values](https://vercel.com/docs/environment-variables/sensitive-environment-variables). The value of a Secret can't be read after it is saved: only the proxy gets it. Change the type with [Vercel's CLI](https://vercel.com/docs/cli/env#type), in the folder of the project, after `vercel link`. It asks for the value, so have the token at hand:

```shell
vercel env update CENTRA_TOKEN --type secret
```

## Limit the requests of each IP address

Anyone can send requests to the proxy, and each one runs a function that your Vercel account pays for. The button can't create a rule that limits them, because `vercel.json` can't have one, so add it yourself once:

1. In the project, open **Firewall → Configure → + New Rule**. Name it "Requests of each IP address".
2. **If:** Request Path, Starts with, `/`.
3. **Then:** Rate Limit, Fixed Window, with a time window of 60 seconds, a request limit of 2,000 and the key IP. Leave the action **Too Many Requests (429)**.
4. Press **Save Rule**, then **Review Changes** and **Publish**. Without the last step the rule does nothing.

Or with [Vercel's CLI](https://vercel.com/docs/cli/firewall), in the folder of the project, after `vercel link`:

```shell
vercel firewall rules add "Requests of each IP address" \
  --condition '{"type":"path","op":"pre","value":"/"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 2000 \
  --rate-limit-keys ip \
  --yes
vercel firewall publish
```

**Why 2,000.** The editors of an office usually share one IP address. In a store with 10,000 products, an editor who opens every plugin and reloads its data in the same minute sends about 500 requests, and in one with 1,000 products about 150. If many editors work at once in a large store, use a higher number.

**What an editor sees over the limit.** The plugin says that no proxy answers, because the firewall's answer isn't one that a browser lets a plugin read. "Try again" works when the minute ends.

**Why the proxy's own limit isn't enough.** [It has one for each space](https://github.com/tamasigerald/sb-plugins/tree/main/packages/sb-centra-proxy#limit), and the two stop different things:

| Limit | Where | What it stops |
|---|---|---|
| Each space | In the proxy, always on | Too many requests to Centra from people who have a right token. A rule for each IP address can't see that they are of the same space |
| Each IP address | In Vercel's firewall, before the function runs | Requests without a right token. They are of no space, so the proxy can't count them for one, and refusing each of them still runs the function |

The rule works on every plan of Vercel. A project on Hobby can have [only one of this kind](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting#limits), which is enough here.

## Update it

Your repository is a copy, so it doesn't change when a new version comes out. The [changelog of the proxy](https://github.com/tamasigerald/sb-plugins/blob/main/packages/sb-centra-proxy/CHANGELOG.md) says what each version has. To install the latest compatible one, with [bun](https://bun.com):

```shell
bun update
bun run test
```

Commit `package.json` and `bun.lock` and push them. Vercel deploys the new version, with the variables that it already has.

Before 1.0.0, a version such as 0.2.0 breaks something, so `bun update` doesn't install it. Read its changelog, and then run `bun update --latest sb-centra-proxy`.

## In an existing Next.js store

You don't need this folder or another project. In the store:

1. Install the package: `npm install sb-centra-proxy`.
2. Create `app/api/centra/[...path]/route.ts`:

   ```ts
   import { createProxy } from 'sb-centra-proxy'

   const proxy = createProxy({ basePath: '/api/centra' })

   export { proxy as GET, proxy as OPTIONS }
   ```

3. Add the [four variables](#the-four-variables) to the store and deploy it.
4. Open `/api/centra/v1/health` in the store.
5. Write the address with that path in the option `proxyUrl`, such as `https://www.example.com/api/centra`.

If the store has `trailingSlash: true`, it needs [one more setting](https://github.com/tamasigerald/sb-plugins/tree/main/packages/sb-centra-proxy#readme). The limit for each IP address is needed here too. On Vercel it is the same rule, with `/api/centra` as the path.

## Good to know

- **Vercel runs the function in Washington, D.C.** unless you choose [another region](https://vercel.com/docs/functions/configuring-functions/region). The one nearest to your Centra makes the plugins faster.
- **It is one file,** `src/server.ts`. The routes, the errors and what the proxy remembers are in [its README](https://github.com/tamasigerald/sb-plugins/tree/main/packages/sb-centra-proxy#readme).

## Development

You need [bun](https://bun.com). Put the variables in a file `.env`, which git ignores, and run:

```shell
bun install
bun run dev
```

The proxy is at `http://localhost:3000`, and `/v1/health` works in the browser. A plugin inside Storyblok can't use that address, because Chrome blocks it: use the deployed one there.

`bun run test` and `bun run typecheck` check `src/`.
