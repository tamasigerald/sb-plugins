// What the story has now, and which modal is open. The editor of src/main.ts
// changes both, and the store of src/store/ follows them.
import { type DemoPlugin, PLUGINS, SITE } from './plugins.ts'

/** With the files of the page where it is open, such as a preview of it. */
const withFiles = ({ start }: DemoPlugin): unknown =>
  JSON.parse(JSON.stringify(start).replaceAll(SITE, location.origin))

const starts = new Map(PLUGINS.map((plugin) => [plugin.id, withFiles(plugin)]))
const values = new Map(starts)
const followers = new Set<() => void>()

/** The page's HTML says which one is open at the start, or that none is. */
let open =
  document.querySelector<HTMLElement>('.field[data-open]')?.dataset.plugin

const tell = () => {
  for (const changed of followers) changed()
}

/** Calls it after each change, until what it returns is called. */
export const follow = (changed: () => void) => {
  followers.add(changed)
  return () => {
    followers.delete(changed)
  }
}

/** What it had when the page opened. */
export const startOf = (id: string) => starts.get(id)

export const savedOf = (id: string) => values.get(id)

/** Says if it is another value: a plugin can also save the one that it has. */
export const saveValue = (id: string, value: unknown) => {
  const isOther = JSON.stringify(value) !== JSON.stringify(values.get(id))
  if (isOther) {
    values.set(id, value)
    tell()
  }
  return isOther
}

/** The plugin whose modal is open. */
export const openId = () => open

export const setOpenId = (id: string | undefined) => {
  open = id
  tell()
}
