import { useSavedContent } from 'ui/hooks/use-saved-content'
import { leavePlace } from 'ui/lib/previous-page'
import type { SavedItem, SavedProblem } from 'ui/lib/saved-items'
import { FIELD_NOTICE } from 'ui/lib/toast'
import { DEMO_LOOK } from './demo/look'
import {
  addToLook,
  addToPoint,
  FORMAT,
  type KeyedLook,
  type Look,
  type LookImage,
  makePoint,
  movePoint,
  moveToPoint,
  type NewPlace,
  orderLook,
  orderPoint,
  type Place,
  readLook,
  removeFromLook,
  removeFromPoint,
  removePoint,
  type SavedLook,
  type View,
  withImage,
  withKeys,
  withoutKeys,
} from './look'
import {
  pointToRemove,
  productToRemove,
  putBack,
  type Removed,
  readRemoved,
  wholeOf,
  withKeysOf,
} from './removed'
import { pointsText } from './summary'

/** What was removed, and what a screen reader hears when it is back. */
const textsOf = (one: Removed) => {
  if ('points' in one) {
    const text = pointsText(one.points.length)
    return {
      id: 'points',
      text: `${text} removed`,
      undone: `${text} ${one.points.length === 1 ? 'is' : 'are'} back`,
    }
  }
  if ('point' in one) {
    const text = `Point ${one.number}`
    return {
      id: `point/${one.point.key}`,
      text: `${text} removed`,
      undone: `${text} is back`,
    }
  }
  const { id, name, number, to, from } = one
  if (!number) {
    return { id, text: `${name} removed`, undone: `${name} is back` }
  }
  return {
    id: `${id}/${from[0]?.key}`,
    text: to
      ? `${name} moved to point ${to.number}`
      : `${name} removed from point ${number}`,
    undone: `${name} is back in point ${number}`,
  }
}

/** Nothing before the first image, or what is wrong with what the story has. */
type Content = KeyedLook | SavedProblem | null

const isLook = (content: Content): content is KeyedLook =>
  content !== null && typeof content === 'object'
const mapLook = (
  content: ReturnType<typeof readLook>,
  change: (look: Look) => KeyedLook,
): Content =>
  content && typeof content === 'object' ? change(content) : content

const read = (content: unknown) => mapLook(readLook(content), withKeys)
const readDemo = (content: unknown) =>
  mapLook(readLook(content) ?? DEMO_LOOK, withKeys)

type Props = {
  /** What the story has. */
  content: unknown
  /** Each language of a story can have its own look. */
  language: string
  /** The one of the option, which takes the place of the editor's. */
  view?: View
  isDemo: boolean
  /** Whether its notices are in the modal, and not in the place that the field has. */
  isInModal: boolean
  setContent: (content: SavedLook) => Promise<unknown>
  /** The same products with the copies of now, for the option `save`. */
  withCopies: (products: SavedItem[]) => SavedItem[]
}

/** The look of the story, and each change to it. */
export const useLook = ({
  content,
  language,
  view,
  isDemo,
  isInModal,
  setContent,
  withCopies,
}: Props) => {
  const story = useSavedContent<Content, KeyedLook, Removed>({
    content,
    read: isDemo ? readDemo : read,
    language,
    toStory: (now) => (isLook(now) ? withoutKeys(now) : now),
    // An undo of the page before says with a key which point is which.
    resume: (now, before) =>
      mapLook(now, (look) => {
        const points = withKeysOf(look.points, Object(before).points)
        return withKeys({ ...look, points })
      }),
    setContent: (next) => setContent({ format: FORMAT, ...withoutKeys(next) }),
    beforeSave: (next) => ({
      ...next,
      view: view ?? next.view,
      products: withCopies(next.products),
    }),
    readRemoved,
    noticeOf: (one) => ({
      ...textsOf(one),
      classNames: isInModal ? undefined : FIELD_NOTICE,
    }),
    putBack: (now, one, removed) => {
      const next = isLook(now) ? putBack(now, one, removed) : undefined
      return next && withKeys(next)
    },
  })

  /** Before the first image, or when it can't be read, nothing can be changed. */
  const change = (next: (now: Look) => Look) => {
    const now = story.latest()
    if (isLook(now)) story.save(withKeys(next(now)))
  }
  const remove = (
    next: (now: Look) => Look,
    what: (now: KeyedLook, whole: Look, after: KeyedLook) => Removed,
  ) => {
    const now = story.latest()
    if (!isLook(now)) return
    const after = withKeys(next(now))
    story.remove(after, what(now, wholeOf(now, story.removed()), after))
    // "×" closes the modal without telling the plugin, however long ago it opened.
    if (isInModal) leavePlace('modal')
  }

  return {
    /** `null` before the first image. */
    saved: story.saved,
    hasNotices: story.hasNotices,
    /** The first image makes the look. Removing its points can be undone. */
    setImage: (image: LookImage, points: 'keep' | 'remove') => {
      const now = story.latest()
      if (typeof now === 'string') return
      if (!now) {
        story.save({ view: 'list', image, products: [], points: [] })
        return
      }
      const next = withKeys(withImage(now, image, points))
      if (points === 'keep') story.save(next)
      else story.remove(next, { points: now.points })
    },
    setView: (view: View) => change((now) => ({ ...now, view })),
    add: (id: number) => change((now) => addToLook(now, id)),
    /** From the look and from its points. */
    remove: (id: number, name: string) =>
      remove(
        (now) => removeFromLook(now, id),
        (now, whole) => productToRemove(now, whole, id, name),
      ),
    /** The IDs are all of the look, the missing ones too. */
    reorder: (ids: number[]) => change((now) => orderLook(now, ids)),
    /** At the end of the points. */
    makePoint: (place: NewPlace, id: number) =>
      change((now) => makePoint(now, place, id)),
    movePoint: (index: number, place: Place) =>
      change((now) => movePoint(now, index, place)),
    removePoint: (index: number) =>
      remove(
        (now) => removePoint(now, index),
        (now, whole) => pointToRemove(now, whole, index),
      ),
    addToPoint: (index: number, id: number) =>
      change((now) => addToPoint(now, index, id)),
    /** It stays in the look. */
    removeFromPoint: (index: number, id: number, name: string) =>
      remove(
        (now) => removeFromPoint(now, index, id),
        (now, whole) => productToRemove(now, whole, id, name, { point: index }),
      ),
    reorderPoint: (index: number, ids: number[]) =>
      change((now) => orderPoint(now, index, ids)),
    /** Dragged out of a point, to another one or to a new one. */
    moveToPoint: (
      from: number,
      id: number,
      name: string,
      to: number | NewPlace,
    ) =>
      remove(
        (now) => moveToPoint(now, from, id, to),
        (now, whole, { points }) => {
          // A new one is the last. The others can have another number now.
          const { key = 0 } =
            (typeof to === 'number' ? now.points[to] : points.at(-1)) ?? {}
          const number = points.findIndex((point) => point.key === key) + 1
          return productToRemove(now, whole, id, name, {
            point: from,
            to: { key, number },
          })
        },
      ),
  }
}
