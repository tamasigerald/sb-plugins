# string-list

A Storyblok field plugin where editors write a list of short texts, such as the selling points of a product, and put it in order.

An independent project, not affiliated with or endorsed by Storyblok or Centra.

![Three texts in the field, each with a handle and a button that removes it](docs/field.png)

- **Enter** adds a row below, and **Backspace** in an empty row removes it.
- **Pasting several lines** makes one row for each line.
- **Ordering** works with the mouse, a finger or the keyboard: space picks a row up, the arrows move it, and space drops it.
- **Removing** a text can be undone for 6 seconds, and so can a paste of several lines.

It asks no server for its texts, and needs no Centra.

## Install it

1. Download `index.js` and `field-plugin.config.json` from the latest `string-list` [release](https://github.com/tamasigerald/sb-plugins/releases?q=string-list) into an empty folder.
2. Choose your own name for the plugin, such as `acme-string-list`. [A name is unique across every Storyblok account](https://www.storyblok.com/docs/plugins/field-plugins), so `string-list` works for one account only.
3. In that folder, deploy it:

   ```shell
   npx @storyblok/field-plugin-cli@latest deploy --name acme-string-list --output index.js
   ```

   The command asks for a [personal access token](https://app.storyblok.com/#/me/account?tab=token). When you create it, choose **Full user permission**, because [none of Storyblok's scopes](https://www.storyblok.com/docs/concepts/access-tokens#personal-access-token) is for field plugins. It opens every space that you own, so give it an expiration date.

   When it asks where to deploy the plugin, choose **My Plugins**. The next step is only for that place: with **Partner Portal** or **Organization**, follow [Storyblok's steps for them](https://www.storyblok.com/docs/plugins/field-plugins), which end in an install link for each space.

4. In Storyblok, open **My account → My plugins** and select the plugin. In **Settings & Details → Assigned Spaces**, choose your spaces. Then press **Save**, which stores them, and **Publish**, which [applies the change to those spaces](https://www.storyblok.com/docs/plugins/field-plugins).
5. In a block's schema, add a field, choose **Plugin** as its type and then your plugin in **Custom Type**.

## Options

They are written in the field's settings, in the block's schema, so each field can have its own.

| Option | Value | Without it |
|---|---|---|
| `maxRows` | The most texts in the list, from 1 to 10000 | No limit |
| `maxLength` | The most characters in a text, from 1 to 10000 | No limit |
| `blockSaving` | `on`, so that Storyblok can refuse to save a story while a text is over a limit. **It needs [two settings](#settings-for-blocksaving) of the field** | `off`: the story is saved with the last saved list |
| `updates` | `off`, to stop looking for new versions of the plugin | Space admins are told about them |

A wrong option is explained in the field. A wrong limit sets no limit, and a wrong `blockSaving` counts as `off`.

## What happens over a limit

The error is next to its row, and the field says that it isn't saved:

![A text that is 2 characters too long, a fourth one where 3 are allowed, and "Not saved until you fix the errors" under the list](docs/limits.png)

The editor's texts stay on the screen, and the whole list is saved once every error is fixed. Until then, `blockSaving` decides what the story has:

| `blockSaving` | What the story has | Saving the story |
|---|---|---|
| `off` | The last saved list | Works, without the new changes |
| `on` | A list without texts, and the editor's texts next to it, in `unsaved` | Storyblok refuses to save or publish it, with the two settings below |

**When an editor leaves the story, Storyblok asks only if it has unsaved changes.** With `off`, texts with errors aren't among them, so they can be lost without a question. With `on`, they are.

- **A text that gets too long while it is written** isn't cut. With `off`, the story goes back to the list from before that typing began in the row, or to the first one without errors if that list had some. Leaving the row, also for another field or window, ends that typing, and the story then keeps what the row had, unless the list had an error.
- **If the plugin is loaded again** before the errors are fixed, `on` shows the editor's texts again, with their errors. With `off` they are lost, and the last saved list is there. Storyblok loads it again when the editor opens another block and comes back.
- **If the page is refreshed or the story is closed** before the errors are fixed, the editor's texts are lost, also with `on` and its two settings. Storyblok refused to save them, so they are only in the open story. Refreshing was tried in a real space on 2026-12-24.
- **A list that was already over a limit**, because the limit is newer, stays as it is while nobody changes its texts or their order. After a change that leaves an error, `off` keeps the old list in the story until every error is fixed. With `on` and its two settings, that change empties the list in the open story, which can't be saved until every error is fixed. The store keeps the old list until then.
- **If a limit is raised** and allows texts that weren't saved, the field shows them with a button, "Save the list". Opening the story saves nothing by itself.
- **Another language of the story** shows its own list. **Another version** replaces texts that weren't saved, unless it has the same as the story had: then they stay, and are saved over it once they are fixed.

### Settings for `blockSaving`

Set both in the field's settings, in the block's schema:

1. Tick **Required field**.
2. Write `texts` in **Required field(s) (comma separated)**.

Together they make Storyblok refuse any list without texts, also one whose texts the editor removed. **Required field** alone doesn't: it refuses an empty field, but saves a list without texts. The two settings also work without `blockSaving`, for a list that needs at least one text.

**Without both settings, a story with errors can be saved, and the store gets an empty list.** The editor's texts stay in `unsaved`, and come back when the field is opened. The plugin can't know how its field is set.

Storyblok documents both settings, as [`required` and `required_fields`](https://www.storyblok.com/docs/api/management/components/the-component-schema-field-object), but not which values of a plugin they refuse. What is said here was seen in a real space on 2026-12-24: the two settings together with this plugin, and **Required field** alone with a small test plugin that saves the same values.

## Read it in a store

```json
{ "format": 1, "texts": ["Free returns within 30 days", "Two-year warranty"] }
```

The texts are in the editor's order, without empty ones. A field that was never saved has no `texts`. Read only `texts`. With `blockSaving`, a story can have `unsaved` too: the editor's whole list, also the texts without errors, kept there because something in it was over a limit. `texts` is empty then.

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
- **Check the lists that you already have when you lower a limit.** They stay over it until an editor fixes them, so cut them in the store if they would break your page. With `blockSaving`, the first change that leaves an error empties the list in the story, and it can't be saved until every error is fixed.
- **Turn `blockSaving` on together with its two settings**, when a story must not be saved with an unfinished list. Otherwise leave it off.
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
| `src/use-rows.ts` | The rows on the screen, every change to them, and what is saved, with and without errors |
| `src/problems.ts` | The limits, and what their errors say |
| `src/plugin.tsx` | The field with its options, the explanation of a wrong option or of saved data that can't be read, and the version line |

The tests run the plugin inside the SDK's test container. The ones that end in `.browser.test.tsx` need Google Chrome.

## Need help with Centra or Storyblok?

I'm Gerald Tamasi, a freelance frontend engineer. I build and maintain headless stores for brands and agencies. [Get in touch](https://tamasigerald.com/contact).
