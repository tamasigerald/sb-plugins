// What the list says of the bundles that changed in Centra after they were
// ordered: "3 new, 1 missing".
import { screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import type { Bundle, Page, Product } from 'sb-centra-client'
import { beforeEach, describe, expect, it } from 'vitest'
import { demoProxy } from '../src/demo/proxy'
import type { BundleOrder } from '../src/saved-orders'
import { PROXY, serve } from './network'
import { openModal } from './open-modal'

/** Not in any bundle. */
const LOST = 999
// What the demo's store has of each one.
const CHAIRS = [4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108]
const DINING: BundleOrder = {
  id: 501,
  sections: [
    { id: 5010, products: [4200, 4201, 4202, 4203, 4204] },
    { id: 5011, products: CHAIRS },
    { id: 5012, products: [4300, 4301, 4302, 4303] },
  ],
}
/** One of each of its sections is new, and one is missing. */
const BREAKFAST: BundleOrder = {
  id: 502,
  sections: [
    { id: 5020, products: [4508, 4503, LOST, 4504, 4505, 4506] },
    { id: 5021, products: [4403, 4404, 4405, 4406, 4407, 4408] },
  ],
}
/** Three are missing. */
const SOFA: BundleOrder = {
  id: 503,
  sections: [
    {
      id: 5030,
      products: [LOST, 4600, 4601, 4602, 4603, 4604, 4605, 4606, 4607],
    },
    { id: 5031, products: [997, 4700, 4701, 4702, 4703, 4704, 998] },
  ],
}
/** Three are new. */
const WEEKEND: BundleOrder = {
  id: 504,
  sections: [
    { id: 5040, products: [4809, 4810, 4811, 4812, 4813, 4814, 4815] },
    { id: 5041, products: [4904, 4905, 4906, 4907] },
  ],
}
const saved = (...bundles: BundleOrder[]) => ({ format: 1, bundles })
/** Everything in these is new. */
const unordered = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({
    id: from + index,
    sections: [],
  }))

/** The demo's store behind the network, whose answers a test can hold or change. */
const open = async (
  content: ReturnType<typeof saved>,
  { held = [], failing = [] }: { held?: number[]; failing?: number[] } = {},
) => {
  const network = serve()
  const store = {
    change: (bundle: Bundle): Bundle => bundle,
    failing: new Set(failing),
    /** Centra no longer has these. */
    gone: new Set<number>(),
    held: new Map<number, Promise<void>>(),
    /** What the answers with the list itself wait for. */
    list: Promise.resolve(),
    /** The bundles that were asked for, in order. */
    asked: [] as number[],
    fresh: [] as number[],
    running: 0,
    most: 0,
    /** Keeps back the answers of these, until what this gives is called. */
    hold: (...ids: number[]) => {
      const { promise, resolve } = Promise.withResolvers<void>()
      for (const id of ids) store.held.set(id, promise)
      return resolve
    },
    forget: () => {
      store.asked = []
      store.fresh = []
    },
  }
  network.answer = async ({ url }) => {
    const path = url.slice(`${PROXY}/v1/`.length)
    const [, bundle] = /^bundles\/(\d+)/.exec(path) ?? []
    if (!bundle) {
      await store.list
      const answer = (await demoProxy(path)) as Page<Product>
      const items = answer.items.filter(({ id }) => !store.gone.has(id))
      return Response.json({ ...answer, items })
    }
    const id = Number(bundle)
    store.asked.push(id)
    if (path.includes('fresh=true')) store.fresh.push(id)
    store.running += 1
    store.most = Math.max(store.most, store.running)
    await store.held.get(id)
    store.running -= 1
    if (store.failing.has(id)) {
      const error = { code: 'centra_busy' }
      return Response.json({ error }, { status: 503 })
    }
    if (store.gone.has(id)) {
      const error = { code: 'bundle_not_found' }
      return Response.json({ error }, { status: 404 })
    }
    return Response.json(store.change((await demoProxy(path)) as Bundle))
  }
  const release = store.hold(...held)
  const story = await openModal({ options: { proxyUrl: PROXY }, content })
  await screen.findByRole('list', { name: 'Bundles' })
  return { ...story, store, release }
}

const button = (name: RegExp) => screen.getByRole('button', { name })
/** What the row says after "Custom order". */
const changesOf = (name: string) =>
  button(new RegExp(`^${name}`))
    .textContent?.split('Custom order')[1]
    ?.trim()
const says = (name: string, text: string) =>
  waitFor(() => expect(changesOf(name)).toBe(text))
const announced = () => document.querySelector('#announcements')?.textContent
const status = () => document.querySelector('[data-slot=status]')?.textContent
const headers = async () => {
  await screen.findByRole('region', { name: 'Section 1' })
  return [...document.querySelectorAll('[data-slot=section-header] span')].map(
    (one) => one.textContent,
  )
}
const search = async (user: UserEvent, text: string, count: string) => {
  const field = screen.getByRole('searchbox')
  await user.clear(field)
  // At once, because each letter shows other bundles.
  if (text) await user.paste(text)
  await waitFor(() => expect(status()).toBe(count))
}
/** The same products without the first of each section. */
const withoutFirst = (bundle: Bundle): Bundle => ({
  ...bundle,
  sections: bundle.sections.map((one) => ({
    ...one,
    products: one.products.slice(1),
  })),
})
/** Longer than the shortest time that fresh data is said to be on its way. */
const afterShortest = () => new Promise((resolve) => setTimeout(resolve, 600))
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50))

beforeEach(() => {
  Element.prototype.checkVisibility = () => true
})

describe('the count of a row', () => {
  it('is the sum of the headers of its sections', async () => {
    const { user, events } = await open(saved(DINING, BREAKFAST, SOFA, WEEKEND))
    await says('Breakfast for two', '2 new, 1 missing')
    expect(changesOf('Dining room for six')).toBe('')
    expect(changesOf('Sofa refresh')).toBe('3 missing')
    expect(changesOf('Weekend outfit')).toBe('3 new')

    await user.click(button(/^Breakfast for two/))
    expect(await headers()).toEqual([
      '7 products, 1 new, 1 missing',
      '7 products, 1 new',
    ])
    await user.click(button(/^Sofa refresh/))
    expect(await headers()).toEqual([
      '9 products, 1 missing',
      '7 products, 2 missing',
    ])
    await user.click(button(/^Weekend outfit/))
    expect(await headers()).toEqual(['8 products, 1 new', '6 products, 2 new'])
    // Nothing is written in the story.
    expect(events).not.toContain('update')
  })

  it('has everything of a section that Centra added, and nothing of one that it no longer has', async () => {
    const [table, chairs] = DINING.sections
    await open(
      saved({
        id: 501,
        sections: [table, chairs, { id: 1, products: [LOST, 998] }].flatMap(
          (one) => one ?? [],
        ),
      }),
    )
    await says('Dining room for six', '4 new')
    expect(await headers()).toEqual([
      '5 products',
      '9 products',
      '4 products, 4 new',
    ])
  })

  it('is heard in the name of the row, after "Custom order"', async () => {
    await open(saved(BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    expect(button(/^Breakfast for two/)).toHaveAccessibleName(
      'Breakfast for two Custom order 2 new, 1 missing',
    )
  })

  it('follows a move, going back to Centra’s order, and the undo', async () => {
    const { user } = await open(saved(BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    await user.click(button(/^Breakfast for two/))
    await headers()
    await user.click(button(/^Remove Product 999$/))
    expect(changesOf('Breakfast for two')).toBe('2 new')
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')

    await user.click(button(/^Reset to Centra’s order$/))
    expect(changesOf('Breakfast for two')).toBeUndefined()
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')

    const [field] = screen.getAllByRole('textbox', { name: /^Position of/ })
    await user.clear(field as HTMLElement)
    await user.type(field as HTMLElement, '2{Enter}')
    expect(changesOf('Breakfast for two')).toBe('1 missing')
  })

  it('isn’t old after a change that is made while fresh data arrives', async () => {
    const { user, store } = await open(saved(DINING, BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    // Centra no longer has the first table, and the answer of 502 is late.
    store.change = (bundle) => ({
      ...bundle,
      sections: bundle.sections.map((one) => ({
        ...one,
        products: one.products.filter(({ id }) => id !== 4200),
      })),
    })
    const release = store.hold(502)
    await user.click(button(/^Get fresh data from Centra$/))
    expect(await screen.findByText('Product 4200')).toBeVisible()
    expect(changesOf('Dining room for six')).toBe('')
    await user.click(button(/^Remove Product 4200$/))
    expect(changesOf('Dining room for six')).toBe('')
    expect(status()).toBe('Getting fresh data…')
    release()
    await waitFor(() => expect(status()).toBe('32 bundles'))
    expect(changesOf('Dining room for six')).toBe('')
  })

  it('has nothing new after a move that is made while fresh data arrives', async () => {
    const { user, store } = await open(saved(DINING, BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    // Centra has one more table, and the answer of 502 is late.
    store.change = (bundle) => ({
      ...bundle,
      sections: bundle.sections.map((one) => ({
        ...one,
        products: one.products.flatMap((product) =>
          product.id === 4200 ? [product, { ...product, id: 4299 }] : [product],
        ),
      })),
    })
    const release = store.hold(502)
    await user.click(button(/^Get fresh data from Centra$/))
    expect(await screen.findByText('6 products, 1 new')).toBeVisible()
    const [field] = screen.getAllByRole('textbox', { name: /^Position of/ })
    await user.clear(field as HTMLElement)
    await user.type(field as HTMLElement, '2{Enter}')
    expect(status()).toBe('Getting fresh data…')
    expect(changesOf('Dining room for six')).toBe('')
    release()
    await waitFor(() => expect(status()).toBe('32 bundles'))
  })
})

describe('the bundles that are read', () => {
  it('are the ordered ones that are shown, 5 at a time and each one once', async () => {
    const content = saved(...unordered(501, 532), {
      id: LOST,
      sections: [],
    })
    const { user, store } = await open(content)
    await says('Dining room for six', '18 new')
    // A missing one is the first of the 25 rows, and 506 has nothing to order.
    const first = unordered(501, 524)
      .map(({ id }) => id)
      .filter((id) => id !== 506)
    expect(store.asked).toEqual(first)
    expect(store.most).toBe(5)
    expect(changesOf('Starter gift box')).toBe('')

    store.forget()
    await search(user, 'dining', '3 bundles')
    await search(user, '', '33 bundles')
    await user.click(button(/^Dining room for two/))
    expect(await headers()).not.toHaveLength(0)
    await nextFrame()
    expect(store.asked).toEqual([])

    await user.click(button(/^Show 8 more$/))
    await waitFor(() => expect(changesOf('Capsule wardrobe')).toMatch(/new$/))
    expect(store.asked).toEqual(unordered(525, 532).map(({ id }) => id))
    expect(store.most).toBe(5)
  })

  it('are none without an order, except the open one', async () => {
    const { store } = await open(saved())
    await headers()
    await nextFrame()
    expect(store.asked).toEqual([501])
  })

  it('open at once', async () => {
    const { user, store } = await open(saved(BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    store.forget()
    await user.click(button(/^Breakfast for two/))
    expect(screen.getByRole('region', { name: 'Section 1' })).toBeVisible()
    await nextFrame()
    expect(store.asked).toEqual([])
  })

  it('have their counts together', async () => {
    const { user, store } = await open(saved(...unordered(501, 532)))
    await says('Breakfast for two', '13 new')
    const release = store.hold(532)
    await user.click(button(/^Show 7 more$/))
    await waitFor(() => expect(store.running).toBe(1))
    await nextFrame()
    expect(changesOf('Garden table')).toBe('')
    // The ones that were there stay.
    expect(changesOf('Breakfast for two')).toBe('13 new')
    release()
    await waitFor(() => expect(changesOf('Garden table')).toMatch(/new$/))
    expect(changesOf('Capsule wardrobe')).toMatch(/new$/)
  })

  it('leave the first free place to the one that the editor opens', async () => {
    const { user, store, release } = await open(saved(...unordered(502, 520)), {
      held: [501, 502, 503, 504, 505],
    })
    await waitFor(() => expect(store.running).toBe(5))
    await user.click(button(/^Festival outfit/))
    store.forget()
    release()
    await headers()
    expect(store.asked[0]).toBe(520)
    expect(store.most).toBe(5)
  })

  it('are no more once the modal closes', async () => {
    const { user, store, release } = await open(saved(...unordered(501, 520)), {
      held: [501, 502, 503, 504, 505],
    })
    await waitFor(() => expect(store.running).toBe(5))
    await user.click(button(/^Done$/))
    release()
    await waitFor(() => expect(store.running).toBe(0))
    await nextFrame()
    expect(store.asked).toHaveLength(5)
  })
})

describe('fresh data', () => {
  it('replaces the counts once all the new ones are there', async () => {
    const { user, store } = await open(saved(DINING, BREAKFAST, SOFA))
    await says('Breakfast for two', '2 new, 1 missing')
    store.forget()
    store.change = withoutFirst
    const release = store.hold(502)
    await user.click(button(/^Get fresh data from Centra$/))
    await afterShortest()
    expect(status()).toBe('Getting fresh data…')
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')
    release()
    await says('Breakfast for two', '2 new, 3 missing')
    expect(changesOf('Dining room for six')).toBe('3 missing')
    expect(changesOf('Sofa refresh')).toBe('5 missing')
    expect(store.fresh).toEqual([501, 502, 503])
    expect(store.asked).toEqual(store.fresh)
    expect(status()).toBe('32 bundles')
  })

  it('replaces them once the list is there too', async () => {
    const { user, store } = await open(saved(BREAKFAST))
    await says('Breakfast for two', '2 new, 1 missing')
    store.change = withoutFirst
    const held = Promise.withResolvers<void>()
    store.list = held.promise
    await user.click(button(/^Get fresh data from Centra$/))
    await afterShortest()
    expect(store.running).toBe(0)
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')
    held.resolve()
    await says('Breakfast for two', '2 new, 3 missing')
  })

  it('leaves the old count of a row that a search hid, until the new one is there', async () => {
    const { user, store } = await open(saved(BREAKFAST, SOFA))
    await says('Sofa refresh', '3 missing')
    await search(user, 'breakfast', '2 bundles')
    store.change = withoutFirst
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(status()).toBe('2 bundles'))
    const release = store.hold(503)
    await search(user, '', '32 bundles')
    await nextFrame()
    expect(changesOf('Sofa refresh')).toBe('3 missing')
    release()
    await says('Sofa refresh', '5 missing')
  })

  it('is asked for once the old questions leave room', async () => {
    const { user, store, release } = await open(saved(...unordered(501, 510)), {
      held: [501, 502, 503, 504, 505],
    })
    await waitFor(() => expect(store.running).toBe(5))
    await user.click(button(/^Get fresh data from Centra$/))
    // The list has arrived by then, and nothing else renders.
    await afterShortest()
    expect(store.fresh).toEqual([])
    release()
    await says('Breakfast for two', '13 new')
    expect(store.most).toBe(5)
  })
})

describe('a bundle that can’t be read', () => {
  it('leaves the others with their counts, and only it is asked for again', async () => {
    const { user, store } = await open(saved(BREAKFAST, SOFA, WEEKEND), {
      failing: [503],
    })
    await waitFor(() =>
      expect(status()).toBe('Centra stopped answering.Try again'),
    )
    expect(changesOf('Sofa refresh')).toBe('')
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')
    expect(changesOf('Weekend outfit')).toBe('3 new')

    store.forget()
    store.failing.clear()
    await user.click(button(/^Try again$/))
    expect(button(/^Get fresh data from Centra$/)).toHaveFocus()
    expect(status()).toBe('Getting fresh data…')
    await says('Sofa refresh', '3 missing')
    expect(status()).toBe('32 bundles')
    expect(store.asked).toEqual([503])
    // Only what failed is new, and not the list.
    await nextFrame()
    expect(announced()).toBeFalsy()
  })

  it('becomes a missing one with "Try again" when Centra no longer has it', async () => {
    const { user, store, release } = await open(saved(BREAKFAST, SOFA), {
      held: [503],
    })
    // The list still had it.
    store.gone.add(503)
    release()
    await waitFor(() =>
      expect(status()).toBe('Centra has no such bundle.Try again'),
    )
    expect(button(/^Sofa refresh/)).toBeVisible()

    await user.click(button(/^Try again$/))
    expect(
      await screen.findByRole('button', { name: /^Bundle 503/ }),
    ).toBeVisible()
    await waitFor(() => expect(status()).toBe('32 bundles'))
    expect(changesOf('Breakfast for two')).toBe('2 new, 1 missing')
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
  })

  it('is said once the counts of the others are there', async () => {
    const { store, release } = await open(saved(BREAKFAST, SOFA), {
      failing: [502],
      held: [503],
    })
    await waitFor(() => expect(store.running).toBe(1))
    await nextFrame()
    expect(status()).toBe('32 bundles')
    release()
    await waitFor(() => expect(status()).toMatch(/stopped answering/))
    expect(changesOf('Sofa refresh')).toBe('3 missing')
  })

  it('keeps the count that it had when fresh data fails', async () => {
    const { user, store } = await open(saved(SOFA, WEEKEND))
    await says('Sofa refresh', '3 missing')
    store.failing.add(503)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() =>
      expect(status()).toBe('Centra stopped answering.Try again'),
    )
    expect(changesOf('Sofa refresh')).toBe('3 missing')
    expect(changesOf('Weekend outfit')).toBe('3 new')

    store.forget()
    store.failing.clear()
    await user.click(button(/^Try again$/))
    await waitFor(() => expect(status()).toBe('32 bundles'))
    expect(store.asked).toEqual([503])
  })

  it('says why once where it is open, and is asked for again there', async () => {
    const { user, store } = await open(saved(BREAKFAST, SOFA), {
      failing: [503],
    })
    await waitFor(() => expect(status()).toMatch(/stopped answering/))
    await user.click(button(/^Sofa refresh/))
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(status()).toBe('32 bundles')

    store.forget()
    store.failing.clear()
    await user.click(button(/^Try again$/))
    await says('Sofa refresh', '3 missing')
    expect(store.asked).toEqual([503])
  })
})
