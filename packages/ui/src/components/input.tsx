import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'
import type * as React from 'react'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        'h-9 w-full min-w-0 text-ellipsis rounded-lg px-3 py-1 border border-input bg-background text-sm transition-[border-color,box-shadow] duration-150 outline-none not-disabled:hover:border-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-default disabled:bg-muted disabled:text-faint aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20 placeholder:text-muted-foreground pointer-coarse:h-11 pointer-coarse:text-base',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
