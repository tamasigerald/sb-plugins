import { QaMark } from 'ui/components/marks'
import { ModalFrame } from 'ui/components/modal-frame'
import { VersionLine } from 'ui/components/version-line'
import type { NewVersion } from 'ui/lib/new-version'

type Props = {
  isQa: boolean
  version: string
  newVersion?: NewVersion
  onClose: () => void
}

/** The list of bundles and the open one go inside. */
export function Modal({ isQa, version, newVersion, onClose }: Props) {
  return (
    <ModalFrame
      title="Bundle orders"
      mark={isQa && <QaMark />}
      onClose={onClose}
      footer={
        <VersionLine
          version={version}
          newVersion={newVersion}
        />
      }
    >
      <p className="grid flex-1 place-items-center p-6 text-center text-muted-foreground">
        The bundles will be here.
      </p>
    </ModalFrame>
  )
}
