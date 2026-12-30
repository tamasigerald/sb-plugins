import type { Look } from '../../../../plugins/centra-hotspots/store/look.ts'
import { LookList } from '../../../../plugins/centra-hotspots/store/look-list.tsx'
import { LookPoints } from '../../../../plugins/centra-hotspots/store/look-points.tsx'
import { type Card, euros } from './catalogue.ts'

/** Its links only have a name, so store.css puts the rest next to it. */
const styleOf = ({ uri, picture, price }: Card) =>
  `.look a[href="/${uri}"] {
    ${picture ? `--picture: url("${picture}");` : ''}
    --price: "${price === undefined ? '' : euros(price)}";
  }`

/** The components of the example of `centra-hotspots`, as they are. */
export function ShoppedLook({ look }: { look: Look<Card> }) {
  const View = look.view === 'points' ? LookPoints : LookList
  return (
    <div className="look">
      <style>{look.products.map(styleOf).join('\n')}</style>
      <View
        look={look}
        alt="A room with the products of the look"
      />
    </div>
  )
}
