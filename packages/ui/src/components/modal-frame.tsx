import { cn } from 'cn'
import type * as React from 'react'
import { type RefObject, useEffect, useEffectEvent, useId, useRef } from 'react'
import { Button } from '#components/button'

type Props = Omit<React.ComponentProps<'main'>, 'title' | 'ref'> & {
  title: string
  /** Next to the title, such as `QaMark`. */
  mark?: React.ReactNode
  /** The last line: a `VersionLine`. A modal lower than 240 px doesn't show it. */
  footer: React.ReactNode
  /** "Done" and Escape. */
  onClose: () => void
  /** What has the focus when the modal opens. On a touch screen it is the modal
   * itself, because the focus on a field would open the keyboard. */
  initialFocus?: RefObject<HTMLElement | null>
}

/**
 * Fills the page: in Storyblok, the page of the plugin is the modal. What is
 * inside scrolls by itself, and measures itself with container queries.
 */
function ModalFrame({
  title,
  mark,
  footer,
  onClose,
  initialFocus,
  className,
  children,
  ...props
}: Props) {
  const frame = useRef<HTMLElement>(null)
  const titleId = useId()

  useEffect(() => {
    const isTouch = matchMedia('(pointer: coarse)').matches
    const target = isTouch ? null : initialFocus?.current
    ;(target ?? frame.current)?.focus()
  }, [initialFocus])

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // A drag, a search and an open select take their own Escape.
    if (event.key === 'Escape' && !event.defaultPrevented) onClose()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return (
    <main
      ref={frame}
      data-slot="modal-frame"
      tabIndex={-1}
      aria-labelledby={titleId}
      className={cn(
        '@container flex h-dvh flex-col bg-background outline-none',
        className,
      )}
      {...props}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 pointer-coarse:h-14">
        <h1
          id={titleId}
          className="truncate font-medium text-base"
        >
          {title}
        </h1>
        {mark}
        <Button
          className="ml-auto"
          onClick={onClose}
        >
          Done
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">{children}</div>
      <footer className="low:hidden shrink-0 border-t px-4">{footer}</footer>
    </main>
  )
}

export { ModalFrame }
