# Security

## Report a problem

Report it in private, never in an issue or a pull request, which everyone can read:

1. Open this repository's [**Security and quality** tab](https://github.com/tamasigerald/sb-plugins/security).
2. Press **Report a vulnerability** and fill in the form.

Say which piece it is, such as `sb-centra-proxy` or `centra-bundles`, its version, and how to repeat the problem. Use invented data: leave out real tokens, store names and addresses of proxies.

The most serious problems are the ones that let someone:

- read a store's catalogue through the proxy without being an editor of its spaces,
- get a Centra or Storyblok token, or see one in an answer, an error or a log,
- run code in Storyblok's editor through a plugin.

If a token of yours was exposed, replace it in Centra or Storyblok first. The report can wait.

## Versions with fixes

Only the latest major version of each piece gets fixes. While a piece is below 1.0.0, that is its latest version. There is no promised response time.
