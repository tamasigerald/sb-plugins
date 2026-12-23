import { cn } from 'cn'
import { useEffect, useRef, useState } from 'react'
import { Button } from '#components/button'
import { BundlePane, type View } from './bundle-pane'
import { bundles, isFixed } from './data'
import { useDemo } from './demo-context'
import { ListPane } from './list-pane'
import { QaMark } from './marks'
import { drag } from './sorting'
import { useBundleList } from './use-bundle-list'

const isTouch = () => matchMedia('(pointer: coarse)').matches

/** Fills the page: in Storyblok, the page of the plugin is the modal. */
export function Modal() {
  const { closeModal } = useDemo()
  const list = useBundleList()
  const root = useRef<HTMLElement>(null)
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

  useEffect(() => {
    // On a phone, the focus on the search would open its keyboard.
    const target = isTouch() ? root.current : search.current
    target?.focus()
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // The drag and an open select take their own Escape.
      if (drag.isActive || document.querySelector('[role="listbox"]')) return
      closeModal()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [closeModal])

  const rowOf = (id: number | null) =>
    root.current?.querySelector<HTMLElement>(`[data-bundle="${id}"]`)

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
    <main
      ref={root}
      tabIndex={-1}
      aria-labelledby="modal-title"
      className="modal-in @container flex h-dvh flex-col bg-background outline-none"
    >
      <header className="flex h-12 pointer-coarse:h-14 shrink-0 items-center gap-2 border-b px-4">
        <h2
          id="modal-title"
          className="font-medium text-base"
        >
          Bundle orders
        </h2>
        <QaMark />
        <Button
          className="ml-auto"
          onClick={closeModal}
        >
          Done
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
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
    </main>
  )
}
