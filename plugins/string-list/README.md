# string-list

A Storyblok field plugin where editors write a list of short texts, such as the selling points of a product, and put it in order.

![Three texts in the field, each with a handle and a button that removes it](docs/field.png)

- **Enter** adds a row below, and **Backspace** in an empty row removes it.
- **Pasting several lines** makes one row for each line.
- **Ordering** works with the mouse, a finger or the keyboard: space picks a row up, the arrows move it, and space drops it.
- **Removing** a text can be undone for 6 seconds.

It asks no server for its texts, and needs no Centra.

## Install it

1. Download `index.js` and `field-plugin.config.json` from the latest `string-list` [release](https://github.com/tamasigerald/sb-plugins/releases) into an empty folder.
2. Choose your own name for the plugin, such as `acme-string-list`. [A name is unique across every Storyblok account](https://www.storyblok.com/docs/plugins/field-plugins), so `string-list` works for one account only.
3. In that folder, deploy it. The command asks for a [personal access token](https://app.storyblok.com/#/me/account?tab=token):

   ```shell
   npx @storyblok/field-plugin-cli@latest deploy --name acme-string-list --output index.js
   ```

   When it asks where to deploy the plugin, choose **My Plugins**. The next step is only for that place: with **Partner Portal** or **Organization**, follow [Storyblok's steps for them](https://www.storyblok.com/docs/plugins/field-plugins), which end in an install link for each space.

4. In Storyblok, open **My account → My plugins** and select the plugin. In **Settings & Details → Assigned Spaces**, choose your spaces. Then press **Save**, which stores them, and **Publish**, which [applies the change to those spaces](https://www.storyblok.com/docs/plugins/field-plugins).
5. Use the plugin as the type of a field in a block's schema.

## Options

They are written in the field's settings, in the block's schema, so each field can have its own.

| Option | Value | Without it |
|---|---|---|
| `maxRows` | The most texts in the list, from 1 to 10000 | No limit |
| `maxLength` | The most characters in a text, from 1 to 10000 | No limit |
| `blockSaving` | `on`, to save an empty value while a text is over a limit. **Only with "Required field" marked**: see below | `off`: the last list without errors stays saved |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

A wrong option is explained in the field. A wrong limit sets no limit, and a wrong `blockSaving` counts as `off`.

## What happens over a limit

The error is next to its row, and the field says that it isn't saved:

![A text that is 2 characters too long, a fourth one where 3 are allowed, and "Not saved until you fix the errors" under the list](docs/limits.png)

The editor's texts stay on the screen, and the whole list is saved once every error is fixed. Until then, `blockSaving` decides what the story has:

| `blockSaving` | What the story has | Saving the story |
|---|---|---|
| `off` | The last list without errors | Works, without the new changes |
| `on` | An empty value | Storyblok refuses to save or publish it, if **Required field** is marked |

- **`blockSaving` needs "Required field".** Mark it in the field's settings, in the block's schema. Storyblok's other setting, "Required field(s) (comma separated)", can stay empty. The plugin can't know whether its field is required. **If it isn't, a story that is saved with errors loses its list.**
- **What the editor sees:** "Saving failed. Some required items are missing", and under the field that it is required. Storyblok documents that [a required field can't be saved empty](https://www.storyblok.com/docs/concepts/fields), but not which value of a plugin counts as empty. This was seen in a real space on 2026-12-24, with a small test plugin that saves the same values.
- **Texts with errors are only on the screen.** If the plugin is loaded again before they are fixed, they are gone. With `off`, the last list without errors is there. With `on`, the field is empty.
- **A list that was already over a limit**, because the limit is newer, stays as it is until an editor changes one of its texts or their order.
- **Another version or language of the story** replaces texts with errors, because saving them there later would overwrite it.

## Read it in a store

```json
{ "format": 1, "texts": ["Free returns within 30 days", "Two-year warranty"] }
```

The texts are in the editor's order, without empty ones. A field that was never saved has no `texts`, and neither has one that `blockSaving` emptied:

```tsx
const texts = blok.selling_points?.texts ?? []

return (
  <ul>
    {texts.map((text, index) => (
      <li key={index}>{text}</li>
    ))}
  </ul>
)
```

They are plain texts, so escape them as any other. React and Vue already do.

## Best practices

| Use this plugin | Use Storyblok's blocks |
|---|---|
| Each item is one short text | An item has more: a link, an icon, a picture or a title |
| All of them look the same | Editors choose how each one looks |
| The list is a detail of a block | The list is a section of its own, or its items are used elsewhere |

- **Set both limits** to what your design has room for. Editors then see them while they write, and a new list over them is never saved.
- **Check the lists that you already have when you lower a limit.** They stay over it until an editor changes them, so cut them in the store if they would break your page.
- **Leave `blockSaving` off unless "Required field" is marked.** Use it when a story must not be saved with an unfinished list.
- **Start with blocks if the items may grow.** Going from texts to blocks later means converting every story.
- **Translate the whole field.** When it is translatable, each language has its own list, with its own order.
- **Two editors in the same story:** the second one to save gets Storyblok's [Content Conflict warning](https://www.storyblok.com/docs/manuals/content-authoring). **Copy Over** opens the version of the first editor in a new window, to add the changes there. **Overwrite** replaces the first editor's whole list, and the rest of their changes. Storyblok's Content Locking app avoids this, because it locks a story while someone edits it.

## Update it

Download the files of the new release, and run the same command with the same name. **Answer yes when it asks whether to publish a new version.** The default is no, which uploads the code and leaves your spaces on the old version. Below 1.0.0, a new minor version may need changes in the store, and after that only a new major one. The [changelog](https://github.com/tamasigerald/sb-plugins/releases) says which.

The last line of the field has the version. To tell a space admin about a new one, the plugin asks GitHub for the latest version, so **the admin's browser contacts GitHub**, at most once each time a story is opened. Other editors' browsers never do. Set `updates` to `off` to stop it.

Data that the plugin can't read, or that a newer version saved, is never touched, also with `blockSaving`. The field explains it.

## Development

```shell
bun run dev
```

Open the Sandbox URL that it prints. The options come from `field-plugin.config.json`.

| Where | What is there |
|---|---|
| `src/options.ts`, `src/saved-texts.ts` | What the installer writes and what the story has, both checked |
| `src/use-rows.ts` | The rows on the screen, and every change to them |
| `src/problems.ts` | The limits, and what their errors say |
| `src/plugin.tsx` | What is saved, with and without errors |

The tests run the plugin inside the SDK's test container. The ones that end in `.browser.test.tsx` need Google Chrome.

## Need help with Centra or Storyblok?

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. [Get in touch](https://tamasigerald.com/contact).
