import { useMemo } from 'react'
import { useSavedContent } from 'ui/hooks/use-saved-content'
import { leavePlace } from 'ui/lib/previous-page'
import type { SavedItem, SavedProblem, Selection } from 'ui/lib/saved-items'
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
  withKeysOf,
  withoutKeys,
} from './look'
import {
  numbersNow,
  putBack,
  type Removed,
  readRemoved,
  readWhole,
  shownOf,
  takenOf,
  type Whole,
  wholeOf,
  withChange,
} from './removed'
import { pointsText } from './summary'

/** What was removed, and what a screen reader hears when it is back. */
const textsOf = (one: Removed) => {
  const { name, point, to, points } = one
  if (points) {
    return {
      text: `${pointsText(points)} removed`,
      undone: (now: Whole) => {
        const back = numbersNow(now, one).length
        return `${pointsText(back)} ${back === 1 ? 'is' : 'are'} back`
      },
    }
  }
  if (!name) {
    return {
      text: `Point ${point} removed`,
      undone: (now: Whole) => `Point ${numbersNow(now, one)[0]} is back`,
    }
  }
  if (!point)
    return { text: `${name} removed`, undone: () => `${name} is back` }
  return {
    text: to
      ? `${name} moved to point ${to}`
      : `${name} removed from point ${point}`,
    undone: (now: Whole) =>
      `${name} is back in point ${numbersNow(now, one)[0]}`,
  }
}

/** Nothing before the first image, or what is wrong with what the story has. */
type Content = Whole | SavedProblem | null

const isLook = (content: Content): content is Whole =>
  content !== null && typeof content === 'object'
/** The products that the editor sees, without what an undo can bring back. */
const selectionOf = (content: Content): Required<Selection> | undefined =>
  isLook(content)
    ? { type: 'product', items: shownOf(content).products }
    : undefined
const toWhole = (content: ReturnType<typeof readLook>): Content =>
  content && typeof content === 'object' ? wholeOf(content) : content
const read = (content: unknown) => toWhole(readLook(content))
const readDemo = (content: unknown) => toWhole(readLook(content) ?? DEMO_LOOK)

const toStory = (now: Content) =>
  isLook(now) ? withoutKeys(shownOf(now)) : now

/**
 * The look of the story with what was known of it. When the story has another
 * one, only its points that are the same are known.
 */
const resume = (now: Content, before: unknown): Content => {
  const known = isLook(now) && readWhole(now, before)
  if (!known) return now
  const isSame = JSON.stringify(toStory(known)) === JSON.stringify(toStory(now))
  return isSame
    ? known
    : wholeOf(withKeysOf(shownOf(now), shownOf(known).points))
}

/**
 * Where the card of a point is a sheet, which is `CARD_BESIDE` in the editor, one
 * notice is shown at a time, because the sheet has room for one under its button.
 */
const MODAL_NOTICE = { toast: 'max-[960px]:data-[front=false]:invisible' }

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
  const story = useSavedContent<Content, Whole, Removed>({
    content,
    read: isDemo ? readDemo : read,
    language,
    toStory,
    resume,
    setContent: (next) =>
      setContent({ format: FORMAT, ...withoutKeys(shownOf(next)) }),
    beforeSave: (next) => ({
      ...next,
      view: view ?? next.view,
      products: withCopies(next.products),
    }),
    readRemoved,
    noticeOf: (one, now) => {
      const { text, undone } = textsOf(one)
      return {
        id: one.gone ?? one.out[0] ?? 0,
        text,
        undone: isLook(now) ? undone(now) : '',
        classNames: isInModal ? MODAL_NOTICE : FIELD_NOTICE,
      }
    },
    putBack: (now, one, removed) =>
      isLook(now) ? putBack(now, one, removed) : undefined,
  })

  /** Before the first image, or when it can't be read, nothing can be changed. */
  const change = (next: (now: Look) => Look) => {
    const now = story.latest()
    if (isLook(now)) story.save(withChange(now, next))
  }
  const remove = (
    next: (now: Look) => Look,
    /** For its notice. */
    tell: (now: KeyedLook, after: KeyedLook) => Omit<Removed, 'out' | 'gone'>,
  ) => {
    const now = story.latest()
    if (!isLook(now)) return
    const after = withChange(now, next)
    story.remove(after, {
      ...takenOf(now, after),
      ...tell(shownOf(now), shownOf(after)),
    })
    // "×" closes the modal without telling the plugin, however long ago it opened.
    if (isInModal) leavePlace('modal')
  }
  const saved = useMemo(
    () => (isLook(story.saved) ? shownOf(story.saved) : story.saved),
    [story.saved],
  )

  const selection = useMemo(() => selectionOf(story.saved), [story.saved])
  /** The IDs that it is given are the ones of the look. */
  const writeCopies = (products: SavedItem[]) => {
    const now = story.latest()
    if (!isLook(now)) return undefined
    return story.saveAsIs(withChange(now, (look) => ({ ...look, products })))
  }

  return {
    /** `null` before the first image. */
    saved,
    /** For `useSavedCopies`. */
    copies: {
      content: story.saved,
      selection,
      latest: () => selectionOf(story.latest()),
      writeCopies: ({ items }: Required<Selection>) => writeCopies(items),
    },
    hasNotices: story.hasNotices,
    /** The first image makes the look. Removing its points can be undone. */
    setImage: (image: LookImage, points: 'keep' | 'remove') => {
      const now = story.latest()
      if (now === null) {
        const look: Look = { view: 'list', image, products: [], points: [] }
        story.save(wholeOf(look))
        return
      }
      const next = (look: Look) => withImage(look, image, points)
      if (points === 'keep') change(next)
      else remove(next, (look) => ({ points: look.points.length }))
    },
    setView: (view: View) => change((now) => ({ ...now, view })),
    add: (id: number) => change((now) => addToLook(now, id)),
    /** From the look and from its points. */
    remove: (id: number, name: string) =>
      remove(
        (now) => removeFromLook(now, id),
        () => ({ name }),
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
        () => ({ point: index + 1 }),
      ),
    addToPoint: (index: number, id: number) =>
      change((now) => addToPoint(now, index, id)),
    /** It stays in the look. */
    removeFromPoint: (index: number, id: number, name: string) =>
      remove(
        (now) => removeFromPoint(now, index, id),
        () => ({ name, point: index + 1 }),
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
        (now, { points }) => {
          // A new one is the last. The others can have another number now.
          const { key } =
            (typeof to === 'number' ? now.points[to] : points.at(-1)) ?? {}
          const number = points.findIndex((point) => point.key === key) + 1
          return { name, point: from + 1, to: number }
        },
      ),
  }
}
