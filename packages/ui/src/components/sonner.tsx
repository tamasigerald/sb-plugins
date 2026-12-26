import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

/**
 * Sonner takes the focus back whenever it leaves the notices, also from what the
 * editor has just pressed or reached with Tab. So Sonner never hears that they
 * have it, and it is given back here, only from a notice that goes away.
 */
function returnFocus(notices: HTMLElement) {
  let before: EventTarget | null = null
  const isInside = (target: EventTarget | null) =>
    notices.contains(target as Node | null)

  const giveBack = () => {
    const isGoing = document.activeElement?.closest('[data-removed=true]')
    if (isGoing && before instanceof HTMLElement)
      before.focus({ preventScroll: true })
  }
  const enter = (event: FocusEvent) => {
    event.stopPropagation()
    if (!isInside(event.relatedTarget)) before = event.relatedTarget ?? before
    giveBack()
  }
  const leave = (event: FocusEvent) => {
    // When the editor goes to another window, it comes back to the same notice.
    if (document.hasFocus() && !isInside(event.relatedTarget)) before = null
  }
  const observer = new MutationObserver(giveBack)

  notices.addEventListener('focusin', enter)
  notices.addEventListener('focusout', leave)
  observer.observe(notices, {
    subtree: true,
    attributeFilter: ['data-removed'],
  })
  return () => {
    notices.removeEventListener('focusin', enter)
    notices.removeEventListener('focusout', leave)
    observer.disconnect()
  }
}

/** Notices, most of them with Undo, stay for 6 seconds. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      ref={returnFocus}
      // The colours below change with the theme by themselves.
      theme="light"
      className="toaster group font-sans!"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: (
          <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />
        ),
      }}
      style={
        {
          '--normal-bg': 'var(--sb-white)',
          '--normal-text': 'var(--sb-ink)',
          '--normal-border': 'var(--sb-grey-200)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      toastOptions={{
        duration: 6000,
        classNames: {
          // The size and the corners of a `Button`.
          actionButton: 'h-8! rounded-lg! px-4! pointer-coarse:h-11!',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
