import { GlobeIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '#components/badge'
import { useDemo } from './demo-context'

export function NewMark() {
  return <Badge variant="info">New</Badge>
}

export function MissingMark() {
  return (
    <Badge variant="warning">
      <TriangleAlertIcon aria-hidden />
      Missing in Centra
    </Badge>
  )
}

export function MissingReason() {
  return 'It may be inactive, or outside the markets that the proxy allows.'
}

export function QaMark() {
  return useDemo().states.qa ? <Badge variant="qa">QA</Badge> : null
}

export function NotSoldIn({ markets }: { markets?: string[] }) {
  if (!markets) return null
  return (
    // A block, so that Safari separates it from the name when it reads a button.
    <span className="block">
      <span className="flex items-center gap-1 text-info-ink text-xs">
        <GlobeIcon
          aria-hidden
          className="size-3 shrink-0"
        />
        Not sold in {markets.join(' and ')}
      </span>
    </span>
  )
}
