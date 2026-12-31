import type { Type } from '../../../../plugins/centra-picker/store/picked-items.ts'
import { SOLD_OUT } from '../tasks.ts'
import { type Card, euros } from './catalogue.ts'
import { Picture } from './picture.tsx'
import { useSlide } from './use-slide.ts'

const TITLES: Record<Type, string> = {
  product: 'Our favourites',
  category: 'Shop by category',
  brand: 'Shop by brand',
  collection: 'Collections',
}

const PICK: Record<Type, string> = {
  product: 'Pick products',
  category: 'Pick categories',
  brand: 'Pick brands',
  collection: 'Pick collections',
}

type Props = { type: Type; items: Card[]; onPick: () => void }

/** What `readPicked` gives, as cards. */
export function Picked({ type, items, onPick }: Props) {
  const list = useSlide<HTMLUListElement>(
    items.map(({ id }) => id),
    type,
  )
  if (items.length === 0) {
    return (
      <div className="nothing">
        <p>Nothing is picked, so the store shows nothing here.</p>
        <button
          type="button"
          onClick={onPick}
        >
          {PICK[type]}
        </button>
      </div>
    )
  }
  return (
    <div className="picked">
      <h3>{TITLES[type]}</h3>
      <ul
        ref={list}
        // biome-ignore lint/a11y/noRedundantRoles: Safari forgets that a list without bullets is one
        role="list"
      >
        {items.map(({ id, name, uri, picture, variant, price }) => (
          <li
            key={id}
            data-id={id}
            className={id === SOLD_OUT ? 'is-sold-out' : undefined}
          >
            <Picture url={picture} />
            <a href={`/${uri}`}>{name}</a>
            {variant && <span className="soft">{variant}</span>}
            {price !== undefined && <span>{euros(price)}</span>}
            {id === SOLD_OUT && (
              <span className="sold-out">
                <span>Sold out</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
