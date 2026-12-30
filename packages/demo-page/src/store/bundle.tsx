import { useId, useState } from 'react'
import type { Bundle as CentraBundle, Product } from 'sb-centra-client'
import { demoBundles } from 'ui/demo/catalogue'
import { orderSections } from '../../../../plugins/centra-bundles/store/order-sections.ts'
import { euros } from './catalogue.ts'
import { Icon } from './icon.tsx'
import { Picture } from './picture.tsx'
import { useSlide } from './use-slide.ts'

// chevron-down
const OPEN = 'm6 9 6 6 6-6'

const priceOf = ({ price }: Product) => price?.value ?? 0

type ChoiceProps = {
  products: Product[]
  chosen: Product
  onChoose: (id: number) => void
}

/** The products of a section, in the editor's order. */
function Choice({ products, chosen, onChoose }: ChoiceProps) {
  const id = useId()
  const list = useSlide<HTMLDivElement>(products.map((one) => one.id))
  return (
    <div
      className="choice"
      role="radiogroup"
      aria-labelledby={id}
    >
      <p id={id}>
        <span className="chosen">
          {chosen.name} <span className="soft">{chosen.variant}</span>
        </span>
        <span>{euros(priceOf(chosen))}</span>
      </p>
      <div
        ref={list}
        className="products"
      >
        {products.map((product) => (
          <label
            key={product.id}
            title={`${product.name}, ${product.variant}`}
          >
            <input
              type="radio"
              name={id}
              checked={product === chosen}
              onChange={() => onChoose(product.id)}
            />
            <Picture
              url={product.picture?.url}
              alt={`${product.name}, ${product.variant}`}
            />
          </label>
        ))}
      </div>
    </div>
  )
}

type Props = { orders: unknown; bundle: CentraBundle }

/** The page of a bundle. It starts with the first product of each section. */
export function Bundle({ orders, bundle }: Props) {
  const sections = orderSections(
    orders,
    bundle.id,
    bundle.sections.map(({ id, products }) => ({ id, items: products })),
  )
  const order = JSON.stringify(
    sections.map(({ items }) => items.map(({ id }) => id)),
  )
  const [choice, setChoice] = useState<{ order: string; ids: number[] }>()
  // Another order starts again, as the page of a store does when it loads.
  const ids = choice?.order === order ? choice.ids : []
  const chosen = sections.flatMap(({ id, items }) => {
    const product = items.find((one) => ids.includes(one.id)) ?? items[0]
    return product ? [{ id, items, product }] : []
  })
  const total = chosen.reduce((sum, { product }) => sum + priceOf(product), 0)

  const choose = (items: readonly Product[], product: number) => {
    const others = ids.filter((id) => !items.some((one) => one.id === id))
    setChoice({ order, ids: [...others, product] })
  }

  return (
    <article className="bundle">
      <div
        className="set"
        data-count={chosen.length}
      >
        {chosen.map(({ id, product }) => (
          <Picture
            key={id}
            url={product.picture?.url}
          />
        ))}
      </div>
      <h3>{bundle.name}</h3>
      <p>{euros(total)}</p>
      {chosen.map(({ id, items, product }) => (
        <Choice
          key={id}
          products={items}
          chosen={product}
          onChoose={(one) => choose(items, one)}
        />
      ))}
    </article>
  )
}

type MenuProps = {
  orders: unknown
  shown: number
  onChoose: (id: number) => void
}

/** Which bundle the store shows. */
export function BundleMenu({ orders, shown, onChoose }: MenuProps) {
  const { bundles: ordered = [] }: { bundles?: { id: number }[] } =
    Object(orders)
  const hasOrder = ({ id }: CentraBundle) =>
    ordered.some((one) => one.id === id)
  const groups = [
    { label: 'Custom order', bundles: demoBundles.filter(hasOrder) },
    {
      label: 'Centra’s order',
      bundles: demoBundles.filter((one) => !hasOrder(one)),
    },
  ]
  return (
    <span className="menu">
      <select
        aria-label="Bundle in the store"
        value={shown}
        onChange={({ target }) => onChoose(Number(target.value))}
      >
        {groups.map(
          ({ label, bundles }) =>
            bundles.length > 0 && (
              <optgroup
                key={label}
                label={label}
              >
                {bundles.map(({ id, name }) => (
                  <option
                    key={id}
                    value={id}
                  >
                    {name}
                  </option>
                ))}
              </optgroup>
            ),
        )}
      </select>
      <Icon path={OPEN} />
    </span>
  )
}
