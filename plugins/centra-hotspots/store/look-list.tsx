import { useId } from 'react'
import type { Look } from './look'
import { LookImage } from './look-image'
import { LookProducts, type Product } from './look-products'

type Props = { look: Look<Product>; alt: string }

/** The view "list": a button on the image opens all the products. */
export function LookList({ look, alt }: Props) {
  const id = useId()
  return (
    <LookImage
      image={look.image}
      alt={alt}
    >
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
    </LookImage>
  )
}
