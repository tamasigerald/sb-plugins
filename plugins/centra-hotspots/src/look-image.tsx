import { ImageOffIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import type { Point } from './look'
import type { ImageFile } from './use-image-file'

/** Of an image whose address doesn't say its size. */
const USUAL_RATIO = 4 / 3

const inWords = new Intl.ListFormat('en-GB')

type Props = {
  file: ImageFile
  /** For a screen reader. */
  label: string
  points: Point[]
  labelOf: (id: number) => string
}

/**
 * The image with its points. Its place has the proportions that its address says,
 * and never changes: an image with others is whole inside it.
 */
export function LookImage({ file, label, points, labelOf }: Props) {
  const { src, isLoaded, isBroken, expectedRatio = USUAL_RATIO } = file
  const ratio = file.ratio ?? expectedRatio
  return (
    <div
      data-slot="look-image"
      className="grid max-h-80 min-h-24 w-full place-items-center overflow-clip bg-muted [container-type:size]"
      style={{ aspectRatio: expectedRatio }}
    >
      <div
        className="relative"
        style={{ aspectRatio: ratio, width: `min(100cqw, 100cqh * ${ratio})` }}
      >
        {isBroken ? (
          <span
            role="img"
            aria-label={label}
            className="grid size-full place-items-center text-faint"
          >
            <ImageOffIcon className="size-6" />
          </span>
        ) : (
          <img
            // Another element, so that the old image isn't there until this one is.
            key={src}
            src={src}
            alt={label}
            decoding="async"
            draggable={false}
            onLoad={file.onLoad}
            onError={file.onError}
            // All of it at once, and not from its top as it arrives.
            className={cn('size-full', !isLoaded && 'opacity-0')}
          />
        )}
        {!isLoaded && !isBroken && (
          <span className="absolute inset-0 animate-pulse bg-secondary motion-reduce:animate-none" />
        )}
        {points.length > 0 && (
          <ul
            // biome-ignore lint/a11y/noRedundantRoles: Safari forgets that a list without bullets is one
            role="list"
            aria-label="Points"
          >
            {points.map(({ x, y, products }, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: a point has nothing else that says which one it is
                key={index}
                data-slot="point"
                className="-translate-1/2 absolute size-4 rounded-full border-2 border-white bg-primary outline-1 outline-black/40 forced-color-adjust-none"
                // Whole, also at the edge of the image.
                style={{
                  left: `clamp(10px, ${x}%, 100% - 10px)`,
                  top: `clamp(10px, ${y}%, 100% - 10px)`,
                }}
              >
                <span className="sr-only">
                  Point {index + 1}: {inWords.format(products.map(labelOf))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
