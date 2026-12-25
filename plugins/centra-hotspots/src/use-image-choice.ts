import type { SelectAsset } from '@storyblok/field-plugin'
import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { SavedProblem } from 'ui/lib/saved-items'
import { type Look, type LookImage, toImage } from './look'

type Props = {
  selectAsset: SelectAsset
  /** What the field has. */
  look: Look | SavedProblem | null
  /** Of the story, because each language can have its own look. */
  language: string
  setImage: (image: LookImage, points: 'keep' | 'remove') => void
}

/** What a choice did, once the page shows it. */
type Outcome = 'added' | 'changed' | 'asked' | 'refused' | 'nothing'

/**
 * Choosing an image in Storyblok's asset selector. When the look has points,
 * nothing is saved until the editor says what to do with them.
 */
export const useImageChoice = ({
  selectAsset,
  look,
  language,
  setImage,
}: Props) => {
  const [asked, setAsked] = useState<LookImage>()
  const [isRefused, setIsRefused] = useState(false)
  const hasPoints =
    typeof look === 'object' && look !== null && look.points.length > 0
  const [shownLanguage, setShownLanguage] = useState(language)
  const isOtherLanguage = shownLanguage !== language
  if (isOtherLanguage) {
    setShownLanguage(language)
    setIsRefused(false)
  }
  // Forgotten and not only hidden, or it would come back with an old image.
  if (asked && (isOtherLanguage || !hasPoints)) setAsked(undefined)

  /** What the field has by the time that the editor has chosen. */
  const now = useRef({ look, language })
  useLayoutEffect(() => {
    now.current = { look, language }
  }, [look, language])

  const take = (image: LookImage | undefined): Outcome => {
    const { look } = now.current
    if (now.current.language !== language || typeof look === 'string')
      return 'nothing'
    if (!image) {
      setIsRefused(true)
      return 'refused'
    }
    const { id, filename } = look?.image ?? {}
    if (id === image.id && filename === image.filename) return 'nothing'
    if (look && look.points.length > 0) {
      setAsked(image)
      return 'asked'
    }
    setImage(image, 'keep')
    return look ? 'changed' : 'added'
  }

  return {
    /** The new image, while the editor is asked about the points. */
    asked,
    /** What was chosen last isn't an image. */
    isRefused,
    /**
     * It never ends when the editor closes the selector without choosing, because
     * Storyblok doesn't say it. So nothing waits for it.
     */
    choose: async (): Promise<Outcome> => {
      setIsRefused(false)
      const image = toImage(await selectAsset())
      return flushSync(() => take(image))
    },
    /** Nothing takes the place of the points when the editor cancels. */
    answer: (points: 'keep' | 'remove' | 'cancel') =>
      flushSync(() => {
        if (asked && points !== 'cancel') setImage(asked, points)
        setAsked(undefined)
      }),
  }
}
