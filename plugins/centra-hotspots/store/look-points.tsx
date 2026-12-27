import { useId } from 'react'
import type { Look } from './look'
import { LookProducts, type Product } from './look-products'

/** In px. A finger needs 44. */
const SIZE = 44

/** The centre of a point, moved only as far as it needs to be whole at an edge. */
const placeOf = (percentage: number) =>
  `clamp(0px, ${percentage}% - ${SIZE / 2}px, 100% - ${SIZE}px)`

type PointProps = {
  point: Look<Product>['points'][number]
  number: number
}

function Point({ point: { x, y, products }, number }: PointProps) {
  const id = useId()
  const label = `${number}: ${products.map(({ name }) => name).join(', ')}`
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        style={{
          position: 'absolute',
          left: placeOf(x),
          top: placeOf(y),
          boxSizing: 'border-box',
          width: SIZE,
          height: SIZE,
          padding: 0,
          cursor: 'pointer',
          touchAction: 'manipulation',
        }}
      >
        {number}
      </button>
      <LookProducts
        id={id}
        label={label}
        products={products}
      />
    </>
  )
}

type Props = { look: Look<Product>; alt: string }

/** The view "points": each point on the image opens its own products. */
export function LookPoints({ look, alt }: Props) {
  return (
    <div style={{ position: 'relative' }}>
      <img
        src={look.image.filename}
        alt={alt}
        style={{ display: 'block', width: '100%', height: 'auto' }}
      />
      {look.points.map((point, index) => {
        const number = index + 1
        return (
          <Point
            key={number}
            point={point}
            number={number}
          />
        )
      })}
    </div>
  )
}
