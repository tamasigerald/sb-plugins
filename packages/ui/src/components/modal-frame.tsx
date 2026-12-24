import { cn } from 'cn'
import type * as React from 'react'
import { type RefObject, useEffect, useEffectEvent, useId, useRef } from 'react'
import { Button } from '#components/button'

type Props = Omit<React.ComponentProps<'main'>, 'title' | 'ref'> & {
  title: string
  /** Next to the title, such as `QaMark`. */
  mark?: React.ReactNode
  /** The last line: a `VersionLine`. */
  footer: React.ReactNode
  /** "Done" and Escape. */
  onClose: () => void
  /** What has the focus when the modal opens. On a touch screen it is the modal
   * itself, because the focus on a field would open the keyboard. */
  initialFocus?: RefObject<HTMLElement | null>
}

/**
 * On an iPhone, Storyblok's header covers the top of the modal: every browser
 * there cuts the modal to the area of the editor that scrolls, which starts
 * under the header. The plugin isn't told how much, or whether: its page has the
 * same size, and an `IntersectionObserver` says that all of it is seen. So it is
 * known by the browser, and by the editor, which gives its host in the URL.
 */
const isUnderHeader = () => {
  const host = new URLSearchParams(location.search).get('host')
  if (!host || host === 'plugin-sandbox.storyblok.com') return false
  return CSS.supports('-webkit-touch-callout', 'none')
}

/**
 * The most that the header covers on a phone, in the page of the modal, so that
 * nothing moves when the bars of the browser come and go. Storyblok's header
 * ends at 105 px. Its white frame is 80% of the screen without those bars, in
 * the middle of what they leave, with 32 px of padding: upright, with bars of 102 px,
 * the most that was measured, that covers 116 px less an eighth of this page. It
 * never covers more than 73 px, because the frame doesn't start above the screen.
 *
 * It isn't enough under a banner of Storyblok, such as the one of a trial, which
 * pushes the header down by its own height: one of 50 px can hide all of "Done".
 */
const BELOW_HEADER =
  '[@media(max-width:383px)_or_(max-height:383px)]:pt-[clamp(0px,116px-12.5dvh,73px)]'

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
        'modal-in @container flex h-dvh flex-col bg-background outline-none',
        isUnderHeader() && BELOW_HEADER,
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
      <footer className="shrink-0 border-t px-4">{footer}</footer>
    </main>
  )
}

export { ModalFrame }
