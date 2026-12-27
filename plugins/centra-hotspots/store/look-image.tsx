import type { ReactNode } from 'react'
import type { Look } from './look'

/** Storyblok writes it in the address, as "/f/1001/1200x800/". Not for an SVG. */
const SIZE = /\/[fg]\/\d+\/([1-9]\d*)x([1-9]\d*)\//

type Props = {
  image: Look<unknown>['image']
  alt: string
  /** What goes on the image. */
  children: ReactNode
}

/** The image, which keeps its place while it loads, with what goes on it. */
export function LookImage({ image, alt, children }: Props) {
  const [, width, height] = SIZE.exec(image.filename) ?? []
  // A grid can stretch the outer box. The inner one is always as high as the image.
  return (
    <div>
      <div style={{ position: 'relative' }}>
        <img
          src={image.filename}
          width={width}
          height={height}
          alt={alt}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        {children}
      </div>
    </div>
  )
}
