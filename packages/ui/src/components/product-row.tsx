import { cn } from 'cn'
import type * as React from 'react'
import {
  MissingMark,
  MissingReason,
  NewMark,
  NotSoldIn,
} from '#components/marks'
import { Picture } from '#components/picture'
import { Skeleton } from '#components/skeleton'

type Props = React.ComponentProps<'div'> & {
  /** Of a missing product, only the ID is known: "Product 3987". */
  name: string
  /** What tells it apart from another one with the same name. */
  detail?: string
  picture?: string
  price?: string
  mark?: 'new' | 'missing'
  /** Not for what has no picture, such as a category. */
  hasPicture?: boolean
  /** Of a missing one. Without it, say it once for the whole list. */
  hasReason?: boolean
  notSoldIn?: string[]
  /** What else there is to say of it here, under its texts. */
  under?: React.ReactNode
  /** What can be done with it, at the end: such as a button that removes it. */
  children?: React.ReactNode
}

/** One product, alone or in a `SortableList`. */
function ProductRow({
  name,
  detail,
  picture,
  price,
  mark,
  notSoldIn = [],
  hasPicture = true,
  hasReason = true,
  under,
  className,
  children,
  ...props
}: Props) {
  const isMissing = mark === 'missing'
  const hasEnd = mark === 'new' || Boolean(price || children)
  return (
    <div
      data-slot="product-row"
      className={cn(
        // On a phone, Storyblok's modal has no room for the end next to the name.
        'grid min-w-0 flex-1 items-center gap-x-3 @max-xs:gap-x-1.5',
        hasPicture
          ? 'grid-cols-[auto_minmax(0,1fr)] @sm:grid-cols-[auto_minmax(0,1fr)_auto]'
          : 'grid-cols-[minmax(0,1fr)] @sm:grid-cols-[minmax(0,1fr)_auto]',
        className,
      )}
      {...props}
    >
      {hasPicture && (
        <Picture
          src={picture}
          // Without an end, a second row would only move the name up.
          className={cn(hasEnd && '@max-sm:row-span-2')}
        />
      )}
      <div className="min-w-0">
        <p className="line-clamp-2 [overflow-wrap:anywhere]">{name}</p>
        {isMissing && (
          <span className="my-1 flex @3xl:hidden @max-xs:*:px-1 @max-xs:[&_svg]:hidden">
            <MissingMark />
          </span>
        )}
        <p className="text-pretty text-muted-foreground text-xs tabular-nums [overflow-wrap:anywhere]">
          {isMissing && hasReason ? <MissingReason /> : detail}
        </p>
        <NotSoldIn markets={notSoldIn} />
        {under}
      </div>
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden @sm:flex-nowrap @max-sm:mt-1',
          hasPicture && '@max-sm:col-start-2',
          // The mark of a missing one is under the name there.
          !hasEnd && '@max-3xl:hidden',
        )}
      >
        {mark === 'new' && <NewMark />}
        {isMissing && (
          <span className="hidden @3xl:flex">
            <MissingMark />
          </span>
        )}
        {price && (
          <span className="whitespace-nowrap text-muted-foreground tabular-nums @sm:min-w-16 @sm:text-right">
            {price}
          </span>
        )}
        {children}
      </div>
    </div>
  )
}

type LoadingProps = {
  /** When it is already known, as the one that a story saved. */
  name?: string
  /** Of the name that isn't known, so that a list doesn't look like a table. */
  width?: number
  hasPicture?: boolean
  /** Whether its price will have a line of its own, where it is narrow. */
  hasPrice?: boolean
  under?: React.ReactNode
  className?: string
}

/** Where the picture and the lines of a `ProductRow` will be. */
function LoadingProduct({
  name,
  width = 160,
  hasPicture = true,
  hasPrice = false,
  under,
  className,
}: LoadingProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 items-center gap-x-3 @max-xs:gap-x-1.5',
        className,
      )}
    >
      {hasPicture && <Skeleton className="size-10 shrink-0" />}
      <div className="min-w-0 flex-1">
        {name ? (
          <p className="line-clamp-2 wrap-anywhere">{name}</p>
        ) : (
          <div className="flex h-5 items-center">
            <Skeleton
              className="h-3.5 max-w-4/5"
              style={{ width }}
            />
          </div>
        )}
        {hasPicture && (
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-1/2 max-w-24" />
          </div>
        )}
        {hasPrice && (
          <div className="mt-1 flex h-5 items-center @sm:hidden">
            <Skeleton className="h-3.5 w-16" />
          </div>
        )}
        {under}
      </div>
    </div>
  )
}

export { LoadingProduct, ProductRow }
