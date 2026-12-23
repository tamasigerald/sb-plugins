import { cn } from 'cn'
import { ImageOffIcon } from 'lucide-react'
import { useState } from 'react'

type Props = {
  /** Without it, or when it can't be loaded, there is an icon in its place. */
  src?: string
  className?: string
}

/** Decorative: the name is always next to it. */
function Picture({ src, className }: Props) {
  const [broken, setBroken] = useState<string>()
  return (
    <span
      aria-hidden
      data-slot="picture"
      className={cn(
        'relative block size-10 shrink-0 overflow-hidden rounded-md bg-muted outline-1 outline-black/10 -outline-offset-1',
        className,
      )}
    >
      {src && src !== broken ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(src)}
          className="size-full object-cover"
        />
      ) : (
        <span className="grid size-full place-items-center text-faint">
          <ImageOffIcon className="size-[min(1.25rem,50%)]" />
        </span>
      )}
    </span>
  )
}

export { Picture }
