import { useSavedContent } from 'ui/hooks/use-saved-content'
import { leavePlace } from 'ui/lib/previous-page'
import type { SavedItem, SavedProblem } from 'ui/lib/saved-items'
import { FIELD_NOTICE } from 'ui/lib/toast'
import { DEMO_LOOK } from './demo/look'
import {
  addToLook,
  addToPoint,
  FORMAT,
  isSamePlace,
  type Look,
  type LookImage,
  makePoint,
  movePoint,
  moveToPoint,
  orderLook,
  orderPoint,
  type Place,
  readLook,
  removeFromLook,
  removeFromPoint,
  removePoint,
  type SavedLook,
  toPlace,
  type View,
  withImage,
} from './look'
import {
  pointToRemove,
  productToRemove,
  putBack,
  type Removed,
  readRemoved,
  wholeOf,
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
    const { x, y } = one.point
    const text = `Point ${one.number}`
    return {
      id: `point/${x}/${y}`,
      text: `${text} removed`,
      undone: `${text} is back`,
    }
  }
  const { id, name, number, to, from } = one
  if (!number) {
    return { id, text: `${name} removed`, undone: `${name} is back` }
  }
  return {
    id: `${id}/${from[0]?.x}/${from[0]?.y}`,
    text: to
      ? `${name} moved to point ${to.number}`
      : `${name} removed from point ${number}`,
    undone: `${name} is back in point ${number}`,
  }
}

const readDemo = (content: unknown) => readLook(content) ?? DEMO_LOOK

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
  const story = useSavedContent<Look | SavedProblem | null, Look, Removed>({
    content,
    read: isDemo ? readDemo : readLook,
    language,
    setContent: (next) => setContent({ format: FORMAT, ...next }),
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
    putBack: (now, one) =>
      now && typeof now === 'object' ? putBack(now, one) : undefined,
  })

  /** Before the first image, or when it can't be read, nothing can be changed. */
  const change = (next: (now: Look) => Look) => {
    const now = story.latest()
    if (now && typeof now === 'object') story.save(next(now))
  }
  const remove = (
    next: (now: Look) => Look,
    what: (now: Look, whole: Look) => Removed,
  ) => {
    const now = story.latest()
    if (!now || typeof now !== 'object') return
    story.remove(next(now), what(now, wholeOf(now, story.removed())))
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
      const next = withImage(now, image, points)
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
    makePoint: (place: Place, id: number) =>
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
    moveToPoint: (from: number, id: number, name: string, to: number | Place) =>
      remove(
        (now) => moveToPoint(now, from, id, to),
        (now, whole) => {
          const next = moveToPoint(now, from, id, to)
          const place =
            typeof to === 'number' ? (now.points[to] ?? to) : toPlace(to)
          const at = next.points.findLastIndex(
            (point) => typeof place === 'object' && isSamePlace(point, place),
          )
          const { x = 0, y = 0 } = next.points[at] ?? {}
          return productToRemove(now, whole, id, name, {
            point: from,
            to: { x, y, number: at + 1 },
          })
        },
      ),
  }
}
