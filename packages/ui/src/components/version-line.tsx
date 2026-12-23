import { cn } from 'cn'
import type * as React from 'react'
import type { NewVersion } from '#lib/new-version'

type Props = Omit<React.ComponentProps<'div'>, 'children'> & {
  version: string
  /** From `useNewVersion`. It arrives later, in room that is already there. */
  newVersion?: NewVersion
}

/** The last line of a modal, or of the field of a plugin without one. */
function VersionLine({ version, newVersion, className, ...props }: Props) {
  return (
    <div
      data-slot="version-line"
      className={cn(
        // Two lines of room where a notice needs them, also before it is there.
        'flex h-11 items-center justify-between gap-x-4 text-muted-foreground text-xs/4 tabular-nums @lg:h-8 @lg:justify-start pointer-coarse:h-11',
        className,
      )}
      {...props}
    >
      <span>v{version}</span>
      {newVersion && (
        <p className="flex flex-col items-end @lg:flex-row @lg:gap-x-1.5">
          <a
            href={newVersion.link}
            target="_blank"
            rel="noreferrer"
            className="relative rounded-sm font-medium text-primary-ink underline underline-offset-2 before:absolute before:-inset-y-1.5 before:right-0 before:-left-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:before:-inset-y-3.5"
          >
            New version: v{newVersion.version}
          </a>
          {newVersion.mayNeedChanges && (
            <span>The store may need changes.</span>
          )}
        </p>
      )}
    </div>
  )
}

export { VersionLine }
