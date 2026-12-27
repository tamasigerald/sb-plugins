import { useId } from 'react'
import type { Look } from './look'
import { LookProducts, type Product } from './look-products'

type Props = { look: Look<Product>; alt: string }

/** The view "list": a button on the image opens all the products. */
export function LookList({ look, alt }: Props) {
  const id = useId()
  return (
    <div style={{ position: 'relative' }}>
      <img
        src={look.image.filename}
        alt={alt}
        style={{ display: 'block', width: '100%', height: 'auto' }}
      />
      {look.products.length > 0 && (
        <>
          <button
            type="button"
            popoverTarget={id}
            style={{
              position: 'absolute',
              left: 8,
              bottom: 8,
              minHeight: 44,
              cursor: 'pointer',
              touchAction: 'manipulation',
            }}
          >
            Shop the look
          </button>
          <LookProducts
            id={id}
            label="Shop the look"
            products={look.products}
          />
        </>
      )}
    </div>
  )
}
