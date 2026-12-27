import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { QaMark } from 'ui/components/marks'
import { ModalFrame } from 'ui/components/modal-frame'
import { EmptyState } from 'ui/components/states'
import { VersionLine } from 'ui/components/version-line'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import type { NewVersion } from 'ui/lib/new-version'
import type { AskProxy } from 'ui/lib/proxy'
import { canTryAgain, STOPPED } from 'ui/lib/proxy'
import { Editor, type EditorHandle, type LookChanges } from './editor'
import type { KeyedLook } from './look'
import { LookPicker, type Catalogue as Read } from './look-picker'
import { numbersOf } from './look-rows'
import type { Options } from './options'
import { type OpenPoint, useOpenPoint } from './use-open-point'

type Catalogue = Read &
  Pick<
    ReturnType<typeof useCatalogue>,
    'failure' | 'find' | 'problem' | 'retry'
  >

type LookProps = {
  ask: AskProxy
  catalogue: Catalogue
  options: Pick<Options, 'show' | 'priceList' | 'max' | 'view'>
  look: KeyedLook
  changes: LookChanges
  /** From `useOpenedAt`. */
  openedAt: number
}

type Props = Omit<LookProps, 'ask' | 'look'> & {
  /** None when there is a problem. */
  ask?: AskProxy
  /** Nothing, before an image is chosen. */
  look: KeyedLook | null
  /** What only an option or the saved data can correct. */
  problem?: string
  isQa: boolean
  version: string
  newVersion?: NewVersion
  onClose: () => void
}

/** What the picker is open for. */
type Target = 'look' | 'point'

export function Modal({
  ask,
  look,
  problem,
  isQa,
  version,
  newVersion,
  onClose,
  ...props
}: Props) {
  /** Without it, the editor is shown. */
  const [picking, setPicking] = useState<{ title: string; close: () => void }>()
  return (
    <ModalFrame
      title={picking?.title ?? 'Edit look'}
      mark={isQa && <QaMark />}
      onClose={picking?.close ?? onClose}
      footer={
        <VersionLine
          version={version}
          newVersion={newVersion}
        />
      }
    >
      {ask && look && !problem ? (
        <LookEditor
          ask={ask}
          look={look}
          onPicking={setPicking}
          {...props}
        />
      ) : (
        <EmptyState
          title={problem ? 'The look can’t be shown' : 'There is no image yet'}
          className="flex-1"
        >
          {problem ??
            'Close this, and choose an image in the field. Then link it to its products here.'}
        </EmptyState>
      )}
    </ModalFrame>
  )
}

const titleOf = (
  target: Target,
  { points }: KeyedLook,
  { index }: OpenPoint,
) =>
  target === 'look'
    ? 'Add products'
    : `Add to point ${(index ?? points.length) + 1}`

function LookEditor({
  ask,
  look,
  catalogue,
  options,
  changes,
  openedAt,
  onPicking,
}: LookProps & {
  onPicking: (now?: { title: string; close: () => void }) => void
}) {
  const [target, setTarget] = useState<Target>()
  const editor = useRef<EditorHandle>(null)
  const opener = useRef<HTMLElement>(null)
  const opened = useOpenPoint(look.points)
  const { failure } = catalogue

  const rows = look.products.map((saved) => ({
    id: saved.id,
    saved,
    item: catalogue.find(saved.id),
    in: numbersOf(saved.id, look.points),
  }))

  const close = () => setTarget(undefined)
  // An undo can take the point away while the picker is open for it.
  if (target === 'point' && opened.index === undefined && !opened.draft) close()
  useLayoutEffect(() => {
    if (target || !opener.current) return
    // The empty state's button goes away with the first product, and the others
    // are disabled at the limit.
    opener.current.focus()
    if (document.activeElement !== opener.current) editor.current?.focus()
  }, [target])
  const pick = (target: Target) => {
    const { activeElement } = document
    opener.current = activeElement instanceof HTMLElement ? activeElement : null
    setTarget(target)
  }
  // A point that is made again while the picker is open can have another number.
  const title = target && titleOf(target, look, opened)
  const tellPicking = useEffectEvent(() =>
    onPicking(title === undefined ? undefined : { title, close }),
  )
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is told when the title changes
  useLayoutEffect(() => tellPicking(), [title])

  return (
    <div className="relative flex min-w-0 flex-1">
      <Editor
        ref={editor}
        look={look}
        opened={opened}
        rows={rows}
        changes={changes}
        openedAt={openedAt}
        isViewFixed={options.view !== undefined}
        max={options.max}
        hasPrice={options.priceList !== undefined}
        isLoading={catalogue.isLoading}
        problem={failure ? STOPPED[failure] : catalogue.problem}
        onRetry={failure && canTryAgain(failure) ? catalogue.retry : undefined}
        isCovered={target !== undefined}
        onPick={pick}
      />
      {target && (
        <LookPicker
          ask={ask}
          catalogue={catalogue}
          options={options}
          look={look}
          rows={rows}
          opened={target === 'point' ? opened : undefined}
          changes={changes}
          onClose={close}
        />
      )}
    </div>
  )
}
