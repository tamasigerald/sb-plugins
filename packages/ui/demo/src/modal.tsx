import { useRef, useState } from 'react'
import { QaMark } from '#components/marks'
import { ModalFrame } from '#components/modal-frame'
import { VersionLine } from '#components/version-line'
import { cn } from '#lib/utils'
import { BundlePane, type View } from './bundle-pane'
import { bundles, isFixed } from './data'
import { useDemo } from './demo-context'
import { ListPane } from './list-pane'
import { useBundleList } from './use-bundle-list'

export function Modal() {
  const { closeModal, states, version, newVersion } = useDemo()
  const list = useBundleList()
  const panes = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [view, setView] = useState<View>('rows')
  // What the editor opened. Where there is room for both panes, the first
  // bundle is open from the start.
  const [opened, setOpened] = useState<number | null>(null)
  const first = bundles.find((bundle) => !isFixed(bundle))
  const hasList = list.state === 'ready' || list.state === 'error'
  const bundle = hasList
    ? (bundles.find(({ id }) => id === opened) ?? first)
    : undefined

  const rowOf = (id: number | null) =>
    panes.current?.querySelector<HTMLElement>(`[data-bundle="${id}"]`)

  const openBundle = (id: number) => {
    setOpened(id)
    // Without this, the keyboard has the rest of the list before the products.
    requestAnimationFrame(() => title.current?.focus())
  }

  const goBack = () => {
    const last = opened
    setOpened(null)
    requestAnimationFrame(() => rowOf(last)?.focus())
  }

  return (
    <ModalFrame
      title="Bundle orders"
      mark={states.qa && <QaMark />}
      initialFocus={search}
      onClose={closeModal}
      footer={
        <VersionLine
          version={version}
          newVersion={newVersion}
        />
      }
    >
      <div
        ref={panes}
        className="flex min-w-0 flex-1"
      >
        <ListPane
          list={list}
          open={bundle?.id ?? null}
          onOpen={openBundle}
          searchRef={search}
          className={cn(
            'w-full @3xl:w-80 @3xl:border-r',
            opened !== null && '@max-3xl:hidden',
          )}
        />
        <div
          className={cn('min-w-0 flex-1', opened === null && '@max-3xl:hidden')}
        >
          {bundle ? (
            <BundlePane
              key={bundle.id}
              bundle={bundle}
              view={view}
              onView={setView}
              onBack={goBack}
              titleRef={title}
              onLeave={(event) => {
                const row = rowOf(bundle.id)
                // On a narrow screen the list is hidden, and has no focus.
                if (!row?.checkVisibility()) return
                event.preventDefault()
                row.focus()
              }}
            />
          ) : (
            <p className="grid h-full place-items-center p-6 text-muted-foreground">
              {list.state === 'empty' && 'The bundle you choose opens here.'}
            </p>
          )}
        </div>
      </div>
    </ModalFrame>
  )
}
