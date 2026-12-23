import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'
import type * as React from 'react'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        'h-11.5 w-full min-w-0 text-ellipsis rounded-lg px-3 py-1 border border-input bg-background text-sm transition-[border-color] duration-150 not-disabled:hover:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:bg-muted disabled:text-faint aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive placeholder:text-muted-foreground pointer-coarse:text-base',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
