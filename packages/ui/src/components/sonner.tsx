import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

/** Notices, most of them with Undo, stay for 6 seconds. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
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
          actionButton: 'pointer-coarse:h-11! pointer-coarse:px-4!',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
