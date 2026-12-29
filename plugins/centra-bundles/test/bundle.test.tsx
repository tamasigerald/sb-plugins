// The open bundle, in the modal that the field opens.
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import type { Bundle } from 'sb-centra-client'
import { beforeEach, describe, expect, it } from 'vitest'
import { answerCheckout } from '../../../packages/sb-centra-client/test/checkout-server'
import { PROXY_PROBLEMS } from '../src/proxy'
import { type Answer, never, noAnswer, PROXY, serve } from './network'
import { openModal } from './open-modal'

// What Centra has of the bundle 501 of the invented store: the section 12, with
// these three, and the section 11, whose only product is inactive.
const SCARF = 103
const TROUSERS = 102
const SHIRT = 101
const CENTRAS = [SCARF, TROUSERS, SHIRT]
/** Not in the bundle, nor anywhere else. */
const LOST = 999

const orderOf = (id: number, ...sections: [id: number, products: number[]][]) =>
  ({
    id,
    sections: sections.map(([id, products]) => ({ id, products })),
  }) as const
const saved = (...bundles: ReturnType<typeof orderOf>[]) => ({
  format: 1,
  bundles,
})

const real = (options: Record<string, string> = {}) => ({
  options: { proxyUrl: PROXY, ...options },
})

/** As when someone changes the bundle in Centra. */
const changing = (
  network: ReturnType<typeof serve>,
  change: (bundle: Bundle) => object,
) => {
  const works = network.answer
  network.answer = async (request) => {
    const response = await works(request)
    if (!request.url.includes('/bundles/') || !response.ok) return response
    return Response.json(change(await response.json()))
  }
}

/** Both bundles of the invented store can be ordered then. */
const makeFlexible = (network: ReturnType<typeof serve>) => {
  const works = network.answer
  network.answer = async (request) => {
    const text = await (await works(request)).text()
    return new Response(text.replaceAll('"fixed"', '"flexible"'))
  }
}

/** As when someone deletes the bundle 501, which is the first. */
const withoutFirst = (network: ReturnType<typeof serve>) => {
  const works = network.answer
  network.answer = async (request) => {
    if (request.url.includes('/bundles/501')) {
      const error = { code: 'bundle_not_found' }
      return Response.json({ error }, { status: 404 })
    }
    const answer = await (await works(request)).json()
    if (!answer.items) return Response.json(answer)
    const items = answer.items.filter(({ id }: Bundle) => id !== 501)
    return Response.json({ ...answer, items })
  }
}

/** Only for the questions about one bundle. */
const answerBundles = (network: ReturnType<typeof serve>, answer: Answer) => {
  const works = network.answer
  network.answer = (request) =>
    request.url.includes('/bundles/') ? answer(request) : works(request)
  return () => {
    network.answer = works
  }
}
const askedBundles = (network: ReturnType<typeof serve>) =>
  network.asked.filter(({ url }) => url.includes('/bundles/'))

const section = (number: number) =>
  screen.findByRole('region', { name: `Section ${number}` })
const summary = async (number = 1) =>
  (await section(number)).querySelector('[data-slot=section-header] span')
    ?.textContent
const items = async (number = 1) =>
  within(await section(number)).queryAllByRole('listitem')
const texts = async (number = 1) =>
  (await items(number)).map((item) => item.textContent)
/** The numbers are fields, so a product is moved by writing one. */
const move = async (user: UserEvent, name: RegExp, to: number) => {
  const field = screen.getByRole('textbox', { name })
  await user.clear(field)
  await user.type(field, `${to}{Enter}`)
}
const button = (name: RegExp) => screen.getByRole('button', { name })
const title = (name = 'Example outfit') =>
  screen.getByRole('heading', { level: 2, name })
const status = () => document.querySelector('[data-slot=status]')?.textContent
const announced = () => document.querySelector('#announcements')?.textContent
/** An announcement takes one. */
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50))

beforeEach(() => {
  Element.prototype.checkVisibility = () => true
})

describe('ordering the products', () => {
  it('starts from Centra’s order, and saves nothing until one moves', async () => {
    serve()
    const { events } = await openModal(real())
    expect(await texts()).toEqual([
      expect.stringMatching(/Hidden scarf/),
      expect.stringMatching(/Example trousers/),
      expect.stringMatching(/Example shirt/),
    ])
    // Without products, a section is only its name.
    expect(await summary(2)).toBe('0 products')
    expect(within(await section(2)).queryByRole('list')).toBeNull()
    expect(screen.queryByText('New')).toBeNull()
    expect(button(/^Reset to Centra’s order$/)).toBeDisabled()
    expect(events).not.toContain('update')
  })

  it('saves the order of every section when a product moves', async () => {
    changing(serve(), ({ sections: [first, second], ...bundle }) => ({
      ...bundle,
      sections: [first, { ...second, products: first?.products.slice(0, 2) }],
    }))
    const { user, saved: stored } = await openModal(real())
    await section(1)
    await move(user, /^Position of Example shirt/, 1)
    expect(stored).toEqual([
      saved(
        orderOf(501, [12, [SHIRT, SCARF, TROUSERS]], [11, [SCARF, TROUSERS]]),
      ),
    ])
    expect((await texts())[0]).toMatch(/Example shirt/)
    await waitFor(() =>
      expect(announced()).toBe('Example shirt, Blue moved to position 1 of 3'),
    )
    expect(button(/^Example outfit.*Custom order$/)).toBeVisible()
  })

  it('is there when the bundle is opened again', async () => {
    serve()
    const { user } = await openModal(real())
    await section(1)
    await move(user, /^Position of Example shirt/, 1)
    await user.click(button(/^Done$/))
    await user.click(await screen.findByRole('button', { name: /^1 custom/ }))
    await screen.findByRole('main', { name: 'Bundle orders' })
    expect(await texts()).toEqual([
      expect.stringMatching(/Example shirt/),
      expect.stringMatching(/Hidden scarf/),
      expect.stringMatching(/Example trousers/),
    ])
  })

  it('leaves the other bundles as they are', async () => {
    serve()
    const others = [orderOf(502, [13, [SHIRT]]), orderOf(612, [1, [LOST]])]
    const { user, saved: stored } = await openModal({
      ...real(),
      content: saved(
        others[0] as (typeof others)[0],
        orderOf(501, [12, CENTRAS]),
        others[1] as (typeof others)[0],
      ),
    })
    await user.click(
      await screen.findByRole('button', { name: /^Example outfit/ }),
    )
    await section(1)
    await move(user, /^Position of Hidden scarf/, 3)
    expect(stored.at(-1)).toEqual({
      format: 1,
      bundles: [
        others[0],
        orderOf(501, [12, [TROUSERS, SHIRT, SCARF]], [11, []]),
        others[1],
      ],
    })
  })
})

describe('a bundle that changed in Centra after it was ordered', () => {
  it('has a new product at the end of its section, marked until one is moved', async () => {
    serve()
    const content = saved(orderOf(501, [12, [SHIRT, SCARF]], [11, []]))
    const { user, saved: stored } = await openModal({ ...real(), content })
    expect(await texts()).toEqual([
      expect.stringMatching(/Example shirt/),
      expect.stringMatching(/Hidden scarf/),
      expect.stringMatching(/Example trousers.*New/),
    ])
    expect(await summary()).toBe('3 products, 1 new')
    expect(stored).toEqual([])

    await move(user, /^Position of Example trousers/, 2)
    expect(stored).toEqual([
      saved(orderOf(501, [12, [SHIRT, TROUSERS, SCARF]], [11, []])),
    ])
    expect(screen.queryByText('New')).toBeNull()
    expect(await summary()).toBe('3 products')
  })

  it('keeps the place of a missing one, also when others move', async () => {
    serve()
    const content = saved(orderOf(501, [12, [SHIRT, LOST, ...CENTRAS]]))
    const { user, saved: stored } = await openModal({ ...real(), content })
    const [, missing] = await items()
    expect(missing).toHaveTextContent(`Product ${LOST}`)
    expect(missing).toHaveTextContent('Missing in Centra')
    expect(missing).toHaveTextContent('It may be inactive, or outside')
    expect(await summary()).toBe('4 products, 1 missing')

    await move(user, /^Position of Example trousers/, 1)
    expect(stored).toEqual([
      saved(orderOf(501, [12, [TROUSERS, SHIRT, LOST, SCARF]], [11, []])),
    ])
  })

  it('has a new section with everything new, and keeps one that is gone', async () => {
    const network = serve()
    changing(network, ({ sections: [first], ...bundle }) => ({
      ...bundle,
      sections: [
        { ...first, id: 20, products: first?.products.slice(0, 2) },
        first,
      ],
    }))
    const content = saved(
      orderOf(501, [12, [SHIRT, SCARF, TROUSERS]], [9, [LOST]]),
    )
    const { user, saved: stored } = await openModal({ ...real(), content })
    // In Centra's order, whatever the story has.
    expect(await summary(1)).toBe('2 products, 2 new')
    expect(await summary(2)).toBe('3 products')
    expect((await texts(2))[0]).toMatch(/Example shirt/)
    expect(screen.queryByText(`Product ${LOST}`)).toBeNull()

    const field = within(await section(1)).getByRole('textbox', {
      name: /^Position of Hidden scarf/,
    })
    await user.clear(field)
    await user.type(field, '2{Enter}')
    expect(stored).toEqual([
      saved(
        orderOf(
          501,
          [20, [TROUSERS, SCARF]],
          [12, [SHIRT, SCARF, TROUSERS]],
          [9, [LOST]],
        ),
      ),
    ])
  })

  it('has nothing new after a move in any section, also where nothing can move', async () => {
    changing(serve(), ({ sections: [first], ...bundle }) => ({
      ...bundle,
      sections: [
        first,
        { ...first, id: 20, products: first?.products.slice(0, 1) },
        { ...first, id: 21 },
      ],
    }))
    const content = saved(orderOf(501, [12, CENTRAS], [21, [LOST, SHIRT]]))
    const { user, saved: stored } = await openModal({ ...real(), content })
    expect(await summary(2)).toBe('1 product, 1 new')
    expect(await summary(3)).toBe('4 products, 2 new, 1 missing')
    const field = within(await section(1)).getByRole('textbox', {
      name: /^Position of Example shirt/,
    })
    await user.clear(field)
    await user.type(field, '1{Enter}')
    expect(stored).toEqual([
      saved(
        orderOf(
          501,
          [12, [SHIRT, SCARF, TROUSERS]],
          [20, [SCARF]],
          [21, [LOST, SHIRT, SCARF, TROUSERS]],
        ),
      ),
    ])
    expect(screen.queryByText('New')).toBeNull()
  })
})

describe('removing a missing product', () => {
  const other = orderOf(502, [12, [LOST]])
  const content = saved(
    orderOf(501, [12, [SHIRT, LOST, SCARF]], [11, [LOST]]),
    other,
  )
  const without = saved(orderOf(501, [12, [SHIRT, SCARF]], [11, [LOST]]), other)
  const remove = async () => {
    serve()
    const story = await openModal({ ...real(), content })
    const [, missing] = await items()
    await story.user.click(
      within(missing as HTMLElement).getByRole('button', {
        name: `Remove Product ${LOST}`,
      }),
    )
    return story
  }

  it('is only done by the editor, in one section, and is undone', async () => {
    const { user, saved: stored } = await remove()
    expect(stored).toEqual([without])
    // Nobody has ordered the new one yet.
    expect((await texts()).at(-1)).toMatch(/Example trousers.*New/)
    expect(
      await screen.findByText(`Product ${LOST} removed from the order`),
    ).toBeVisible()
    // What moves meanwhile stays where the editor puts it, and the missing one
    // is again after the shirt.
    await move(user, /^Position of Hidden scarf/, 1)
    await user.click(button(/^Undo$/))
    expect(stored.at(-1)).toEqual(
      saved(
        orderOf(501, [12, [SCARF, SHIRT, LOST, TROUSERS]], [11, [LOST]]),
        other,
      ),
    )
    await waitFor(() => expect(announced()).toBe('Undone'))
  })

  it('is still undone after the modal closes', async () => {
    const { user, saved: stored } = await remove()
    await user.click(button(/^Done$/))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(stored.at(-1)).toEqual(content)
  })

  it.each([
    ['product', { product: '999' }],
    ['section', { section: 0 }],
    ['bundle', { bundle: null }],
    ['place', { before: undefined }],
    ['place among others', { before: [SHIRT, 0] }],
    ['time', { until: 9_999_999_999_999 }],
  ])('isn’t undone after that when its %s can’t be read', async (_, change) => {
    const { user } = await remove()
    const key = Object.keys(sessionStorage).find((one) => /undo$/.test(one))
    const left = JSON.parse(sessionStorage.getItem(key ?? '') ?? '')
    expect(left.removed).toHaveLength(1)
    Object.assign(left.removed[0], change)
    sessionStorage.setItem(key ?? '', JSON.stringify(left))
    await user.click(button(/^Done$/))
    await screen.findByRole('button', { name: /^2 custom orders/ })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('gives the focus to the title when the section has no more', async () => {
    serve()
    const { user } = await openModal({ ...real(), content })
    await section(2)
    await user.click(
      within(await section(2)).getByRole('button', { name: /^Remove/ }),
    )
    expect(title()).toHaveFocus()
  })
})

describe('resetting to Centra’s order', () => {
  const mine = orderOf(501, [12, [SHIRT, LOST, SCARF, TROUSERS]], [11, []])
  const other = orderOf(502, [13, [SHIRT]])
  const reset = async () => {
    serve()
    const story = await openModal({ ...real(), content: saved(mine, other) })
    await section(1)
    await story.user.click(button(/^Reset to Centra’s order$/))
    return story
  }

  it('leaves only the other orders, and is undone', async () => {
    const { user, saved: stored } = await reset()
    expect(stored).toEqual([saved(other)])
    expect(await texts()).toEqual([
      expect.stringMatching(/Hidden scarf/),
      expect.stringMatching(/Example trousers/),
      expect.stringMatching(/Example shirt/),
    ])
    expect(button(/^Reset to Centra’s order$/)).toBeDisabled()
    // The button can't be pressed again, and would lose the focus.
    expect(title()).toHaveFocus()

    expect(await screen.findByText('Back to Centra’s order')).toBeVisible()
    await user.click(button(/^Undo$/))
    expect(stored.at(-1)).toEqual(saved(mine, other))
    expect((await texts())[1]).toMatch(`Product ${LOST}`)
  })

  it('is undone after the modal closes', async () => {
    const { user, saved: stored } = await reset()
    await user.click(button(/^Done$/))
    expect(await screen.findByText('Back to Centra’s order')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(stored.at(-1)).toEqual(saved(mine, other))
  })

  it('is undone also when a product moved after it, and leaves one order', async () => {
    const { user, saved: stored } = await reset()
    await move(user, /^Position of Example shirt/, 2)
    expect(stored.at(-1)).toEqual(
      saved(other, orderOf(501, [12, [SCARF, SHIRT, TROUSERS]], [11, []])),
    )
    await user.click(button(/^Undo$/))
    expect(stored.at(-1)).toEqual(saved(mine, other))
  })

  it('takes away the undo of a product that was removed before', async () => {
    serve()
    const { user } = await openModal({ ...real(), content: saved(mine) })
    await section(1)
    await user.click(button(/^Remove Product/))
    await screen.findByText(/removed from the order/)
    await user.click(button(/^Reset to Centra’s order$/))
    await screen.findByText('Back to Centra’s order')
    await waitFor(() =>
      expect(screen.queryByText(/removed from the order/)).toBeNull(),
    )
  })

  it('isn’t offered for a missing bundle, whose order is removed', async () => {
    serve()
    const content = saved(orderOf(612, [1, [LOST]]))
    const { user } = await openModal({ ...real(), content })
    await user.click(await screen.findByRole('button', { name: /^Bundle 612/ }))
    expect(title('Bundle 612')).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Reset/ })).toBeNull()
    expect(document.querySelector('[data-slot=placeholder]')).toBeNull()
  })

  it('is offered for a fixed bundle that was ordered when it wasn’t fixed', async () => {
    serve()
    const { user, saved: stored } = await openModal({
      ...real(),
      content: saved(mine, other),
    })
    await user.click(
      await screen.findByRole('button', { name: /^Example gift/ }),
    )
    await user.click(button(/^Reset to Centra’s order$/))
    expect(stored).toEqual([saved(mine)])
  })
})

describe('each product', () => {
  it('shows its picture, name, variant and number, and where it isn’t sold', async () => {
    serve()
    await openModal(real())
    const [scarf, trousers, shirt] = await items()
    expect(shirt?.querySelector('img')).toHaveAttribute(
      'src',
      'https://example.com/shirt.jpg',
    )
    expect(shirt).toHaveTextContent('Example shirtBlue, EX-101')
    expect(shirt).toHaveTextContent('Not sold in South and Outlet')
    // Without a variant, a screen reader tells it apart by its number.
    expect(trousers).toHaveTextContent('Example trousersEX-102')
    expect(
      within(trousers as HTMLElement).getByRole('button', {
        name: 'Move Example trousers, EX-102, position 2 of 3',
      }),
    ).toBeVisible()
    expect(scarf?.querySelector('img')).toBeNull()
  })

  it('says nothing about markets when the connection doesn’t know them', async () => {
    const network = serve()
    changing(network, ({ sections, ...bundle }) => ({
      ...bundle,
      sections: sections.map((one) => ({
        ...one,
        products: one.products.map(({ hiddenInMarkets: _, ...rest }) => rest),
      })),
    }))
    await openModal(real())
    expect(await section(1)).not.toHaveTextContent('Not sold')
  })

  it('has what show and pricelist add, and nothing else is asked for', async () => {
    const network = serve()
    await openModal(
      real({
        show: 'swatch, category, brand, collection, care',
        pricelist: '8',
      }),
    )
    const [scarf, , shirt] = await items()
    // The addresses of its image and of its file say nothing to an editor.
    expect(shirt).toHaveTextContent(
      'Blue, EX-101 · swatch: #0000ff, Yes · Women / Shirts · Brand 005 · Collection 007 · care: Wash cold',
    )
    expect(shirt?.textContent).toMatch(/20\.00 EUR/)
    expect(scarf).toHaveTextContent('EX-103 · Brand 008')
    const [asked] = askedBundles(network)
    const query = new URL(asked?.url ?? '').searchParams
    expect(Object.fromEntries(query)).toEqual({
      include: 'category,brand,collection',
      attributes: 'swatch,care',
      priceList: '8',
    })
  })

  it('has the rest of show with the Checkout API, which has no attributes', async () => {
    const network = serve({
      env: {
        CENTRA_API: 'checkout',
        CENTRA_ENDPOINT: 'https://centra.example.com/api/checkout',
      },
      centra: answerCheckout,
    })
    const { user } = await openModal(
      real({ show: 'swatch, brand', pricelist: '8' }),
    )
    const [, , shirt] = await items()
    expect(shirt).toHaveTextContent('Blue, EX-101 · Brand 005')
    expect(shirt).not.toHaveTextContent('swatch')
    expect(shirt?.textContent).toMatch(/20\.00 EUR/)
    // Fresh data too.
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
    expect(await items()).toHaveLength(3)
    expect(askedBundles(network).map(({ url }) => new URL(url).search)).toEqual(
      [
        '?include=brand&attributes=swatch&priceList=8',
        '?include=brand&priceList=8',
        '?include=brand&attributes=swatch&priceList=8&fresh=true',
        '?include=brand&priceList=8&fresh=true',
      ],
    )
  })

  it('leaves out what a product doesn’t have, and what says nothing', async () => {
    const element = (value: string) => ({ key: 'text', value })
    changing(serve(), ({ sections: [first], ...bundle }) => ({
      ...bundle,
      sections: [
        {
          ...first,
          products: [
            { id: SHIRT, name: 'Bare', variant: null, productNumber: 'EX-1' },
            {
              ...first?.products[0],
              brand: null,
              collection: null,
              category: null,
              attributes: [
                {
                  name: 'care',
                  elements: [
                    element(' Dry clean '),
                    element(' '),
                    element('http://example.com/care.pdf'),
                    element('Iron cold'),
                  ],
                },
              ],
            },
          ],
        },
      ],
    }))
    await openModal(real({ show: 'brand, collection, category, care' }))
    const details = (await items()).map(
      (item) => item.querySelectorAll('[data-slot=product-row] p')[1],
    )
    expect(details.map((one) => one?.textContent)).toEqual([
      'EX-1',
      'EX-103\u00a0· care: Dry clean, Iron cold',
    ])
  })

  it('has no price and no details without those options', async () => {
    const network = serve()
    await openModal(real())
    expect((await section(1)).textContent).not.toMatch(/EUR|·/)
    const [asked] = askedBundles(network)
    expect(new URL(asked?.url ?? '').search).toBe('')
  })
})

describe('the view', () => {
  it('is rows, and stays as pictures when another bundle is opened', async () => {
    const { user } = await openModal()
    await section(1)
    expect(button(/^Rows$/)).toHaveAttribute('aria-pressed', 'true')
    await user.click(button(/^Pictures$/))
    expect(
      button(/^Move Alder extendable table Oat, TA-1000, position 1 of 5$/),
    ).toBeVisible()
    await user.click(button(/^Sofa refresh/))
    expect(await section(2)).toBeVisible()
    expect(button(/^Pictures$/)).toHaveAttribute('aria-pressed', 'true')
    // Pressing the same one again leaves it.
    await user.click(button(/^Pictures$/))
    expect(button(/^Pictures$/)).toHaveAttribute('aria-pressed', 'true')
  })

  it('has the same products, marks and buttons as pictures', async () => {
    serve()
    const content = saved(orderOf(501, [12, [LOST, SHIRT]]))
    const { user, saved: stored } = await openModal({ ...real(), content })
    await section(1)
    await user.click(button(/^Pictures$/))
    const [missing, shirt, scarf] = await items()
    expect(missing?.textContent).toMatch(
      /Missing in Centra Product 999 It may be/,
    )
    expect(shirt?.textContent).toMatch(/Not sold in South and Outlet/)
    expect(scarf?.textContent).toMatch(/New/)
    await move(user, /^Position of Example shirt/, 1)
    expect(stored.at(-1)).toEqual(
      saved(orderOf(501, [12, [SHIRT, LOST, SCARF, TROUSERS]], [11, []])),
    )
    await user.click(button(/^Remove Product 999$/))
    expect(stored.at(-1)).toEqual(
      saved(orderOf(501, [12, [SHIRT, SCARF, TROUSERS]], [11, []])),
    )
  })
})

describe('while the products are read', () => {
  it('has the shape of the sections that were ordered, and nothing to press', async () => {
    const network = serve()
    answerBundles(network, never)
    // More than what the screen shows.
    const many = Array.from({ length: 40 }, (_, index) => LOST + index)
    await openModal({
      ...real(),
      content: saved(orderOf(501, [12, CENTRAS], [11, many])),
    })
    await screen.findByRole('heading', { level: 2, name: 'Example outfit' })
    const shapes = document.querySelectorAll('[data-slot=placeholder]')
    expect(
      [...shapes].map((one) => one.querySelectorAll('[class*=size-10]').length),
    ).toEqual([3, 16])
    expect(
      document.querySelectorAll('[data-slot=section-header]'),
    ).toHaveLength(2)
    expect(document.querySelector('[aria-busy=true]')).toBeInTheDocument()
    expect(button(/^Reset to Centra’s order$/)).toBeDisabled()
  })

  it('has one section when there is no order', async () => {
    const network = serve()
    answerBundles(network, never)
    await openModal(real())
    await screen.findByRole('heading', { level: 2, name: 'Example outfit' })
    expect(
      document.querySelectorAll('[data-slot=section-header]'),
    ).toHaveLength(1)
  })

  it('reads a bundle once, and only the ones that can be ordered', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await section(1)
    await user.click(button(/^Example gift box/))
    expect(screen.getByText('Nothing to order')).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Rows$/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Reset/ })).toBeNull()
    expect(document.querySelector('[data-slot=placeholder]')).toBeNull()
    expect(document.querySelector('[aria-busy=true]')).toBeNull()
    await user.click(button(/^Example outfit/))
    // At once, because it was already read.
    expect(screen.getByRole('region', { name: 'Section 1' })).toBeVisible()
    expect(askedBundles(network)).toHaveLength(1)
  })
})

describe('a bundle without products', () => {
  const empty = (bundle: Bundle) => ({
    ...bundle,
    sections: bundle.sections.map((one) => ({ ...one, products: [] })),
  })

  it('says that they are added in Centra, and looks again', async () => {
    const network = serve()
    const works = network.answer
    changing(network, empty)
    const { user, events } = await openModal(real())
    expect(
      await screen.findByText('This bundle has no products yet'),
    ).toBeVisible()
    expect(
      screen.getByText(/Add products to its sections in Centra/),
    ).toBeVisible()
    network.answer = works
    await user.click(button(/^Get fresh data$/))
    expect(title()).toHaveFocus()
    expect(document.querySelector('[data-slot=placeholder]')).not.toBeNull()
    expect(await section(1)).toBeVisible()
    expect(askedBundles(network).at(-1)?.url).toMatch(/fresh=true/)
    expect(events).not.toContain('update')
  })

  it('is the same without sections', async () => {
    changing(serve(), (bundle) => ({ ...bundle, sections: [] }))
    await openModal(real())
    expect(
      await screen.findByText('This bundle has no products yet'),
    ).toBeVisible()
  })

  it('still shows the missing ones', async () => {
    changing(serve(), empty)
    const content = saved(orderOf(501, [12, [LOST]]))
    await openModal({ ...real(), content })
    expect(await summary()).toBe('1 product, 1 missing')
  })
})

describe('a bundle that can’t be loaded', () => {
  const content = saved(orderOf(501, [12, [SHIRT, SCARF, TROUSERS]]))

  it.each<[string, Answer, string]>([
    ['no answer', noAnswer, PROXY_PROBLEMS.down],
    [
      'an error of Centra',
      async () =>
        Response.json({ error: { code: 'centra_busy' } }, { status: 503 }),
      PROXY_PROBLEMS.centra,
    ],
    [
      'a bundle that was removed meanwhile',
      async () =>
        Response.json({ error: { code: 'bundle_not_found' } }, { status: 404 }),
      'Centra no longer returns it. It may be inactive, or outside the markets that the proxy allows.',
    ],
    ['no sections', async () => Response.json({ id: 501 }), PROXY_PROBLEMS.url],
    [
      'a section without products',
      async () => Response.json({ id: 501, sections: [{ id: 12 }] }),
      PROXY_PROBLEMS.url,
    ],
    [
      'a section that is nothing',
      async () => Response.json({ id: 501, sections: [null] }),
      PROXY_PROBLEMS.url,
    ],
    [
      'another bundle',
      async () => Response.json({ id: 502, sections: [] }),
      PROXY_PROBLEMS.url,
    ],
    [
      'a bundle whose ID only starts the same',
      async () => Response.json({ id: 50, sections: [] }),
      PROXY_PROBLEMS.url,
    ],
    [
      'a section whose ID isn’t a number',
      async () =>
        Response.json({ id: 501, sections: [{ id: '12', products: [] }] }),
      PROXY_PROBLEMS.url,
    ],
    [
      'a product without an ID',
      async () =>
        Response.json({ id: 501, sections: [{ id: 12, products: [{}] }] }),
      PROXY_PROBLEMS.url,
    ],
  ])(
    'because of %s says why, keeps the order and tries again',
    async (_, answer, says) => {
      const network = serve()
      const works = answerBundles(network, answer)
      const { user, events } = await openModal({ ...real(), content })
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('The bundle can’t be loaded')
      expect(alert).toHaveTextContent(`${says} The order you saved is safe.`)
      expect(button(/^Reset to Centra’s order$/)).toBeDisabled()
      // It is said once, and not over the list too.
      expect(status()).toBe('2 bundles')

      works()
      await user.click(within(alert).getByRole('button', { name: 'Try again' }))
      expect(title()).toHaveFocus()
      expect((await texts())[0]).toMatch(/Example shirt/)
      expect(events).not.toContain('update')
      // The proxy remembers no error, so Centra isn't asked for more.
      expect(askedBundles(network).at(-1)?.url).not.toMatch(/fresh/)
    },
  )

  it('asks once when what isn’t supported is the bundle, and says so', async () => {
    const network = serve()
    answerBundles(network, async () =>
      Response.json({ error: { code: 'unsupported' } }, { status: 501 }),
    )
    await openModal(real({ show: 'brand' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      PROXY_PROBLEMS.unsupported,
    )
    expect(askedBundles(network)).toHaveLength(1)
  })

  it('asks for the attributes once when the error is another one', async () => {
    const network = serve()
    answerBundles(network, noAnswer)
    await openModal(real({ show: 'care' }))
    await screen.findByRole('alert')
    expect(askedBundles(network)).toHaveLength(1)
  })

  it('is loading again after "Try again", and the list isn’t', async () => {
    const network = serve()
    const works = answerBundles(network, noAnswer)
    const { user } = await openModal(real())
    const again = within(await screen.findByRole('alert')).getByRole('button')
    works()
    answerBundles(network, never)
    await user.click(again)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('[data-slot=placeholder]')).not.toBeNull()
    expect(status()).toBe('2 bundles')
  })

  it('says nothing of an order that there isn’t', async () => {
    answerBundles(serve(), noAnswer)
    await openModal(real())
    expect(await screen.findByRole('alert')).not.toHaveTextContent('is safe')
  })
})

describe('fresh data', () => {
  it.each(['/bundles/', '/products?'])(
    'is on its way until %s has answered too',
    async (last) => {
      const network = serve()
      const { user } = await openModal(real())
      await section(1)
      const held = Promise.withResolvers<void>()
      const works = network.answer
      let isOtherDone = false
      network.answer = async (request) => {
        if (request.url.includes(last)) await held.promise
        else isOtherDone = true
        return works(request)
      }
      await user.click(button(/^Get fresh data from Centra$/))
      expect(isOtherDone).toBe(true)
      // Longer than the shortest time that it is shown.
      await new Promise((resolve) => setTimeout(resolve, 600))
      expect(status()).toBe('Getting fresh data…')
      held.resolve()
      await waitFor(() => expect(status()).toBe('2 bundles'))
    },
  )

  it('is also of the open bundle, which stays meanwhile', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await section(1)
    changing(network, ({ sections: [first], ...bundle }) => ({
      ...bundle,
      sections: [{ ...first, products: first?.products.slice(1) }],
    }))
    await user.click(button(/^Get fresh data from Centra$/))
    expect(await items()).toHaveLength(3)
    await waitFor(async () => expect(await items()).toHaveLength(2))
    expect(askedBundles(network).at(-1)?.url).toMatch(/fresh=true/)
  })

  it('is also of the others, when they are opened again', async () => {
    const network = serve()
    makeFlexible(network)
    const { user } = await openModal(real())
    await section(1)
    await user.click(button(/^Example gift box/))
    await section(1)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(status()).toBe('2 bundles'))
    expect(askedBundles(network)).toHaveLength(3)

    const held = Promise.withResolvers<void>()
    const answers = network.answer
    network.answer = async (request) => {
      await held.promise
      return answers(request)
    }
    await user.click(button(/^Example outfit/))
    // What it had before is old, and isn't shown.
    expect(document.querySelector('[data-slot=placeholder]')).not.toBeNull()
    held.resolve()
    expect(await items()).toHaveLength(3)
    expect(askedBundles(network).at(-1)?.url).toMatch(/501\?.*fresh=true/)
  })

  it('that fails for the open bundle says so over the list, and keeps it', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await section(1)
    const works = answerBundles(network, noAnswer)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() =>
      expect(status()).toBe('The proxy stopped answering.Try again'),
    )
    expect(await items()).toHaveLength(3)
    await nextFrame()
    expect(announced()).toBeFalsy()
    works()
    await user.click(button(/^Try again$/))
    await waitFor(() => expect(status()).toBe('2 bundles'))
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
  })

  it('that fails for the list isn’t said to be up to date', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await section(1)
    const works = network.answer
    network.answer = (request) =>
      (request.url.includes('/bundles/') ? works : noAnswer)(request)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(status()).toMatch(/stopped answering/))
    await nextFrame()
    expect(announced()).toBeFalsy()
  })

  it('is said to be there when Centra no longer has the open bundle', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await section(1)
    withoutFirst(network)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(title('Example gift box')).toBeVisible())
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
  })

  it('is said to be there when an empty bundle was asked for again meanwhile', async () => {
    const network = serve()
    changing(network, (bundle) => ({ ...bundle, sections: [] }))
    const { user } = await openModal(real())
    const again = await screen.findByRole('button', { name: 'Get fresh data' })
    await user.click(button(/^Get fresh data from Centra$/))
    const held = Promise.withResolvers<void>()
    const works = network.answer
    answerBundles(network, async (request) => {
      await held.promise
      return works(request)
    })
    await user.click(again)
    await waitFor(() => expect(status()).toBe('2 bundles'))
    await nextFrame()
    // It can still fail.
    expect(announced()).toBeFalsy()
    held.resolve()
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
  })

  it('isn’t said to be there when the bundle that takes its place fails', async () => {
    const network = serve()
    makeFlexible(network)
    const { user } = await openModal(real())
    await section(1)
    withoutFirst(network)
    answerBundles(network, noAnswer)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(title('Example gift box')).toBeVisible())
    await screen.findByRole('alert')
    await nextFrame()
    expect(announced()).toBeFalsy()
  })

  it('that failed isn’t said to be there when another bundle is opened', async () => {
    const network = serve()
    makeFlexible(network)
    const { user } = await openModal(real())
    await section(1)
    const works = answerBundles(network, noAnswer)
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(status()).toMatch(/stopped answering/))
    works()
    await user.click(button(/^Example gift box/))
    await section(1)
    expect(status()).toBe('2 bundles')
    await nextFrame()
    expect(announced()).toBeFalsy()
  })

  it('is said to be there also when no bundle is open that is read', async () => {
    const network = serve()
    const { user } = await openModal(real())
    await user.click(
      await screen.findByRole('button', { name: /^Example gift/ }),
    )
    const before = network.asked.length
    await user.click(button(/^Get fresh data from Centra$/))
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
    // Only the products are asked for.
    const asked = network.asked.slice(before).map(({ url }) => url)
    expect(asked.every((url) => url.includes('/products?'))).toBe(true)
  })

  it('isn’t replaced by an older answer that comes late', async () => {
    const network = serve()
    const old = Promise.withResolvers<Response>()
    const works = answerBundles(network, () => old.promise)
    const { user } = await openModal(real())
    await screen.findByRole('heading', { level: 2, name: 'Example outfit' })
    works()
    await user.click(button(/^Get fresh data from Centra$/))
    expect(await items()).toHaveLength(3)
    old.resolve(Response.json({ id: 501, sections: [] }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(await items()).toHaveLength(3)
  })
})
