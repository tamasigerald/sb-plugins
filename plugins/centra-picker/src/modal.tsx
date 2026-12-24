import { QaMark } from 'ui/components/marks'
import { ModalFrame } from 'ui/components/modal-frame'
import { VersionLine } from 'ui/components/version-line'
import type { NewVersion } from 'ui/lib/new-version'
import { FACTS, type ItemType } from './types'

type Props = {
  /** What can be picked. */
  offered: ItemType[]
  isQa: boolean
  version: string
  newVersion?: NewVersion
  onClose: () => void
}

/** The place of the picker, which is #13. */
export function Modal({ offered, isQa, version, newVersion, onClose }: Props) {
  const [only, ...others] = offered
  const many = only && others.length === 0 ? FACTS[only].many : 'items'
  return (
    <ModalFrame
      title={`Pick ${many}`}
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
        The picker will be here.
      </p>
    </ModalFrame>
  )
}
