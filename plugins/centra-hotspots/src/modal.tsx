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

/** The frame of the modal. What goes in it is #15. */
export function Modal({ isQa, version, newVersion, onClose }: Props) {
  return (
    <ModalFrame
      title="Edit look"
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
        The products and the points will be here.
      </p>
    </ModalFrame>
  )
}
