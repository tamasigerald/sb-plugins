import { useSavedContent } from 'ui/hooks/use-saved-content'
import type { SavedItem, SavedProblem } from 'ui/lib/saved-items'
import { FIELD_NOTICE } from 'ui/lib/toast'
import { DEMO_LOOK } from './demo/look'
import {
  FORMAT,
  type Look,
  type LookImage,
  type Point,
  putPointsBack,
  readLook,
  readPoints,
  type SavedLook,
  type View,
  withImage,
} from './look'

type RemovedPoints = { points: Point[] }

const readRemoved = (value: unknown): RemovedPoints | undefined => {
  const points = readPoints(Object(value).points)
  return points && { points }
}

/** "2 points" */
export const pointsText = (count: number) =>
  `${count} ${count === 1 ? 'point' : 'points'}`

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
  const story = useSavedContent<
    Look | SavedProblem | null,
    Look,
    RemovedPoints
  >({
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
    noticeOf: ({ points }) => {
      const text = pointsText(points.length)
      return {
        id: 'points',
        text: `${text} removed`,
        undone: `${text} ${points.length === 1 ? 'is' : 'are'} back`,
        classNames: isInModal ? undefined : FIELD_NOTICE,
      }
    },
    putBack: (now, { points }) =>
      now && typeof now === 'object' ? putPointsBack(now, points) : undefined,
  })

  return {
    /** `null` before the first image. */
    saved: story.saved,
    hasNotices: story.hasNotices,
    /** The first image makes the look. Removing its points can be undone. */
    setImage: (image: LookImage, points: 'keep' | 'remove') => {
      const now = story.latest()
      if (typeof now === 'string') return
      if (!now) {
        story.save({ view: view ?? 'list', image, products: [], points: [] })
        return
      }
      const next = withImage(now, image, points)
      if (points === 'keep') story.save(next)
      else story.remove(next, { points: now.points })
    },
  }
}
