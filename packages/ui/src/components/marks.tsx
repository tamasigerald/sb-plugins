import { cn } from 'cn'
import { GlobeIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '#components/badge'

/** Added in Centra after the editor saved the order. */
function NewMark() {
  return <Badge variant="info">New</Badge>
}

/** Centra no longer returns it. Put a `MissingReason` near it. */
function MissingMark() {
  return (
    <Badge variant="warning">
      <TriangleAlertIcon aria-hidden />
      Missing in Centra
    </Badge>
  )
}

function MissingReason() {
  return 'It may be inactive, or outside the markets that the proxy allows.'
}

/** The plugin reads Centra's QA, and not production. */
function QaMark() {
  return <Badge variant="qa">QA</Badge>
}

const inWords = new Intl.ListFormat('en-GB')

type NotSoldInProps = {
  markets: string[]
  /** Of the text, to limit its lines. */
  className?: string
}

/** Information, not an error: the item can still be used. */
function NotSoldIn({ markets, className }: NotSoldInProps) {
  if (markets.length === 0) return null
  return (
    // A block, so that Safari separates it from the name when it reads a button.
    <span className="block">
      <span
        data-slot="not-sold-in"
        className="flex items-start gap-1 text-info-ink text-xs"
      >
        <GlobeIcon
          aria-hidden
          className="mt-0.5 size-3 shrink-0"
        />
        <span className={cn('text-pretty', className)}>
          Not sold in {inWords.format(markets)}
        </span>
      </span>
    </span>
  )
}

export { MissingMark, MissingReason, NewMark, NotSoldIn, QaMark }
