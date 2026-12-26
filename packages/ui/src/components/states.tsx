import { cn } from 'cn'
import type * as React from 'react'
import { Button } from '#components/button'

type EmptyStateProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  /** What isn't there: "This bundle has no products yet". */
  title: string
  /** The button for the next step. */
  action?: React.ReactNode
  /** What belongs here, and how it gets here. */
  children: React.ReactNode
}

/** Nothing to show, and what to do about it. */
function EmptyState({
  title,
  action,
  className,
  children,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col items-center gap-1 px-6 py-16 text-center short:py-4',
        className,
      )}
      {...props}
    >
      <p className="text-balance font-medium text-base">{title}</p>
      <p className="max-w-[44ch] text-pretty text-muted-foreground">
        {children}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

type ErrorStateProps = Omit<EmptyStateProps, 'action'> & {
  onRetry: () => void
}

/** What happened, and who can fix it when trying again isn't enough. */
function ErrorState({ onRetry, ...props }: ErrorStateProps) {
  return (
    <EmptyState
      data-slot="error-state"
      role="alert"
      action={
        <Button
          variant="outline"
          onClick={onRetry}
        >
          Try again
        </Button>
      }
      {...props}
    />
  )
}

export { EmptyState, ErrorState }
