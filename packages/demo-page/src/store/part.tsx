import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import type { Type } from '../../../../plugins/centra-picker/store/picked-items.ts'
import { follow, openId } from '../story.ts'
import { Icon } from './icon.tsx'

// pencil
const EDIT =
  'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4'

/** How long it says what a link opens. */
const SAID = 4000

type Props = {
  /** The plugin that it comes from. */
  id: string
  edit: (id: string) => void
  /** What its links open in a store. */
  opens?: Type
  /** What can be chosen in it, at the end of its line. */
  choice?: ReactNode
  children: ReactNode
}

/** What a shopper sees of one plugin, under a line with the plugin's name. */
export function Part({ id, edit, opens, choice, children }: Props) {
  const isOpen = useSyncExternalStore(follow, () => openId() === id)
  const [said, setSaid] = useState({ text: '' })

  useEffect(() => {
    if (!said.text) return
    const timer = setTimeout(() => setSaid({ text: '' }), SAID)
    return () => clearTimeout(timer)
  }, [said])

  /** The page has nowhere to go to. */
  const stay = (event: React.MouseEvent) => {
    if (!(event.target as Element).closest('a')) return
    event.preventDefault()
    setSaid({ text: `In a store, this opens the ${opens}.` })
  }

  return (
    <section
      className="part"
      id={`part-${id}`}
      data-open={isOpen || undefined}
      aria-label={`${id} in the store`}
    >
      <div className="over">
        <button
          type="button"
          className="edit"
          onClick={() => edit(id)}
        >
          <Icon path={EDIT} />
          <span>
            <span className="unseen">Edit </span>
            {id}
          </span>
        </button>
        {choice ?? <p role="status">{said.text}</p>}
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it is for the links in it, which a key presses too */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the same */}
      <div
        onClick={stay}
        onAuxClick={stay}
      >
        {children}
      </div>
    </section>
  )
}
