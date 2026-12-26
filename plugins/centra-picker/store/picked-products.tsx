import { type Request, readPicked } from './requests-storefront'

type Props = { selection: unknown; request: Request }

/** A Server Component. `selection` is the field, such as `blok.products`. */
export async function PickedProducts({ selection, request }: Props) {
  const products = await readPicked(selection, 'product', request)
  if (products.length === 0) return null
  return (
    <ul>
      {products.map(({ id, name, uri }) => (
        <li key={id}>
          <a href={`/${uri}`}>{name}</a>
        </li>
      ))}
    </ul>
  )
}
