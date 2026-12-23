import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'

const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-lg border border-transparent bg-clip-padding font-medium text-sm transition-[background-color,border-color,color,transform] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97] disabled:scale-100 disabled:cursor-default motion-reduce:active:scale-100 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground not-disabled:hover:bg-primary-dark disabled:bg-muted disabled:text-faint',
        outline:
          'border-border bg-background not-disabled:hover:bg-accent disabled:bg-muted disabled:text-faint aria-expanded:bg-accent',
        secondary:
          'bg-secondary text-secondary-foreground not-disabled:hover:bg-[color-mix(in_oklch,var(--sb-grey-100),var(--sb-ink)_8%)] disabled:text-faint',
        ghost:
          'not-disabled:hover:bg-muted disabled:text-faint aria-expanded:bg-muted',
        destructive:
          'bg-destructive-fill text-primary-foreground not-disabled:hover:bg-[color-mix(in_oklch,var(--sb-red-fill),black_15%)] disabled:bg-muted disabled:text-faint',
        link: 'text-primary-ink underline-offset-4 not-disabled:hover:underline disabled:text-faint',
      },
      size: {
        default: 'h-8 gap-1.5 px-4 pointer-coarse:h-11',
        sm: 'h-7 gap-1 px-2.5 text-xs pointer-coarse:h-11',
        icon: 'size-8 pointer-coarse:size-11',
        // As high as a form field, to stand next to one.
        'icon-field': 'size-11.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button }
