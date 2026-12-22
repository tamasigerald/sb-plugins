# sb-plugins

## Installing and configuring tools

Every setup comes from the tool's **current official documentation**, read in the same session, because APIs and generators change faster than what a model remembers.

1. Read the documentation: Context7 first, then the tool's own site. For Centra go straight to https://centra.dev, since Context7 has very little of it. When a tool needs many pages, download them again to a temporary folder outside the repository.
2. Create the piece with the official generator when there is one. A field plugin starts from `npx @storyblok/field-plugin-cli@latest create`. Run it in a temporary folder and move the result to `plugins/`: it installs with npm, which fails on this repository's `workspace:` versions. Leave out its ESLint config and its `package-lock.json`.
3. Bring every dependency to its latest stable version. One that several packages use goes in the root `package.json` as a catalog entry. Generators pin old ones, so this is a commit of its own, and the generated tests pass before and after it.
4. When the latest version of one tool breaks another, use the newest one that works with both.

The pull request links the pages that were read, and gives the reason for each version that isn't the latest.

## Tests

The "Tests required" of an issue are the minimum. Code that handles a token, checks access or takes input from outside also has a test for each request that it must refuse.

## Agent skills

### Issue tracker

GitHub issues of `tamasigerald/sb-plugins`, handled with the `gh` CLI. External pull requests are not triaged as requests. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, each label named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the root, created when the first term or decision is settled. See `docs/agents/domain.md`.
