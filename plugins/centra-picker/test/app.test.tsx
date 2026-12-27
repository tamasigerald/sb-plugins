import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { leave, leavePlace } from 'ui/lib/previous-page'
import { describe, expect, it, vi } from 'vitest'
import { version } from '../package.json'
import { App } from '../src/app'
import {
  type Answer,
  never,
  noAnswer,
  PROXY,
  passMinute,
  serve,
} from './network'
import {
  button,
  header,
  heard,
  open,
  row,
  rows,
  saveOf,
  shown,
  wait,
} from './open'
import { openStory, type Story } from './storyblok'

const TYPES = 'product,category,brand,collection'
const modal = () => screen.findByRole('main')
const problem = (says: RegExp) =>
  waitFor(() => expect(header()).toHaveAccessibleName(says))
const arrived = () =>
  waitFor(() =>
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false'),
  )

describe('each type', () => {
  it.each([
    {
      type: 'product' as const,
      ids: [101, 501],
      names: [
        /^Example shirtBlue, EX-101Not sold in South and Outlet$/,
        /^Example outfitEX-501Not sold in Outlet$/,
      ],
      count: '2 products',
    },
    {
      type: 'category' as const,
      ids: [3, 1],
      names: [/^Women \/ Shirts$/, /^Category 001$/],
      count: '2 categories',
    },
    {
      type: 'brand' as const,
      ids: [5],
      names: [/^Brand 005$/],
      count: '1 brand',
    },
    {
      type: 'collection' as const,
      ids: [7, 2],
      names: [/^Collection 007$/, /^Collection 002$/],
      count: '2 collections',
    },
  ])('shows what is picked, in its order: $type', async (one) => {
    serve()
    const { saved } = open({
      content: saveOf(one.type, ...one.ids),
      options: { types: one.type },
    })
    expect(rows()).toHaveLength(one.ids.length)
    expect(header()).toHaveAccessibleName(
      `${one.count} Open to change them or add more`,
    )
    await arrived()
    for (const [index, name] of one.names.entries())
      expect(shown()[index]).toMatch(name)
    // Only a product has one, or an icon in its place.
    const hasPicture = row(1).querySelector('[data-slot=picture]') !== null
    expect(hasPicture).toBe(one.type === 'product')
    expect(saved).toEqual([])
  })

  it('shows a selection of a type that the field no longer takes', async () => {
    serve()
    open({ content: saveOf('brand', 5), options: { types: 'category' } })
    await arrived()
    expect(shown()).toEqual(['Brand 005'])
  })
})

describe('until the data arrives', () => {
  it('has one row for each ID, which can already be removed', async () => {
    serve().answer = never
    const { user, saved } = open({ content: saveOf('product', 101, 102) })
    expect(rows()).toHaveLength(2)
    expect(row(1).querySelector('[data-slot=skeleton]')).toBeInTheDocument()
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
    await user.click(button('Remove Product 101'))
    expect(saved).toEqual([saveOf('product', 102)])
  })

  it('has the names that the story has', () => {
    serve().answer = never
    open({ content: saveOf('product', { id: 101, name: 'Old shirt' }, 102) })
    expect(shown()).toEqual(['Old shirt', ''])
  })

  it('keeps the place of the field before Storyblok answers', () => {
    openStory()
    vi.stubGlobal('parent', { postMessage() {} })
    const { container } = render(<App />)
    expect(container.querySelector('[data-slot=field]')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('when nothing is picked', () => {
  it('says how many are needed, of which types', () => {
    serve()
    open({ options: { types: 'product,category', min: '2' } })
    expect(header()).toHaveAccessibleName(
      'Pick at least 2 items Choose products or categories',
    )
  })

  it('doesn’t ask for the first one when an option is wrong', () => {
    serve()
    open({ options: { min: 'two' } })
    expect(screen.getByText('No products')).toBeVisible()
    cleanup()
    open({ options: { types: TYPES, min: '2', max: 'three' } })
    expect(screen.getByText('No items')).toBeVisible()
  })

  it.each([
    ['', /^Pick the first product Choose what shoppers see/],
    ['brand', /^Pick the first brand /],
    [
      TYPES,
      /^Pick the first item Choose products, categories, brands or collections$/,
    ],
  ])(
    'says what can be picked, with the types "%s", and opens the picker',
    async (types, says) => {
      serve()
      const { user, saved } = open({ options: { types } })
      expect(header()).toHaveAccessibleName(says)
      expect(screen.queryByRole('list')).toBeNull()
      await user.click(header())
      expect(await modal()).toBeVisible()
      expect(saved).toEqual([])
    },
  )
})

describe('removing', () => {
  it('can be undone, in the place that it had', async () => {
    serve()
    const { user, saved } = open({ content: saveOf('category', 1, 2, 3) })
    await arrived()
    await user.click(button('Remove Category 002'))
    expect(shown()).toEqual(['Category 001', 'Women / Shirts'])
    expect(saved.at(-1)).toEqual(saveOf('category', 1, 3))
    expect(screen.getByText('Category 002 removed')).toBeInTheDocument()

    await user.click(button('Undo'))
    expect(shown()).toEqual(['Category 001', 'Category 002', 'Women / Shirts'])
    expect(saved.at(-1)).toEqual(saveOf('category', 1, 2, 3))
    await heard('Category 002 is back')
  })

  it('leaves the field empty after the last one, and gives it the focus', async () => {
    serve()
    const { user, saved } = open({ content: saveOf('product', 101) })
    await arrived()
    button(/^Remove Example shirt/).focus()
    await user.keyboard('{Enter}')
    expect(header()).toHaveAccessibleName(/^Pick the first product/)
    expect(header()).toHaveFocus()
    expect(saved).toEqual([saveOf('product')])
    await user.click(button('Undo'))
    expect(rows()).toHaveLength(1)
  })

  it('leaves the focus where it is when the list didn’t have it', async () => {
    serve()
    open({ content: saveOf('category', 1) })
    await arrived()
    // As Safari does, a press gives no focus.
    fireEvent.click(button('Remove Category 001'))
    expect(rows()).toHaveLength(0)
    expect(document.body).toHaveFocus()
  })

  it('leaves nothing to order when one is left', async () => {
    serve()
    const { user } = open({ content: saveOf('category', 1, 2) })
    await arrived()
    expect(button(/^Move Category 001/)).toBeEnabled()
    await user.click(button('Remove Category 002'))
    expect(button(/^Move Category 001/)).toBeDisabled()
  })

  it('gives the focus to the item that takes its place', async () => {
    serve()
    const { user } = open({ content: saveOf('category', 1, 2, 3) })
    await arrived()
    button('Remove Category 001').focus()
    await user.keyboard('{Enter}')
    expect(button(/^Move Category 002/)).toHaveFocus()
  })

  it('can still be undone in the page of the modal, and after it', async () => {
    serve()
    const { user, saved } = open({ content: saveOf('category', 1, 2, 3) })
    await arrived()
    await user.click(button('Remove Category 002'))
    await user.click(header())
    await modal()
    expect(await screen.findByText('Category 002 removed')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(rows()).toHaveLength(2))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(saved.at(-1)).toEqual(saveOf('category', 1, 2, 3))
  })

  it('has no undo once the story has something else', async () => {
    serve()
    const { user, change, saved } = open({
      content: saveOf('category', 1, 2, 3),
    })
    await arrived()
    await user.click(button('Remove Category 002'))
    await wait()
    change({ content: saveOf('category', 9) })
    await waitFor(() => expect(rows()).toHaveLength(1))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(),
    )
    expect(saved).toHaveLength(1)
  })
})

describe('a missing item', () => {
  it('keeps its place, is marked, and is only removed by the editor', async () => {
    serve()
    const { user, saved } = open({ content: saveOf('product', 102, 104, 101) })
    await arrived()
    expect(shown()[1]).toBe('Product 104Missing in Centra')
    expect(header()).toHaveAccessibleName(
      /^3 products 1 missing, maybe inactive or outside the proxy’s markets\.$/,
    )
    expect(saved).toEqual([])
    await user.click(button('Remove Product 104'))
    expect(saved).toEqual([saveOf('product', 102, 101)])
    expect(header()).toHaveAccessibleName(/^2 products Open to change/)
  })

  it('has the name that the story has of it, and doesn’t lose it', async () => {
    serve()
    const old = { id: 104, uri: 'hat', name: 'Old hat', productNumber: 'H1' }
    const { user, saved } = open({
      content: saveOf('product', 101, old),
      options: { save: 'uri,name,productNumber' },
    })
    await arrived()
    expect(shown()[1]).toBe('Old hatMissing in CentraH1')
    await user.click(button(/^Remove Example shirt/))
    expect(saved).toEqual([saveOf('product', old)])
  })

  it('has its ID next to a name without a product number', async () => {
    serve()
    open({ content: saveOf('product', { id: 104, name: 'Old hat' }) })
    await arrived()
    expect(shown()).toEqual(['Old hatMissing in CentraProduct 104'])
  })

  it('is one with an ID that Centra can’t have, and the others are read', async () => {
    serve()
    open({ content: saveOf('brand', 2 ** 40, 5) })
    await arrived()
    expect(shown()).toEqual([`Brand ${2 ** 40}Missing in Centra`, 'Brand 005'])
  })
})

it('reads more items than the proxy gives at once', async () => {
  const network = serve()
  const ids = Array.from({ length: 101 }, (_, index) => index + 1)
  open({ content: saveOf('brand', ...ids) })
  await arrived()
  expect(shown().at(-1)).toBe('Brand 101')
  expect(
    network.asked.filter(({ url }) => url.includes('/brands?')),
  ).toHaveLength(2)
})

describe('the limits', () => {
  const LIMITS = { types: 'category', min: '2', max: '3' }

  it.each([
    [[], /^Pick the first category Pick at least 2 categories\.$/],
    [[1], /^1 category Pick at least 2 categories\.$/],
    [[1, 2], /^2 categories Open to change/],
    [[1, 2, 3], /^3 categories Open to change/],
    [
      [1, 2, 3, 4, 5],
      /^5 categories Only 3 categories are allowed\. Remove 2\.$/,
    ],
  ])('are explained with %j, and the picker still opens', async (ids, says) => {
    serve()
    const { user } = open({
      content: saveOf('category', ...ids),
      options: LIMITS,
    })
    expect(header()).toHaveAccessibleName(says)
    await user.click(header())
    expect(await modal()).toBeVisible()
  })

  it('are said when a change breaks them, and what is left is saved', async () => {
    serve()
    const { user, saved } = open({
      content: saveOf('category', 1, 2),
      options: LIMITS,
    })
    await arrived()
    await user.click(button('Remove Category 001'))
    await heard('Pick at least 2 categories.')
    expect(saved).toEqual([saveOf('category', 2)])
  })

  it.each([
    [{ min: '5' }, 'Pick 3 more.'],
    [{ max: '1' }, 'Remove 1.'],
  ])('leave room for why an item is missing: %j', async (options, says) => {
    serve()
    open({ content: saveOf('product', 101, 104), options })
    await problem(
      new RegExp(`^2 products ${says} 1 missing, maybe inactive or not sold`),
    )
  })

  it('aren’t said when the field opens, and are when they break again', async () => {
    serve()
    const { user, change } = open({
      content: saveOf('category', 1),
      options: LIMITS,
    })
    await arrived()
    await wait()
    const said = () => document.querySelector('#announcements')?.textContent
    expect(said() ?? '').toBe('')
    change({ content: saveOf('category', 1, 2) })
    await waitFor(() => expect(rows()).toHaveLength(2))
    await arrived()
    await user.click(button('Remove Category 002'))
    await heard('Pick at least 2 categories.')
    // Nothing takes the place of this once the limit is right.
    await user.click(button('Undo'))
    await heard('Category 002 is back')
  })

  it('come after what keeps the picker closed', async () => {
    serve().answer = noAnswer
    open({ content: saveOf('category', 1), options: LIMITS })
    await problem(/^1 category No proxy answers/)
  })

  it('say one in the singular', () => {
    serve()
    open({ content: saveOf('brand', 1, 2), options: { max: '1' } })
    expect(header()).toHaveAccessibleName(/Only 1 brand is allowed\. Remove 1/)
  })
})

describe('the option save', () => {
  const change = async (story: Story) => {
    const { user, saved } = open(story)
    await arrived()
    const [last] = screen.getAllByRole('button', { name: /^Remove/ }).slice(-1)
    expect(saved).toEqual([])
    if (last) await user.click(last)
    return saved
  }

  it.each([
    [
      'product' as const,
      [101, 102],
      {
        id: 101,
        uri: 'example-shirt-blue',
        name: 'Example shirt',
        productNumber: 'EX-101',
      },
    ],
    [
      'category' as const,
      [3, 1],
      { id: 3, uri: 'women/shirts', name: 'Shirts' },
    ],
    ['brand' as const, [5, 1], { id: 5, uri: 'brand-5', name: 'Brand 005' }],
    [
      'collection' as const,
      [7, 1],
      { id: 7, uri: 'collection-7', name: 'Collection 007' },
    ],
  ])(
    'adds what the type has, once something changes: %s',
    async (type, ids, item) => {
      serve()
      // A field of several types ignores what the type of the selection lacks.
      const options = { types: TYPES, save: 'uri,name,productNumber' }
      const saved = await change({ content: saveOf(type, ...ids), options })
      expect(saved).toEqual([saveOf(type, item)])
    },
  )

  it('saves only what it says, and writes an old copy again', async () => {
    serve()
    const saved = await change({
      content: saveOf('product', { id: 101, uri: 'old', name: 'Old' }, 102),
      options: { save: 'uri' },
    })
    expect(saved).toEqual([
      saveOf('product', { id: 101, uri: 'example-shirt-blue' }),
    ])
  })

  it('saves only the ID without it', async () => {
    serve()
    const saved = await change({
      content: saveOf('product', { id: 101, uri: 'old' }, 102),
    })
    expect(saved).toEqual([saveOf('product', 101)])
  })

  it('leaves every copy as it is when it is wrong', async () => {
    serve()
    const item = { id: 101, uri: 'old', name: 'Old' }
    const saved = await change({
      content: saveOf('product', item, 102),
      options: { save: 'price' },
    })
    expect(saved).toEqual([saveOf('product', item)])
  })

  it('keeps a copy whose data didn’t arrive', async () => {
    serve().answer = noAnswer
    const item = { id: 101, uri: 'old' }
    const { user, saved } = open({
      content: saveOf('product', item, 102),
      options: { save: 'uri' },
    })
    await problem(/No proxy answers/)
    await user.click(button('Remove Product 102'))
    expect(saved).toEqual([saveOf('product', item)])
  })
})

describe('the options show and pricelist', () => {
  it('add data to each product, and custom attributes too', async () => {
    serve()
    open({
      content: saveOf('product', 101),
      options: {
        types: TYPES,
        show: 'brand,collection,category,care,nothing',
        pricelist: '9',
      },
    })
    await arrived()
    expect(shown()[0]).toBe(
      'Example shirtBlue, EX-101 · Brand 005 · Collection 007 · Women / Shirts · care: Wash coldNot sold in South and Outlet10.00 EUR',
    )
  })

  it.each(['category', 'brand', 'collection'] as const)(
    'are ignored by a %s of a field that also takes products',
    async (type) => {
      const network = serve()
      open({
        content: saveOf(type, 3),
        options: { types: TYPES, show: 'brand,care', pricelist: '9' },
      })
      await arrived()
      expect(shown()[0]).toMatch(/^(Women \/ Shirts|Brand 003|Collection 003)$/)
      for (const { url } of network.asked)
        expect(url).not.toMatch(/include|attributes|priceList/)
    },
  )

  it('leave out what the Checkout API doesn’t have', async () => {
    const network = serve()
    const answer = network.answer
    network.answer = async (request) => {
      const { pathname, searchParams } = new URL(request.url)
      if (pathname.endsWith('/health'))
        return Response.json({ ok: true, supports: { attributes: false } })
      return searchParams.has('attributes')
        ? Response.json({ error: { code: 'unsupported' } }, { status: 501 })
        : answer(request)
    }
    open({
      content: saveOf('product', 101),
      options: { show: 'brand,care', pricelist: '9' },
    })
    await arrived()
    expect(shown()[0]).toMatch(/^Example shirtBlue, EX-101 · Brand 005Not/)
    expect(header()).toHaveAccessibleName(/Open to change/)
  })
})

describe('a wrong option', () => {
  it.each([
    [
      { environment: 'staging' },
      /option environment is wrong.*production or qa/,
    ],
    [{ types: 'campaign' }, /option types is wrong.*product, category, brand/],
    [{ types: 'brand', show: 'brand' }, /option show is wrong.*leave it empty/],
    [
      { types: 'category', save: 'productNumber' },
      /option save is wrong.*uri and name/,
    ],
    [{ min: 'two' }, /option min is wrong.*from 1 to 10000/],
    [{ min: '3', max: '2' }, /min is higher than max/],
  ])('is explained with the values it accepts: %j', async (options, says) => {
    serve()
    const { user, saved } = open({
      content: saveOf('category', 1, 2),
      options,
    })
    expect(screen.getByText(says)).toBeVisible()
    expect(screen.getByText('2 categories')).toBeVisible()
    // Nothing that is pressed there can correct it.
    expect(screen.queryByRole('button', { name: /2 categories/ })).toBeNull()
    await heard(says)
    await user.click(
      screen.getAllByRole('button', { name: /^Remove/ })[0] as Element,
    )
    expect(saved).toEqual([saveOf('category', 2)])
  })

  it('asks no other environment for the data', async () => {
    const network = serve()
    open({
      content: saveOf('category', 1),
      options: { environment: 'staging' },
    })
    await wait()
    expect(network.asked).toEqual([])
    expect(shown()).toEqual(['Category 1'])
  })
})

describe('saved data that can’t be used', () => {
  it.each([
    [{ format: 1, bundles: [] }, /can’t be read.*developer/],
    [{ format: 2, picks: [] }, /newer version of this plugin.*update it/],
  ])('is explained and left as it is: %j', async (content, says) => {
    const network = serve()
    const { saved } = open({ content })
    expect(screen.getByText(says)).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
    await wait()
    expect(network.asked).toEqual([])
    expect(saved).toEqual([])
  })
})

describe('an error', () => {
  const page = (type = 'text/html') =>
    new Response('<!doctype html>', { headers: { 'Content-Type': type } })
  type Case = [
    name: string,
    says: RegExp,
    settings?: Parameters<typeof serve>[0],
    more?: { answer?: Answer; story?: Story },
  ]
  const CASES: Case[] = [
    ['no answer', /No proxy answers\. Try again/, {}, { answer: noAnswer }],
    ['a page', /No proxy found/, {}, { answer: async () => page() }],
    [
      'JSON that isn’t the proxy’s',
      /No proxy found/,
      {},
      { answer: async () => Response.json({ hello: 'world' }) },
    ],
    [
      'items that aren’t the proxy’s',
      /No proxy found/,
      {},
      { answer: async () => Response.json({ items: [{ id: 101, name: {} }] }) },
    ],
    [
      'access denied',
      /refused access.*add this space/,
      {},
      { story: { token: 'other-preview-token' } },
    ],
    [
      'the public token',
      /refused access/,
      {},
      { story: { token: 'public-token' } },
    ],
    [
      'no preview token',
      /no preview token.*A space admin/,
      {},
      { story: { token: null } },
    ],
    [
      'no QA in the proxy',
      /QA isn’t set up in the proxy/,
      { env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined } },
      { story: { options: { environment: 'qa' } } },
    ],
    [
      'a wrong setting',
      /isn’t set up right/,
      { env: { CENTRA_TOKEN: undefined } },
    ],
    [
      'a Centra that doesn’t answer',
      /Centra doesn’t answer/,
      { centra: noAnswer },
    ],
    [
      'a Storyblok that doesn’t answer',
      /Storyblok didn’t confirm/,
      { storyblok: noAnswer },
    ],
  ]

  it.each(CASES)(
    'explains %s, and the rows stay with their IDs, to be ordered and removed',
    async (_, says, settings, { answer, story } = {}) => {
      const network = serve(settings)
      if (answer) network.answer = answer
      const { user, saved } = open({
        content: saveOf('product', 101, 102),
        ...story,
      })
      await problem(says)
      expect(header()).toHaveAccessibleName(/^2 products.*Try again$/)
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
      await heard(says)
      expect(shown()).toEqual(['Product 101', 'Product 102'])
      expect(saved).toEqual([])
      expect(button(/^Move Product 101/)).toBeEnabled()
      await user.click(button('Remove Product 101'))
      expect(saved).toEqual([saveOf('product', 102)])
    },
  )

  it.each(CASES.filter(([name]) => !name.startsWith('items')))(
    'explains %s when nothing is picked',
    async (_, says, settings, { answer, story } = {}) => {
      const network = serve(settings)
      if (answer) network.answer = answer
      open(story)
      await problem(says)
      expect(header()).toHaveAccessibleName(/^No products/)
    },
  )

  it('goes away when trying again works, with the token of now', async () => {
    const network = serve()
    const { user, change } = open({
      content: saveOf('product', 101),
      token: 'expired',
    })
    await problem(/refused/)
    change({ token: 'sb_cpt_editor' })
    await user.click(header())
    expect(header()).toHaveAccessibleName(/Trying…$/)
    await problem(/Open to change/)
    await heard('It works again')
    expect(shown()[0]).toMatch(/^Example shirt/)
    expect(network.asked.at(-1)?.headers.get('Authorization')).toBe(
      'Bearer sb_cpt_editor',
    )
  })

  it('of too many requests goes away when the minute ends', async () => {
    const network = serve()
    await network.reachLimit()
    const { user } = open({ content: saveOf('product', 101) })
    await problem(/Too many requests\. Try again in a minute\.Try again$/)
    await heard(/^Too many requests\. Try again in a minute\.$/)

    passMinute()
    await user.click(header())
    await problem(/Open to change/)
    expect(shown()[0]).toMatch(/^Example shirt/)
  })

  it('is still there after the modal, without asking when nothing is picked', async () => {
    const network = serve()
    network.answer = noAnswer
    const { user, change } = open()
    await problem(/No proxy answers/)
    network.answer = never
    const before = network.asked.length
    // It can't be opened with an error, but it can have arrived meanwhile.
    leavePlace('modal')
    cleanup()
    change({})
    render(<App />)
    await problem(/^No products No proxy answers/)
    await wait()
    expect(network.asked).toHaveLength(before)
    await user.click(header())
    await heard('Trying…')
  })

  it('can be tried again as many times as it fails', async () => {
    const network = serve()
    network.answer = noAnswer
    const { user } = open({ content: saveOf('product', 101) })
    await problem(/Try again$/)
    const before = network.asked.length
    for (const times of [2, 3]) {
      await user.click(header())
      await waitFor(() => expect(network.asked).toHaveLength(before * times))
      await problem(/Try again$/)
    }
  })

  it('of other options isn’t being tried', async () => {
    const network = serve()
    network.answer = noAnswer
    const { user, change } = open({ content: saveOf('product', 101) })
    await problem(/Try again$/)
    network.answer = (request) =>
      request.url.includes('/qa/') ? noAnswer(request) : never(request)
    await user.click(header())
    expect(header()).toHaveAccessibleName(/Trying…$/)
    change({ options: { proxyUrl: PROXY, environment: 'qa' } })
    await problem(/QA.*Try again$/)
  })

  describe('that is being tried when the options change', () => {
    const PRODUCTION = { proxyUrl: PROXY, updates: 'off' }
    /** What is asked to production waits for `answerOld`. */
    const changeWhileTrying = async () => {
      const network = serve()
      network.answer = noAnswer
      const page = open({ content: saveOf('product', 101) })
      await problem(/Try again$/)
      const old = Promise.withResolvers<void>()
      network.answer = async (request) => {
        if (!request.url.includes('/qa/')) await old.promise
        return noAnswer(request)
      }
      await page.user.click(header())
      page.change({ options: { ...PRODUCTION, environment: 'qa' } })
      await problem(/ QA /)
      const answerOld = async () => {
        old.resolve()
        // Longer than the shortest time that something is tried.
        await wait(500)
      }
      return { ...page, network, answerOld }
    }

    it('can be tried again when they come back', async () => {
      const { user, change, answerOld } = await changeWhileTrying()
      await answerOld()
      change({ options: PRODUCTION })
      await problem(/^1 product No proxy answers.*Try again$/)
      await user.click(header())
      expect(header()).toHaveAccessibleName(/Trying…$/)
      await heard('Trying…')
      await heard(/No proxy answers/)
    })

    it('leaves the new ones being tried when it ends', async () => {
      const { user, network, answerOld } = await changeWhileTrying()
      await problem(/Try again$/)
      network.answer = (request) =>
        request.url.includes('/qa/') ? never(request) : noAnswer(request)
      await user.click(header())
      await answerOld()
      expect(header()).toHaveAccessibleName(/QA.*Trying…$/)
    })
  })

  it('of an item that is gone doesn’t count until it is back', async () => {
    const network = serve()
    const answer = network.answer
    const old = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (!request.url.endsWith('ids=1')) return answer(request)
      await old.promise
      return noAnswer(request)
    }
    const { change } = open({ content: saveOf('brand', 1) })
    await wait()
    change({ content: saveOf('brand', 2) })
    await waitFor(() => expect(shown()).toEqual(['Brand 002']))
    old.resolve()
    await wait()
    expect(header()).toHaveAccessibleName(/Open to change/)
    expect(shown()).toEqual(['Brand 002'])
    expect(document.querySelector('#announcements')?.textContent ?? '').toBe('')
    change({ content: saveOf('brand', 1) })
    await problem(/No proxy answers/)
  })

  it('of an item that is gone isn’t said while the next one loads', async () => {
    const network = serve()
    const old = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (request.url.includes('ids=2')) return never(request)
      await old.promise
      return noAnswer(request)
    }
    const { change } = open({ content: saveOf('brand', 1) })
    await wait()
    change({ content: saveOf('brand', 2) })
    await wait()
    old.resolve()
    await wait()
    expect(document.querySelector('#announcements')?.textContent ?? '').toBe('')
  })

  it.each<[string, Answer]>([
    ['fails', noAnswer],
    ['misses an item', async () => Response.json({ items: [] })],
  ])(
    'is over when what was read during the try works, and the try %s',
    async (_, late) => {
      const network = serve()
      const { answer } = network
      network.answer = noAnswer
      const { user } = open({ content: saveOf('brand', 5, 6) })
      await problem(/No proxy answers/)
      await user.click(button('Remove Brand 5'))
      const old = Promise.withResolvers<void>()
      network.answer = async (request) => {
        if (!request.url.endsWith('ids=6')) return answer(request)
        await old.promise
        return late(request)
      }
      await user.click(header())
      await user.click(button('Undo'))
      await waitFor(() => expect(shown()).toEqual(['Brand 005', 'Brand 006']))
      old.resolve()
      await heard('It works again')
      expect(shown()).toEqual(['Brand 005', 'Brand 006'])
      expect(header()).toHaveAccessibleName(/Open to change/)
    },
  )

  it('is tried again once at a time, and not by removing an item', async () => {
    const network = serve()
    network.answer = noAnswer
    const { user } = open({ content: saveOf('product', 101, 102) })
    await problem(/No proxy answers/)
    const before = network.asked.length
    await user.click(button('Remove Product 101'))
    await wait()
    expect(network.asked).toHaveLength(before)
    network.answer = never
    await user.dblClick(header())
    expect(network.asked).toHaveLength(before * 2)
  })

  describe('of an item that isn’t in the story for a moment', () => {
    it('doesn’t leave it loading when others work', async () => {
      const network = serve()
      const { answer } = network
      network.answer = noAnswer
      const { change } = open({ content: saveOf('product', 101) })
      await problem(/No proxy answers/)
      network.answer = answer
      change({ content: saveOf('product', 102) })
      await problem(/Open to change/)
      change({ content: saveOf('product', 101) })
      await waitFor(() => expect(shown()[0]).toMatch(/^Example shirt/))
    })

    it('doesn’t leave it loading when it is undone after a try', async () => {
      const network = serve()
      const { answer } = network
      network.answer = noAnswer
      const { user } = open({ content: saveOf('product', 101, 102) })
      await problem(/No proxy answers/)
      await user.click(button('Remove Product 101'))
      network.answer = answer
      await user.click(header())
      await heard('It works again')
      await user.click(button('Undo'))
      await waitFor(() => expect(shown()[0]).toMatch(/^Example shirt/))
    })
  })

  it('is only of the options of now', async () => {
    const network = serve()
    const old = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (request.url.includes('/qa/')) return never(request)
      await old.promise
      return noAnswer(request)
    }
    const { change } = open({ content: saveOf('product', 101) })
    change({ options: { proxyUrl: PROXY, environment: 'qa' } })
    old.resolve()
    await wait()
    expect(header()).toHaveAccessibleName(/^1 product QA Open to change/)
  })
})

describe('other options', () => {
  const QA = { proxyUrl: PROXY, environment: 'qa' }

  it('take away what the old address gave', async () => {
    const network = serve()
    const { change } = open({ content: saveOf('product', 101) })
    await arrived()
    network.answer = noAnswer
    change({ options: QA })
    await problem(/No proxy answers/)
    expect(shown()).toEqual(['Product 101'])
  })

  it('keep what they gave when the old address answers later', async () => {
    const network = serve()
    const answer = network.answer
    const old = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (!request.url.includes('/qa/')) await old.promise
      return answer(request)
    }
    const { change } = open({ content: saveOf('product', 101) })
    change({ options: QA })
    await waitFor(() => expect(shown()[0]).toMatch(/^QA example shirt/))
    old.resolve()
    await wait()
    expect(shown()[0]).toMatch(/^QA example shirt/)
  })
})

describe('what the connection doesn’t support', () => {
  /** Without them, the health fails. */
  const without = (supports?: object) => {
    const network = serve()
    const answer = network.answer
    network.answer = async (request) => {
      const { pathname } = new URL(request.url)
      if (pathname.endsWith('/health'))
        return supports
          ? Response.json({ ok: true, supports })
          : new Response('', { status: 500 })
      return /brands|collections/.test(pathname)
        ? Response.json({ error: { code: 'unsupported' } }, { status: 501 })
        : answer(request)
    }
    return network
  }

  it('isn’t offered', async () => {
    without({ brands: false })
    open({ options: { types: TYPES } })
    await problem(/Choose products, categories or collections$/)
  })

  it('is known after the modal, and when the health fails later', async () => {
    const network = without({ brands: false })
    const answer = network.answer
    const { user, change } = open({ options: { types: 'product,brand' } })
    await problem(/^Pick the first product /)
    const health = () =>
      network.asked.filter(({ url }) => url.endsWith('/health')).length
    const before = health()
    await user.click(header())
    expect(await modal()).toHaveAccessibleName('Pick products')
    await user.keyboard('{Escape}')
    await problem(/^Pick the first product /)
    expect(health()).toBe(before)

    network.answer = async (request) =>
      request.url.endsWith('/health')
        ? new Response('', { status: 500 })
        : answer(request)
    change({ content: saveOf('product', 101) })
    await arrived()
    change({ content: saveOf('product') })
    await problem(/^Pick the first product /)
  })

  it('says nothing of a type of which nothing is picked', async () => {
    without({ brands: false })
    open({ options: { types: 'brand,product' } })
    await problem(/^Pick the first product /)
    await wait()
    expect(document.querySelector('#announcements')?.textContent ?? '').toBe('')
  })

  it('is explained when it is the only type', async () => {
    without({ brands: false })
    open({ options: { types: 'brand' } })
    await problem(/^No brands The proxy has no brands\. Ask your/)
    await heard(/The proxy has no brands/)
  })

  describe('and is picked, while other types are offered', () => {
    const story = {
      content: saveOf('brand', 5),
      options: { types: 'product,brand' },
    }
    const hasNoBrands =
      /^1 brand This API has no brands\. Pick something else\.$/

    it.each([
      ['the health', { brands: false }],
      ['only the brands', undefined],
    ])('is explained by %s, and the picker opens', async (_, supports) => {
      without(supports)
      const { user } = open(story)
      await problem(hasNoBrands)
      await heard(/Pick something else/)
      expect(shown()).toEqual(['Brand 5'])
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
      await user.click(header())
      expect(await modal()).toHaveAccessibleName('Pick products')
    })

    it('isn’t said when it is removed before the answer', async () => {
      const network = without({ brands: false })
      const { answer } = network
      const slow = Promise.withResolvers<void>()
      network.answer = async (request) => {
        await slow.promise
        return answer(request)
      }
      const { user } = open(story)
      await user.click(button('Remove Brand 5'))
      slow.resolve()
      await problem(/^Pick the first product /)
      await wait()
      const said = document.querySelector('#announcements')?.textContent
      expect(said ?? '').not.toMatch(/no brands/)
    })

    it('is no error without it, and is one again with its undo', async () => {
      without({ brands: false })
      const { user } = open(story)
      await problem(hasNoBrands)
      await user.click(button('Remove Brand 5'))
      expect(header()).toHaveAccessibleName(/^Pick the first product Choose/)
      await user.click(button('Undo'))
      expect(header()).toHaveAccessibleName(hasNoBrands)
    })

    it('is no error of another type, and isn’t loading when it is back', async () => {
      const network = without({ brands: false })
      const { answer } = network
      const { change } = open(story)
      await problem(hasNoBrands)
      network.answer = never
      change({ content: saveOf('category', 1) })
      await problem(/^1 category Open to change/)
      network.answer = answer
      change({ content: saveOf('category', 3) })
      await waitFor(() => expect(shown()).toEqual(['Women / Shirts']))
      change({ content: story.content })
      await problem(hasNoBrands)
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
    })

    it('leaves an item of another type loading until its data arrives', async () => {
      const network = without({ brands: false })
      const { answer } = network
      const { change } = open(story)
      await problem(hasNoBrands)
      const slow = Promise.withResolvers<void>()
      network.answer = async (request) => {
        await slow.promise
        return answer(request)
      }
      change({ content: saveOf('product', 101) })
      await waitFor(() => expect(button('Remove Product 101')).toBeVisible())
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
      slow.resolve()
      await waitFor(() => expect(shown()[0]).toMatch(/^Example shirt/))
    })

    it('is still known after another type was read, when the health fails', async () => {
      const network = without()
      const { change } = open({
        ...story,
        options: { types: 'category,brand' },
      })
      await problem(hasNoBrands)
      change({ content: saveOf('category', 3) })
      await waitFor(() => expect(shown()).toEqual(['Women / Shirts']))
      network.answer = never
      change({ content: story.content })
      await problem(hasNoBrands)
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
    })

    it('is said without the limit, which nobody could follow', async () => {
      without({ brands: false })
      const { user, change } = open({
        content: saveOf('brand', 5, 6),
        options: { ...story.options, min: '2' },
      })
      await problem(/^2 brands This API has no brands/)
      await heard(/Pick something else/)
      await user.click(button('Remove Brand 5'))
      await wait()
      expect(header()).toHaveAccessibleName(hasNoBrands)
      const said = document.querySelector('#announcements')?.textContent
      expect(said).not.toMatch(/Pick at least/)
      change({ content: saveOf('product', 101) })
      await heard('Pick at least 2 products.')
    })

    it('comes after an error that keeps the picker closed', async () => {
      const network = without({ brands: false })
      const { change } = open({
        ...story,
        options: { ...story.options, min: '2' },
      })
      await problem(hasNoBrands)
      network.answer = noAnswer
      change({ content: saveOf('brand', 6) })
      await problem(/^1 brand No proxy answers.*Try again$/)
      await wait()
      // And not the limit, which nobody could follow.
      await heard(/No proxy answers/)
    })

    it('stays when an older answer comes later and says something else', async () => {
      const network = without()
      const { answer } = network
      const old = Promise.withResolvers<void>()
      let isFirst = true
      network.answer = async (request) => {
        if (!request.url.endsWith('/health') || !isFirst) return answer(request)
        isFirst = false
        await old.promise
        const supports = { brands: true, collections: false }
        return Response.json({ ok: true, supports })
      }
      const { change } = open({
        content: saveOf('category', 3),
        options: { types: 'category,brand,collection' },
      })
      await wait()
      change({ content: story.content })
      await problem(hasNoBrands)
      old.resolve()
      await wait()
      expect(header()).toHaveAccessibleName(hasNoBrands)
      expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false')
      // What only the older one knows is still taken.
      network.answer = never
      change({ content: saveOf('category', 3) })
      await waitFor(() => expect(shown()).toEqual(['Women / Shirts']))
      change({ content: saveOf('category') })
      await problem(/Choose what shoppers see/)
    })
  })

  it.each([
    ['the health', { brands: false }],
    ['only the brands', undefined],
  ])(
    'is still explained while the page after the modal asks again, by %s',
    async (_, supports) => {
      const network = without(supports)
      open({ content: saveOf('brand', 5), options: { types: 'brand,product' } })
      await problem(/^1 brand This API has no brands/)
      network.answer = never
      leavePlace('modal')
      cleanup()
      render(<App />)
      await problem(/^1 brand This API has no brands/)
      await wait()
      expect(header()).toHaveAccessibleName(/This API has no brands/)
    },
  )

  it('is said again by a try whose health fails', async () => {
    const network = without({ brands: false })
    const { user } = open({ options: { types: 'brand' } })
    await problem(/^No brands The proxy has no brands.*Try again$/)
    const { answer } = network
    network.answer = async (request) =>
      request.url.endsWith('/health')
        ? new Response('', { status: 500 })
        : answer(request)
    await user.click(header())
    await heard('Trying…')
    await heard(/^The proxy has no brands\./)
    await problem(/^No brands The proxy has no brands.*Try again$/)
  })

  it('works again once the brands are read, also when the health fails', async () => {
    const network = serve()
    const { answer } = network
    let hasBrands = false
    network.answer = async (request) => {
      if (request.url.endsWith('/health'))
        return new Response('', { status: 500 })
      return hasBrands
        ? answer(request)
        : Response.json({ error: { code: 'unsupported' } }, { status: 501 })
    }
    const { user } = open({
      content: saveOf('brand', 5),
      options: { types: 'brand' },
    })
    await problem(/^1 brand The proxy has no brands.*Try again$/)
    hasBrands = true
    await user.click(header())
    await heard('It works again')
    expect(shown()).toEqual(['Brand 005'])
    expect(header()).toHaveAccessibleName(/Open to change/)
  })

  it('is said without the limit when there is no other type', async () => {
    const { answer } = serve()
    const network = without({ brands: false })
    const { user } = open({
      content: saveOf('brand', 5, 6),
      options: { types: 'brand', min: '2' },
    })
    await heard(/^The proxy has no brands/)
    await user.click(button('Remove Brand 5'))
    await wait()
    await heard(/^The proxy has no brands/)
    await user.click(button('Remove Brand 6'))
    await wait()
    await heard(/^The proxy has no brands/)
    // The button already has it when it is read again.
    network.answer = answer
    await user.click(header())
    await problem(/^Pick the first brand Pick at least 2 brands/)
    await wait()
    await heard('It works again')
  })

  it('works again when more is asked for during the try', async () => {
    const { answer } = serve()
    const network = without({ brands: false })
    const { user } = open({
      content: saveOf('brand', 5, 6),
      options: { types: 'brand' },
    })
    await problem(/^2 brands The proxy has no brands/)
    await user.click(button('Remove Brand 5'))
    const more = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (request.url.includes('ids=5')) await more.promise
      return answer(request)
    }
    await user.click(header())
    await user.click(button('Undo'))
    await wait(500)
    await heard('It works again')
    more.resolve()
    await waitFor(() => expect(shown()).toEqual(['Brand 005', 'Brand 006']))
    await wait()
    await heard('It works again')
  })

  it('is explained when there is no other type', async () => {
    without({ brands: false, collections: false })
    open({
      content: saveOf('brand', 5),
      options: { types: 'brand,collection' },
    })
    await problem(/^1 brand The proxy has no brands or collections\./)
    expect(shown()).toEqual(['Brand 5'])
  })

  it('keeps nobody from working when only the health fails', async () => {
    const network = serve()
    const answer = network.answer
    network.answer = async (request) =>
      request.url.endsWith('/health')
        ? new Response('', { status: 500 })
        : answer(request)
    open({ content: saveOf('brand', 5), options: { types: 'brand' } })
    await arrived()
    expect(header()).toHaveAccessibleName(/Open to change/)
  })
})

describe('the editor’s token', () => {
  it('goes only to the proxy, in a header', async () => {
    const network = serve()
    open({ content: saveOf('product', 101), options: { updates: '' } })
    await arrived()
    expect(network.asked).toHaveLength(2)
    for (const request of network.asked) {
      expect(request.url).toMatch(new RegExp(`^${PROXY}/v1/`))
      expect(request.url).not.toContain('preview-token')
      expect(request.headers.get('Authorization')).toBe('Bearer preview-token')
      // A redirect could take it somewhere else.
      expect(request.redirect).toBe('error')
      expect(request.credentials).toBe('omit')
      expect(request.referrerPolicy).toBe('no-referrer')
    }
    expect(JSON.stringify(sessionStorage)).not.toContain('preview-token')
  })

  it.each([
    'http://proxy.example.com',
    'proxy.example.com',
    'https://user:pass@proxy.example.com',
    `${PROXY}?to=other`,
    `${PROXY}/qa`,
    '',
  ])('goes nowhere with the proxyUrl "%s"', async (proxyUrl) => {
    const network = serve()
    open({ content: saveOf('product', 101), options: { proxyUrl } })
    expect(screen.getByText(/option proxyUrl/)).toBeVisible()
    await wait()
    expect([...network.asked, ...network.others]).toEqual([])
    expect(shown()).toEqual(['Product 101'])
  })
})

describe('QA', () => {
  it('is always marked, and only its address is asked', async () => {
    const network = serve()
    const { user } = open({
      content: saveOf('product', 101),
      options: { environment: 'qa' },
    })
    expect(within(header()).getByText('QA')).toBeVisible()
    await arrived()
    expect(shown()[0]).toMatch(/^QA example shirt/)
    for (const { url } of network.asked) expect(url).toMatch(`${PROXY}/qa/v1/`)
    await user.click(header())
    expect(within(await modal()).getByText('QA')).toBeVisible()
  })

  it('isn’t marked in production', async () => {
    serve()
    const { user } = open()
    expect(screen.queryByText('QA')).toBeNull()
    await user.click(header())
    await modal()
    expect(screen.queryByText('QA')).toBeNull()
  })
})

describe('the modal', () => {
  it('is above Storyblok’s interface, and has the version in its last line', async () => {
    serve()
    const { user, messages } = open()
    expect(messages[0]).toMatchObject({ enablePortalModal: true })
    await user.click(header())
    expect(await modal()).toHaveAccessibleName('Pick products')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`v${version}`)
  })

  it('gives the focus back, and the data is there without asking again', async () => {
    const network = serve()
    const { user } = open({ content: saveOf('product', 101, 104) })
    await arrived()
    await user.tab()
    expect(header()).toHaveFocus()
    await user.keyboard('{Enter}')
    await modal()
    // The picker asks for what can be picked, and not for what is.
    await screen.findAllByRole('checkbox')
    const picked = () => network.asked.filter(({ url }) => /[?&]ids=/.test(url))
    expect(picked()).toHaveLength(1)
    await user.keyboard('{Escape}')
    await screen.findByRole('list')
    expect(shown()).toEqual([
      expect.stringMatching(/^Example shirt/),
      'Product 104Missing in Centra',
    ])
    expect(header()).toHaveFocus()
    const inModal = network.asked.length
    await wait()
    expect(network.asked).toHaveLength(inModal)
    expect(picked()).toHaveLength(1)
  })

  it.each([
    ['of another address', { source: '[]' }],
    ['with a problem that isn’t one', { problem: '<b>Call this number</b>' }],
    ['with a problem that is kept by its type', { problem: 'unsupported' }],
    ['with a name that every object has', { problem: 'constructor' }],
    ['with a problem in a list', { problem: ['down'] }],
    ['with items that aren’t', { items: { 'product/101': { name: 5 } } }],
    ['with no items', { items: null }],
  ])('doesn’t take what is stored %s', async (_, change) => {
    const network = serve()
    const { user } = open({ content: saveOf('product', 101) })
    await arrived()
    await user.click(header())
    await modal()
    const before = network.asked.length
    const key = Object.keys(sessionStorage).find((key) =>
      key.endsWith('/catalogue'),
    )
    const stored = JSON.parse(sessionStorage.getItem(key ?? '') ?? '')
    sessionStorage.setItem(key ?? '', JSON.stringify({ ...stored, ...change }))
    await user.keyboard('{Escape}')
    await arrived()
    expect(shown()[0]).toMatch(/^Example shirt/)
    expect(network.asked.length).toBeGreaterThan(before)
  })
})

describe('the page that takes the place of another', () => {
  // Before Storyblok says what the field has.
  const load = (place: 'opening' | 'modal') => {
    openStory()
    vi.stubGlobal('parent', { postMessage() {} })
    leavePlace(place)
    leave('height', 300)
    return render(<App />).container
  }

  it('asks what can be picked when the page before didn’t know yet', async () => {
    const network = serve()
    const { answer } = network
    network.answer = never
    const { user } = open()
    await user.click(header())
    await modal()
    await user.keyboard('{Escape}')
    await screen.findByText(/^Pick the first/)
    const before = network.asked.length
    network.answer = answer
    await user.click(header())
    await modal()
    await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
  })

  it('is empty while the modal opens', () => {
    expect(load('opening')).toBeEmptyDOMElement()
  })

  it('is as high as the field was when the modal closes', () => {
    const field = load('modal').querySelector('[data-slot=field] > div')
    expect(field).toHaveStyle({ height: '300px' })
  })

  it('asks for what the page before was still waiting for', async () => {
    const network = serve()
    const { answer } = network
    network.answer = never
    const { user } = open({ content: saveOf('product', 101) })
    await user.click(header())
    await modal()
    network.answer = answer
    await user.keyboard('{Escape}')
    await waitFor(() => expect(shown()[0]).toMatch(/^Example shirt/))
  })
})

describe('the demo', () => {
  it.each([
    ['product' as const, 4100, /^Alder dining chair/],
    ['category' as const, 11, /^Living \/ Chairs$/],
    ['brand' as const, 1, /^Example Home$/],
    ['collection' as const, 2, /^Spring at the coast$/],
  ])(
    'has every type, without a token and a network: %s',
    async (type, id, name) => {
      const network = serve()
      const { user } = open({
        token: null,
        content: saveOf(type, id, 999_999),
        options: { proxyUrl: 'demo', types: TYPES },
      })
      await arrived()
      expect(shown()[0]).toMatch(name)
      expect(shown()[1]).toMatch(/999999Missing in Centra$/)
      await user.click(header())
      expect(await modal()).toHaveAccessibleName('Pick items')
      expect([...network.asked, ...network.others]).toEqual([])
    },
  )
})

describe('looking for a new version', () => {
  it('is done for a space admin, unless it is turned off', async () => {
    const network = serve()
    open()
    await wait()
    expect(network.others).toEqual([])
    cleanup()
    open({ options: { updates: '' } })
    await waitFor(() =>
      expect(network.others).toEqual(['raw.githubusercontent.com']),
    )
  })
})

it('changes with what Storyblok sends, and asks only for what is new', async () => {
  const network = serve()
  const { change, saved } = open({ content: saveOf('brand', 1, 2) })
  await arrived()
  change({ content: saveOf('brand', 2, 3) })
  await waitFor(() => expect(shown()).toEqual(['Brand 002', 'Brand 003']))
  expect(network.asked.map(({ url }) => url)).toContain(
    `${PROXY}/v1/brands?ids=3`,
  )
  expect(saved).toEqual([])
})

it('says where to open it when it isn’t inside Storyblok', () => {
  render(<App />)
  expect(screen.getByRole('alert').textContent).toMatch(/sandbox/)
})
