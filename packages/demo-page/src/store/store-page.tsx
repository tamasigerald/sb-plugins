import { demoBundles } from 'ui/demo/catalogue'
import { Bundle, BundleMenu } from './bundle.tsx'
import { chooseBundle, useNow } from './now.ts'
import { Part } from './part.tsx'
import { Picked } from './picked.tsx'
import { ShoppedLook } from './shopped-look.tsx'

/** One page of the invented store, with what the plugins have now. */
export function StorePage({ edit }: { edit: (id: string) => void }) {
  const now = useNow()
  const bundle = demoBundles.find(({ id }) => id === now?.bundle)
  if (!now || !bundle) return null
  return (
    <>
      <Part
        id="centra-hotspots"
        edit={edit}
        opens="product"
      >
        {now.look && <ShoppedLook look={now.look} />}
      </Part>
      <Part
        id="centra-picker"
        edit={edit}
        opens={now.picked.type}
      >
        <Picked
          {...now.picked}
          onPick={() => edit('centra-picker')}
        />
      </Part>
      <Part
        id="centra-bundles"
        edit={edit}
        choice={
          <BundleMenu
            orders={now.orders}
            shown={now.bundle}
            onChoose={chooseBundle}
          />
        }
      >
        <Bundle
          key={bundle.id}
          orders={now.orders}
          bundle={bundle}
        />
      </Part>
    </>
  )
}
