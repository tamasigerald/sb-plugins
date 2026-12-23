import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import type * as React from 'react'

const alertVariants = cva(
  "relative grid w-full gap-0.5 rounded-lg px-4 py-3 text-left text-xs has-data-[slot=alert-action]:grid-cols-[1fr_auto] has-[>svg]:has-data-[slot=alert-action]:grid-cols-[auto_1fr_auto] has-[>svg]:grid-cols-[auto_1fr] gap-x-3 *:[svg:not([class*='size-'])]:size-5 *:[svg]:row-span-2",
  {
    variants: {
      variant: {
        info: 'bg-alert-info text-alert-info-ink *:[svg]:text-info',
        success: 'bg-alert-success text-alert-success-ink *:[svg]:text-success',
        warning: 'bg-alert-warning text-alert-warning-ink *:[svg]:text-warning',
        error: 'bg-alert-error text-alert-error-ink *:[svg]:text-destructive',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
)

/** A notice that is there from the start. One that appears later goes inside a live region. */
function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-title"
      className={cn('font-medium text-sm', className)}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-description"
      className={cn('text-pretty', className)}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-action"
      className={cn(
        'col-end-[-1] row-span-2 row-start-1 self-center',
        className,
      )}
      {...props}
    />
  )
}

export { Alert, AlertAction, AlertDescription, AlertTitle }
