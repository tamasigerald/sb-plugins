import { Icon } from './icon.tsx'

// image-off
const MISSING =
  'm2 2 20 20M10.41 10.41a2 2 0 1 1-2.83-2.83M13.5 13.5 6 21M18 12l3 3M3.59 3.59A2 2 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59M21 15V5a2 2 0 0 0-2-2H9'

type Props = {
  url?: string
  /** Empty where the name is next to it. */
  alt?: string
}

export function Picture({ url, alt = '' }: Props) {
  if (url) {
    return (
      <img
        className="picture"
        src={url}
        alt={alt}
        width="96"
        height="96"
      />
    )
  }
  return (
    <span className="picture is-missing">
      <Icon path={MISSING} />
      {alt && <span className="unseen">{alt}</span>}
    </span>
  )
}
