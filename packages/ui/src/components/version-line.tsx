import { cn } from 'cn'
import type * as React from 'react'
import type { NewVersion } from '#lib/new-version'

type Props = Omit<React.ComponentProps<'p'>, 'children'> & {
  version: string
  /** From `useNewVersion`. It arrives later, in room that is already there. */
  newVersion?: NewVersion
}

/** The last line of a modal, or of the field of a plugin without one. */
function VersionLine({ version, newVersion, className, ...props }: Props) {
  return (
    <p
      data-slot="version-line"
      className={cn(
        'flex h-8 items-center gap-x-3 text-muted-foreground text-xs tabular-nums',
        className,
      )}
      {...props}
    >
      <span>v{version}</span>
      {newVersion && (
        <span>
          <a
            href={newVersion.link}
            target="_blank"
            rel="noreferrer"
          >
            New version: v{newVersion.version}
          </a>
          {newVersion.mayNeedChanges && (
            <span> The store may need changes.</span>
          )}
        </span>
      )}
    </p>
  )
}

export { VersionLine }
