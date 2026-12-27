import { type SyntheticEvent, useState } from 'react'
import { ratioOf, sourcesOf } from './image-file'

type State = {
  filename: string
  /** Which of its sources is tried. After the last one, none can be loaded. */
  attempt: number
  isLoaded: boolean
  /** Of the file, which can have been replaced with one of another size. */
  ratio?: number
}

/** Loading an image, with what its place needs to know before it is there. */
export const useImageFile = (
  filename: string,
  onBroken: () => void,
  /** From `useOpenedAt`. */
  openedAt: number,
  widest?: number,
) => {
  const [stored, setStored] = useState<State>()
  const state =
    stored?.filename === filename
      ? stored
      : { filename, attempt: 0, isLoaded: false }
  const sources = sourcesOf(filename, openedAt, widest)
  const src = sources[state.attempt]
  return {
    src,
    isLoaded: state.isLoaded,
    isBroken: src === undefined,
    /** What the address says, or nothing. */
    expectedRatio: ratioOf(filename),
    ratio: state.ratio,
    onLoad: ({ currentTarget }: SyntheticEvent<HTMLImageElement>) => {
      const { naturalWidth, naturalHeight } = currentTarget
      const ratio = naturalWidth / naturalHeight || undefined
      setStored({ ...state, isLoaded: true, ratio })
    },
    onError: () => {
      const attempt = state.attempt + 1
      setStored({ ...state, attempt })
      if (attempt === sources.length) onBroken()
    },
  }
}

export type ImageFile = ReturnType<typeof useImageFile>
