import { createPortal } from 'react-dom'
import { Picture } from 'ui/components/picture'
import type { Drop } from './use-stage-drop'

/** From the place of the drop. */
const GAP = 14
/** With less room than this, it is on the other side. */
const WIDTH = 200
const HEIGHT = 72

const textOf = ({ target, from }: Drop) => {
  if ('place' in target) return 'New point'
  const number = target.index + 1
  if (target.isIn) return `Already in point ${number}`
  return from === undefined
    ? `Add to point ${number}`
    : `Move to point ${number}`
}

/** What is dragged over the image, and what a drop does with it. */
export function DropLabel({ drop, picture }: { drop: Drop; picture?: string }) {
  const { x, y } = drop.at
  const left =
    x + GAP + WIDTH > window.innerWidth
      ? `calc(${x - GAP}px - 100%)`
      : `${x + GAP}px`
  const top = y - GAP < HEIGHT ? `${y + GAP}px` : `calc(${y - GAP}px - 100%)`
  // The pane of the image can be moved up, and what is fixed would move with it.
  return createPortal(
    <div
      aria-hidden
      data-slot="drop-label"
      className="pointer-events-none fixed top-0 left-0 z-50 flex items-center gap-2 whitespace-nowrap rounded-lg bg-background p-1 pr-3 font-medium text-foreground text-xs tabular-nums shadow-lift dark:outline dark:outline-border"
      style={{ transform: `translate(${left}, ${top})` }}
    >
      <Picture
        src={picture}
        className="size-9"
      />
      {textOf(drop)}
    </div>,
    document.body,
  )
}
