import { readLook } from './look'
import { LookList } from './look-list'
import { LookPoints } from './look-points'
import { type Request, readProducts } from './look-storefront'

type Props = { saved: unknown; alt: string; request: Request }

/** A Server Component. `saved` is the field, such as `blok.look`. */
export async function ShopTheLook({ saved, alt, request }: Props) {
  const look = readLook(saved, await readProducts(saved, request))
  if (!look) return null
  const View = look.view === 'points' ? LookPoints : LookList
  return (
    <View
      look={look}
      alt={alt}
    />
  )
}
