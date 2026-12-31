// What the store shows: the story as it is or, with "Before", one plugin's value
// from before the change. The plugins and their data never see it.
import { follow, savedOf } from './story.ts'

type Before = { id: string; value: unknown }

let before: Before | undefined
const followers = new Set<() => void>()

export const shownOf = (id: string) =>
  before?.id === id ? before.value : savedOf(id)

/** Without a value, the store shows the story again. */
export const showBefore = (next?: Before) => {
  if (before === next) return
  before = next
  for (const changed of followers) changed()
}

/** Calls it after each change of the story, and of what is shown of it. */
export const followShown = (changed: () => void) => {
  followers.add(changed)
  return follow(changed)
}
