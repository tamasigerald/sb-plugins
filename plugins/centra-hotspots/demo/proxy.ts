import { demoProxy } from 'ui/demo/proxy'

/** The address that the options of the page have. Nothing is there. */
export const PROXY = 'https://proxy.example.com'

/** What a store can really have, and a row has to survive. */
const HARD: Record<string, object> = {
  9001: {
    copyOf: 4600,
    name: 'Hand-knotted wool and recycled cotton throw with fringed edges, extra large, made to order in the colours of your choice',
    variant: 'Oat with a border in charcoal and rust',
    productNumber: 'TH-1000-XL-2026-AW',
  },
  9005: {
    copyOf: 4503,
    name: 'Mug that five markets don’t sell',
    variant: 'Moss',
    productNumber: 'MU-1002',
    hiddenInMarkets: [
      'Norway',
      'Switzerland',
      'the United Kingdom',
      'Liechtenstein',
      'the Faroe Islands',
    ].map((name, id) => ({ id, name })),
  },
  9006: {
    copyOf: 4200,
    name: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenhalterung',
    variant: 'Messing_poliert_und_lackiert_ohne_Leerzeichen',
    productNumber: 'TA-2001',
  },
}

const hardProducts = async (path: string) => {
  const ids = new URL(path, PROXY).searchParams.get('ids')?.split(',') ?? []
  const found = ids.flatMap((id) => (HARD[id] ? [{ id, ...HARD[id] }] : []))
  return Promise.all(
    found.map(async ({ id, ...changes }) => {
      const { copyOf, ...rest } = Object(changes)
      const { items } = Object(await demoProxy(`products?ids=${copyOf}`))
      return { ...items[0], ...rest, id: Number(id) }
    }),
  )
}

/** The invented store behind an address, so that it can also fail. */
export const serve = (first?: 'silent' | 'broken') => {
  let state = first
  const real = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const address = String(input)
    if (!address.startsWith(PROXY)) return real(input, init)
    if (state === 'silent') return new Promise(() => {})
    await new Promise((resolve) => setTimeout(resolve, 150))
    if (state === 'broken') {
      // The first question asks for several things at once.
      setTimeout(() => {
        state = undefined
      }, 1000)
      const error = { code: 'centra_unreachable', message: 'Invented' }
      return Response.json({ error }, { status: 502 })
    }
    const path = address.split('/v1/')[1] ?? ''
    const answer = Object(await demoProxy(path))
    return Response.json(
      path.startsWith('products')
        ? { ...answer, items: [...answer.items, ...(await hardProducts(path))] }
        : answer,
    )
  }
}
