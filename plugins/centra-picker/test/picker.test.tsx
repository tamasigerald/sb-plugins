// The picker, in the modal that the field opens.
import { act, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { PROXY_PROBLEMS, STOPPED } from 'ui/lib/proxy'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  type Answer,
  never,
  noAnswer,
  PROXY,
  passMinute,
  serve,
} from './network'
import { button, header, heard, open, saveOf, shown, wait } from './open'
import type { Story } from './storyblok'

const TYPES = 'product,category,brand,collection'
const SHIRT = 101
const TROUSERS = 102
const OUTFIT = 501

/** The field, and then its modal. */
const openPicker = async (story: Story = {}) => {
  const opened = open(story)
  await opened.user.click(header())
  await screen.findByRole('main')
  return opened
}

const closePicker = async (user: UserEvent) => {
  await user.click(button('Done'))
  await waitFor(() => expect(screen.queryByRole('main')).toBeNull())
}

const results = () => screen.queryAllByRole('checkbox')
const result = (name: RegExp) => screen.findByRole('checkbox', { name })
const picked = () =>
  results().filter((one) => (one as HTMLInputElement).checked)
const statusLine = () =>
  document.querySelector('[data-slot=status]')?.textContent
const says = (text: string | RegExp) =>
  waitFor(() => expect(statusLine()).toMatch(text))
const announced = () =>
  document.querySelector('#announcements')?.textContent ?? ''
const selection = () => screen.getByRole('region', { name: 'Selection' })
const search = () => screen.getByRole('searchbox')
const skeletons = (within: Element | null) =>
  within?.querySelectorAll('[data-slot=skeleton]').length
const listPane = () => document.querySelector('[data-slot=list-pane]')
const tab = (name: string) => screen.getByRole('tab', { name })
const choose = async (user: UserEvent, label: string, option: string) => {
  const filter = screen.getByRole('combobox', { name: label })
  await waitFor(() => expect(filter).toBeEnabled())
  await user.click(filter)
  await user.click(await screen.findByRole('option', { name: option }))
}
const queryOf = ({ url }: Request) => new URL(url).searchParams
const isSearch = (request: Request) =>
  /\/v1\/products\?/.test(request.url) && queryOf(request).has('page')
const isOf = (path: string) => (request: Request) =>
  new URL(request.url).pathname.endsWith(`/v1/${path}`)
const NO_ITEMS = () =>
  Response.json({ items: [], total: 0, page: 1, lastPage: 1 })
const unsupported = () =>
  Response.json({ error: { code: 'unsupported' } }, { status: 501 })
/** Another answer for the requests that match, and the proxy's for the others. */
const change = (
  network: ReturnType<typeof serve>,
  matches: (request: Request) => boolean,
  other: Answer,
) => {
  const { answer } = network
  network.answer = (request) => (matches(request) ? other : answer)(request)
  return () => {
    network.answer = answer
  }
}
/** Keeps back the ones that match, until they are let go. */
const hold = (
  network: ReturnType<typeof serve>,
  matches: (request: Request) => boolean,
  answer: Answer = network.answer,
) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  change(network, matches, async (request) => {
    await promise
    return answer(request)
  })
  return resolve
}
const isOfPicked = (request: Request) => queryOf(request).has('ids')

// jsdom has no layout to tell what is visible, and never scrolls.
beforeEach(() => {
  Element.prototype.checkVisibility = () => true
})

/** Counts the errors that were on the screen, also for a moment. */
const countAlerts = () => {
  let count = 0
  const observer = new MutationObserver((records) => {
    for (const node of records.flatMap(({ addedNodes }) => [...addedNodes])) {
      if (!(node instanceof Element)) continue
      if (node.matches('[role=alert]') || node.querySelector('[role=alert]'))
        count += 1
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    return count
  }
}

describe('each type', () => {
  it.each([
    {
      type: 'product' as const,
      tab: 'Products',
      name: /^Example shirt.*EX-101.*Not sold in South and Outlet/,
      id: SHIRT,
      total: /^254 products$/,
      one: '1 product',
    },
    {
      type: 'category' as const,
      tab: 'Categories',
      name: /^Category 002$/,
      id: 2,
      total: /^120 categories$/,
      one: '1 category',
    },
    {
      type: 'brand' as const,
      tab: 'Brands',
      name: /^Brand 002$/,
      id: 2,
      total: /^\d+ brands$/,
      one: '1 brand',
    },
    {
      type: 'collection' as const,
      tab: 'Collections',
      name: /^Collection 002$/,
      id: 2,
      total: /^110 collections$/,
      one: '1 collection',
    },
  ])('is picked from its own list: $type', async (one) => {
    serve()
    const { user, saved } = await openPicker({ options: { types: TYPES } })
    await user.click(tab(one.tab))
    expect(tab(one.tab)).toHaveAttribute('aria-selected', 'true')
    expect(saved).toEqual([])
    await says(one.total)
    expect(results()).toHaveLength(25)

    await user.click(await result(one.name))
    expect(saved).toEqual([saveOf(one.type, one.id)])
    expect(within(selection()).getByText(one.one)).toBeVisible()
    expect(shown()).toEqual([expect.stringMatching(one.name)])
  })

  it('is searched in its names, also when they are in the next pages', async () => {
    serve()
    const { user, saved } = await openPicker({ options: { types: 'category' } })
    await says('120 categories')
    await user.type(search(), ' women / SH ')
    await says(/^1 category$/)
    await user.click(await result(/^Women \/ Shirts$/))
    expect(saved).toEqual([saveOf('category', 3)])
  })

  it('has no tabs when there is only one, and no filters for names', async () => {
    const network = serve()
    await openPicker({ options: { types: 'category' } })
    await says('120 categories')
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(network.asked.some(isSearch)).toBe(false)
  })

  it('comes in pages of names too, until the last one', async () => {
    serve()
    const { user } = await openPicker({ options: { types: 'collection' } })
    await says('110 collections')
    for (const shownNow of [25, 50, 75]) {
      expect(results()).toHaveLength(shownNow)
      await user.click(button('Show 25 more'))
    }
    expect(results()).toHaveLength(100)
    await user.click(button('Show 10 more'))
    expect(results()).toHaveLength(110)
    // The button went away with the focus.
    expect(results()[100]).toHaveFocus()
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull()
  })

  it('has its own search, and its names are read once', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: TYPES } })
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    await user.click(tab('Brands'))
    expect(search()).toHaveValue('')
    await says(/^\d\d+ brands$/)
    change(network, isSearch, never)
    await user.click(tab('Products'))
    expect(search()).toHaveValue('')
    // What the old search found says nothing of this one.
    expect(results()).toEqual([])
    const asked = network.asked.filter(isOf('brands')).map(queryOf)
    expect(asked.filter((one) => one.get('page') === '1')).toHaveLength(1)
  })

  it('comes back at once when it had no search', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: TYPES } })
    await says('254 products')
    await user.click(tab('Brands'))
    await says(/brands$/)
    change(network, isSearch, never)
    await user.click(tab('Products'))
    expect(statusLine()).toBe('254 products')
    expect(results()).toHaveLength(25)
  })

  it('opens on the type of what is picked', async () => {
    serve()
    await openPicker({
      content: saveOf('brand', 5),
      options: { types: TYPES },
    })
    expect(tab('Brands')).toHaveAttribute('aria-selected', 'true')
    await says(/brands$/)
    expect(picked()).toHaveLength(1)
  })

  it('opens on the type of an empty selection, and leaves it', async () => {
    serve()
    const { user, saved } = await openPicker({
      content: saveOf('brand'),
      options: { types: TYPES },
    })
    expect(tab('Brands')).toHaveAttribute('aria-selected', 'true')
    await user.click(tab('Products'))
    expect(tab('Products')).toHaveAttribute('aria-selected', 'true')
    expect(within(selection()).getByText('0 products')).toBeVisible()
    expect(saved).toEqual([])
  })
})

describe('picking', () => {
  it('puts an item at the end, and its box takes it away with an undo', async () => {
    serve()
    const { user, saved } = await openPicker({
      content: saveOf('product', TROUSERS),
    })
    expect(await result(/^Example trousers/)).toBeChecked()
    await user.click(await result(/^Example shirt/))
    expect(saved.at(-1)).toEqual(saveOf('product', TROUSERS, SHIRT))
    await user.click(await result(/^Example trousers/))
    expect(saved.at(-1)).toEqual(saveOf('product', SHIRT))
    expect(await result(/^Example trousers/)).not.toBeChecked()

    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual(saveOf('product', TROUSERS, SHIRT))
    expect(await result(/^Example trousers/)).toBeChecked()
  })

  it('works with the keyboard, and keeps the focus where it is', async () => {
    serve()
    const { user, saved } = await openPicker()
    expect(search()).toHaveFocus()
    const box = await result(/^Example shirt/)
    box.focus()
    await user.keyboard(' ')
    expect(box).toBeChecked()
    expect(box).toHaveFocus()
    await user.keyboard(' ')
    expect(box).not.toBeChecked()
    expect(box).toHaveFocus()
    expect(saved).toEqual([saveOf('product', SHIRT), saveOf('product')])
  })

  it('shows its data in the selection and in the field without asking for it', async () => {
    const network = serve()
    const { user } = await openPicker()
    await user.click(await result(/^Example shirt/))
    expect(shown()[0]).toMatch(/^1?Example shirt/)
    await closePicker(user)
    expect(shown()[0]).toMatch(/^Example shirt/)
    await wait()
    expect(network.asked.filter((one) => queryOf(one).has('ids'))).toEqual([])
  })

  it('takes a product that isn’t sold in some market, and says which ones', async () => {
    serve()
    const { user, saved } = await openPicker()
    const shirt = await result(/^Example shirt/)
    expect(shirt).toHaveAccessibleName(/Not sold in South and Outlet/)
    await user.click(shirt)
    expect(saved).toEqual([saveOf('product', SHIRT)])
    expect(
      within(selection()).getByText(/Not sold in South and Outlet/),
    ).toBeVisible()
  })

  it('saves the copies that the option asks for', async () => {
    serve()
    const { user, saved } = await openPicker({
      options: { save: 'name,productNumber' },
    })
    await user.click(await result(/^Example shirt/))
    expect(saved).toEqual([
      saveOf('product', {
        id: SHIRT,
        name: 'Example shirt',
        productNumber: 'EX-101',
      }),
    ])
  })

  it('shows the details of the option, and the price of the list', async () => {
    serve()
    const { user } = await openPicker({
      options: { show: 'care', pricelist: '8' },
    })
    const shirt = await result(/^Example shirt/)
    expect(shirt).toHaveAccessibleName(/Wash cold.*20\.00/)
    await user.click(shirt)
    expect(shown()[0]).toMatch(/Wash cold.*20\.00/)
    const picture = (within?: Element | null) =>
      within?.querySelector('img')?.getAttribute('src')
    expect(picture(selection())).toBeTruthy()
    expect(picture(selection())).toBe(picture(shirt.closest('li')))
  })

  it('gives the focus to the title when the last one is removed', async () => {
    serve()
    const { user, saved } = await openPicker({
      content: saveOf('product', SHIRT),
    })
    await result(/^Example shirt/)
    within(selection())
      .getByRole('button', { name: /^Remove Example shirt/ })
      .focus()
    await user.keyboard('{Enter}')
    expect(saved).toEqual([saveOf('product')])
    expect(within(selection()).getByText('Nothing is picked yet')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Selection' })).toHaveFocus()
  })

  it('gives the focus to the next one when there is another', async () => {
    serve()
    const { user } = await openPicker({
      content: saveOf('product', SHIRT, TROUSERS, OUTFIT),
    })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    within(selection())
      .getByRole('button', { name: /^Remove Example shirt/ })
      .focus()
    await user.keyboard('{Enter}')
    expect(
      within(selection()).getByRole('button', {
        name: /^Move Example trousers.*position 1 of 2/,
      }),
    ).toHaveFocus()

    // The handle of the only one can't be used.
    within(selection())
      .getByRole('button', { name: /^Remove Example trousers/ })
      .focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Selection' })).toHaveFocus()
  })

  it('gives the focus to nothing when nothing had it', async () => {
    serve()
    await openPicker({ content: saveOf('product', SHIRT) })
    const remove = await within(selection()).findByRole('button', {
      name: /^Remove Example shirt/,
    })
    // As in Safari, where a press doesn't give the focus to a button.
    act(() => (document.activeElement as HTMLElement).blur())
    act(() => remove.click())
    expect(shown()).toEqual([])
    expect(document.body).toHaveFocus()
  })

  it('says how many more are needed', async () => {
    serve()
    await openPicker({
      content: saveOf('product', SHIRT),
      options: { min: '3' },
    })
    expect(selection()).toHaveTextContent('1 product. Pick 2 more.')
  })
})

describe('the most that is allowed', () => {
  const MAX = { options: { max: '2' } }
  const FULL = '2 of 2 picked. Remove one to pick another.'

  it('is explained in its place, and no other can be picked', async () => {
    serve()
    const { user, saved } = await openPicker({
      ...MAX,
      content: saveOf('product', SHIRT),
    })
    expect(within(selection()).getByText('1 of 2 products')).toBeVisible()
    await user.click(await result(/^Example trousers/))
    await says(FULL)
    expect(within(selection()).getByText('2 of 2 products')).toBeVisible()

    const outfit = await result(/^Example outfit/)
    expect(outfit).toHaveAttribute('aria-disabled', 'true')
    expect(outfit).toHaveAccessibleDescription(FULL)
    await user.click(outfit)
    expect(outfit).not.toBeChecked()
    await heard(FULL)
    outfit.focus()
    await user.keyboard(' ')
    expect(outfit).not.toBeChecked()
    expect(saved).toHaveLength(1)
  })

  it('still lets one be removed, and then another be picked', async () => {
    serve()
    const { user, saved } = await openPicker({
      ...MAX,
      content: saveOf('product', SHIRT, TROUSERS),
    })
    await result(/^Example shirt/)
    await says(FULL)
    await user.click(await result(/^Example shirt/))
    await says('254 products')
    await user.click(await result(/^Example outfit/))
    expect(saved.at(-1)).toEqual(saveOf('product', TROUSERS, OUTFIT))
  })

  it('says how many to remove when the story has more', async () => {
    serve()
    await openPicker({
      ...MAX,
      content: saveOf('product', SHIRT, TROUSERS, OUTFIT),
    })
    await result(/^Example shirt/)
    await says('Only 2 allowed. Remove 2 to pick another.')
  })

  it('is still explained when an error takes its place', async () => {
    const network = serve()
    const { user } = await openPicker({
      ...MAX,
      content: saveOf('product', SHIRT, TROUSERS),
    })
    const outfit = await result(/^Example outfit/)
    await says(FULL)
    const why = document.getElementById(
      outfit.getAttribute('aria-describedby') ?? '',
    )
    // The line over the results says it.
    expect(why).not.toBeVisible()
    const release = hold(network, isSearch, noAnswer)
    await user.click(button(/^Get fresh data from Centra/))
    expect(statusLine()).toBe('Getting fresh data…')
    expect(outfit).toHaveAccessibleDescription(FULL)
    release()
    await says(STOPPED.down)
    expect(outfit).toHaveAccessibleDescription(FULL)
    expect(why).toBeVisible()
  })

  it('doesn’t count what picking a result replaces', async () => {
    serve()
    const content = saveOf('brand', 5, 6)
    const { user, saved } = await openPicker({
      content,
      options: { types: 'product,category', max: '2' },
    })
    const shirt = await result(/^Example shirt/)
    await says(/^254 products$/)
    expect(shirt).not.toHaveAttribute('aria-disabled')
    await user.click(shirt)
    expect(saved.at(-1)).toEqual(saveOf('product', SHIRT))
    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual(content)
  })
})

describe('another type', () => {
  it('empties the selection, says so, and can be undone', async () => {
    serve()
    const content = saveOf('product', SHIRT, TROUSERS)
    const { user, saved } = await openPicker({
      content,
      options: { types: TYPES },
    })
    await result(/^Example shirt/)
    await user.click(tab('Brands'))
    expect(saved).toEqual([saveOf('brand')])
    expect(
      screen.getByText('2 products removed. A selection has one type.'),
    ).toBeInTheDocument()
    expect(within(selection()).getByText('Nothing is picked yet')).toBeVisible()
    await says(/brands$/)

    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual(content)
    expect(tab('Products')).toHaveAttribute('aria-selected', 'true')
    expect(shown()).toHaveLength(2)
    expect(await result(/^Example shirt/)).toBeChecked()
    await heard('2 products are back')
  })

  it('can be undone after one of the new type is picked, and after the modal', async () => {
    serve()
    const content = saveOf('product', SHIRT)
    const { user, saved } = await openPicker({
      content,
      options: { types: TYPES },
    })
    await result(/^Example shirt/)
    await user.click(tab('Brands'))
    await user.click(await result(/^Brand 002$/))
    expect(saved.at(-1)).toEqual(saveOf('brand', 2))
    await closePicker(user)
    expect(shown()).toEqual(['Brand 002'])
    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual(content)
    expect(shown()[0]).toMatch(/^Example shirt/)
  })

  it('is forgotten once its undo brings the first one back', async () => {
    serve()
    const { user, saved } = await openPicker({
      content: saveOf('product', SHIRT),
      options: { types: TYPES },
    })
    await result(/^Example shirt/)
    await user.click(tab('Brands'))
    await user.click(button('Undo'))
    await user.click(await result(/^Example shirt/))
    expect(saved.at(-1)).toEqual(saveOf('product'))
    expect(tab('Products')).toHaveAttribute('aria-selected', 'true')
  })

  it('changes nothing in the story when nothing is picked', async () => {
    serve()
    const { user, saved } = await openPicker({ options: { types: TYPES } })
    expect(within(selection()).getByText('0 products')).toBeVisible()
    await user.click(tab('Brands'))
    await says(/brands$/)
    expect(within(selection()).getByText('0 brands')).toBeVisible()
    await user.click(tab('Products'))
    expect(await result(/^Example shirt/)).toBeVisible()
    expect(saved).toEqual([])
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('has its own words for what is missing, when the field no longer takes it', async () => {
    serve()
    await openPicker({
      content: saveOf('brand', 9999),
      options: { types: 'product' },
    })
    await within(selection()).findByText('1 brand, 1 missing')
    expect(shown()[0]).toMatch(/Brand 9999Missing/)
    expect(button('Remove Brand 9999')).toBeVisible()
  })

  it('gives way when the field no longer takes the one that is open', async () => {
    serve()
    const { user, change } = await openPicker({ options: { types: TYPES } })
    await user.click(tab('Brands'))
    await says(/brands$/)
    change({ options: { proxyUrl: PROXY, types: 'product,category' } })
    await says('254 products')
    expect(tab('Products')).toHaveAttribute('aria-selected', 'true')
  })

  it('is replaced by picking when the field no longer takes it', async () => {
    serve()
    const content = saveOf('brand', 5)
    const { user, saved } = await openPicker({
      content,
      options: { types: 'product,category' },
    })
    await result(/^Example shirt/)
    // It stays until then, and isn't one of the results.
    expect(within(selection()).getByText('1 brand')).toBeVisible()
    expect(picked()).toEqual([])
    await user.click(tab('Categories'))
    await says('120 categories')
    // One of them has the same ID.
    expect(await result(/^Category 005$/)).not.toBeChecked()
    expect(saved).toEqual([])

    await user.click(await result(/^Category 002$/))
    expect(saved.at(-1)).toEqual(saveOf('category', 2))
    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual(content)
  })
})

describe('what is picked', () => {
  it('stays through searches, filters and pages, and is from all of them', async () => {
    serve()
    const { user, saved } = await openPicker()
    await user.click(await result(/^Example outfit/))

    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    await user.click(await result(/^Example shirt/))
    expect(shown()).toHaveLength(2)
    await user.click(button('Clear the search'))
    await says('254 products')

    await choose(user, 'Brand', 'Brand 006')
    await says(/^1 product$/)
    await user.click(await result(/^Example trousers/))
    await choose(user, 'Brand', 'All brands')
    await says('254 products')

    await user.click(button('Show 25 more'))
    await waitFor(() => expect(results()).toHaveLength(50))
    const last = results()[49] as HTMLElement
    const id = Number(last.dataset.result)
    await user.click(last)

    expect(saved.at(-1)).toEqual(saveOf('product', OUTFIT, SHIRT, TROUSERS, id))
    expect(shown()).toHaveLength(4)
    expect(picked()).toHaveLength(4)
  })

  it('stays when nothing matches, and when the results can’t be loaded', async () => {
    const network = serve()
    const { user, saved } = await openPicker({
      content: saveOf('product', SHIRT),
    })
    await result(/^Example shirt/)
    await user.type(search(), 'curtains')
    expect(await screen.findByText('No product matches')).toBeVisible()
    expect(shown()).toHaveLength(1)
    change(network, isSearch, noAnswer)
    await user.type(search(), 'x')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'What you picked is safe.',
    )
    expect(shown()).toHaveLength(1)
    expect(saved).toEqual([])
  })
})

describe('the products', () => {
  it('are searched by Centra, once the editor stops typing', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const [first] = network.asked.filter(isSearch)
    expect([...queryOf(first as Request).keys()].sort()).toEqual([
      'limit',
      'page',
    ])
    network.asked.length = 0
    await user.type(search(), '  example s ')
    await says(/^1 product$/)
    expect(network.asked.map((one) => queryOf(one).get('search'))).toEqual([
      'example s',
    ])
    expect(search()).toHaveValue('  example s ')
  })

  it('are filtered by category, brand and collection together', async () => {
    const network = serve()
    const { user } = await openPicker()
    await choose(user, 'Category', 'Women / Shirts')
    await says('3 products')
    await choose(user, 'Brand', 'Brand 005')
    await choose(user, 'Collection', 'Collection 007')
    await says(/^1 product$/)
    const query = queryOf(network.asked.filter(isSearch).at(-1) as Request)
    expect(query.get('categories')).toBe('3')
    expect(query.get('brands')).toBe('5')
    expect(query.get('collections')).toBe('7')
    expect(query.get('page')).toBe('1')
  })

  it('come 25 at a time, with the focus on the first new one', async () => {
    serve()
    const { user } = await openPicker()
    await says('254 products')
    expect(results()).toHaveLength(25)
    await user.click(button('Show 25 more'))
    await waitFor(() => expect(results()).toHaveLength(50))
    expect(results()[25]).toHaveFocus()
    expect(new Set(results().map((one) => one.dataset.result)).size).toBe(50)
  })

  it('leave the focus alone when nothing had it', async () => {
    const network = serve()
    const { promise, resolve } = Promise.withResolvers<void>()
    const { answer } = network
    change(network, isSearch, async (request) => {
      await promise
      return answer(request)
    })
    await openPicker()
    act(() => search().blur())
    resolve()
    await says('254 products')
    expect(document.body).toHaveFocus()
  })

  it('are asked once for each page, and from the proxy’s memory', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    await user.dblClick(button('Show 25 more'))
    await waitFor(() => expect(results()).toHaveLength(50))
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    const asked = network.asked.filter(isSearch).map(queryOf)
    expect(asked.map((one) => one.get('page'))).toEqual(['1', '2', '1'])
    expect(asked.some((one) => one.has('fresh'))).toBe(false)
  })

  it('come without the details that the store’s Centra doesn’t have', async () => {
    const network = serve()
    change(
      network,
      (request) => isSearch(request) && queryOf(request).has('attributes'),
      async () => unsupported(),
    )
    await openPicker({ options: { show: 'care' } })
    await says('254 products')
    expect(await result(/^Example shirt/)).not.toHaveAccessibleName(/Wash cold/)
  })

  it('wait until it is known what the connection supports', async () => {
    const network = serve()
    const { promise, resolve } = Promise.withResolvers<void>()
    const { answer } = network
    change(network, isOf('health'), async (request) => {
      await promise
      return answer(request)
    })
    const alerts = countAlerts()
    await openPicker()
    await wait()
    expect(statusLine()).toBe('Getting the products…')
    const isAsked = () =>
      network.asked.some((one) => isSearch(one) || isOf('brands')(one))
    expect(isAsked()).toBe(false)
    resolve()
    await says('254 products')
    expect(isAsked()).toBe(true)
    expect(alerts()).toBe(0)
  })

  it.each([
    ['can’t give its names', unsupported],
    ['has none', NO_ITEMS],
  ])('have a filter that is off when the store %s', async (_, answer) => {
    const network = serve()
    change(network, isOf('brands'), async () => answer())
    await openPicker()
    await says('254 products')
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' })).toBeEnabled(),
    )
    expect(screen.getByRole('combobox', { name: 'Brand' })).toBeDisabled()
    expect(statusLine()).toBe('254 products')
  })

  it('stay when the names of a filter can’t be loaded, which is said', async () => {
    const network = serve()
    const works = change(network, isOf('brands'), noAnswer)
    const { user } = await openPicker()
    await says(STOPPED.down)
    expect(results()).toHaveLength(25)
    works()
    await user.click(button('Try again'))
    await says('254 products')
    await choose(user, 'Brand', 'Brand 005')
    await says(/^1 product$/)
  })

  it('leave the focus where the editor went meanwhile', async () => {
    serve()
    const { user } = await openPicker()
    await says('254 products')
    const more = button('Show 25 more')
    more.click()
    search().focus()
    await waitFor(() => expect(results()).toHaveLength(50))
    expect(search()).toHaveFocus()
    await user.keyboard('x')
    expect(search()).toHaveValue('x')
  })

  it('have only the filters that the connection supports', async () => {
    const network = serve()
    change(
      network,
      ({ url }) => /\/health$/.test(url),
      async () => Response.json({ ok: true, supports: { brands: false } }),
    )
    change(
      network,
      ({ url }) => /\/brands/.test(url),
      async () => unsupported(),
    )
    await openPicker()
    await says('254 products')
    expect(screen.getAllByRole('combobox').map((one) => one.ariaLabel)).toEqual(
      ['Category', 'Collection'],
    )
    expect(screen.queryByText(/stopped|can’t/i)).toBeNull()
  })

  it('say when the proxy has none, and ask for a developer', async () => {
    const network = serve()
    change(network, isSearch, async () => unsupported())
    await openPicker()
    expect(
      await screen.findByText('The proxy has no products. Ask your developer.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('say when the store doesn’t take the filters, and lead back', async () => {
    const network = serve()
    change(
      network,
      (request) => isSearch(request) && queryOf(request).has('brands'),
      async () => unsupported(),
    )
    const { user } = await openPicker()
    await says('254 products')
    await choose(user, 'Brand', 'Brand 005')
    expect(
      await screen.findByText('The products can’t be filtered'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    await user.click(button('Clear search and filters'))
    await says('254 products')
    expect(screen.getByRole('combobox', { name: 'Brand' })).toHaveTextContent(
      'All brands',
    )
  })
})

describe('until there is an answer', () => {
  it('has the shape of the results, with the selection there', async () => {
    const network = serve()
    change(network, isSearch, never)
    await openPicker({ content: saveOf('product', SHIRT) })
    expect(statusLine()).toBe('Getting the products…')
    expect(results()).toEqual([])
    // A picture and two lines in each of the 12 rows.
    expect(skeletons(listPane())).toBe(36)
    expect(screen.queryByText(/no products|No product/)).toBeNull()
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
  })

  it('has one line in each row for names, which have no price', async () => {
    const network = serve()
    change(network, isOf('brands'), never)
    await openPicker({ options: { types: 'brand', pricelist: '8' } })
    await says('Getting the brands…')
    expect(skeletons(listPane())).toBe(12)
  })

  it('has the place of what is picked, unless it can’t be loaded', async () => {
    const network = serve()
    const release = hold(network, isOfPicked, noAnswer)
    await openPicker({
      content: saveOf('product', SHIRT, { id: OUTFIT, name: 'Saved name' }),
    })
    // A picture and two lines, and only a picture and a line with a saved name.
    expect(skeletons(selection())).toBe(5)
    // An ID isn't a name, but the only one that the button can have.
    expect(shown()).toEqual(['', 'Saved name'])
    expect(button('Remove Product 101')).toBeVisible()
    release()
    await waitFor(() => expect(skeletons(selection())).toBe(0))
    expect(shown()[0]).toMatch(/Product 101$/)
  })

  it('has no old empty list, and never an error on the way', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const alerts = countAlerts()
    await user.type(search(), 'curtains')
    expect(statusLine()).toBe('Getting the products…')
    expect(await screen.findByText('No product matches')).toBeVisible()
    await user.clear(search())
    await says('254 products')
    await user.type(search(), 'curtains')
    await screen.findByText('No product matches')
    change(network, isSearch, never)
    await user.type(search(), 'x')
    await says('Getting the products…')
    await wait(300)
    expect(screen.queryByText('No product matches')).toBeNull()
    expect(skeletons(listPane())).toBe(36)
    expect(alerts()).toBe(0)
  })

  it('keeps the results of the search before', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const works = change(network, isSearch, never)
    await user.type(search(), 'shirt')
    await says('Getting the products…')
    await wait(300)
    expect(results()).toHaveLength(25)
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull()
    works()
    await user.type(search(), ' ')
  })
})

describe('an empty list', () => {
  it('says that nothing matches, and clears the search and the filters', async () => {
    serve()
    const { user } = await openPicker()
    await choose(user, 'Category', 'Women / Shirts')
    await user.type(search(), 'curtains')
    expect(await screen.findByText('No product matches')).toBeVisible()
    expect(
      screen.getByText('Try another word, or remove the filters.'),
    ).toBeVisible()
    expect(statusLine()).toBe('0 products')
    await user.click(button('Clear search and filters'))
    await says('254 products')
    expect(search()).toHaveValue('')
    expect(search()).toHaveFocus()
    expect(
      screen.getByRole('combobox', { name: 'Category' }),
    ).toHaveTextContent('All categories')
  })

  it('says that nothing matches when only a filter leaves all out', async () => {
    const network = serve()
    change(
      network,
      (request) => isSearch(request) && queryOf(request).has('brands'),
      async () => NO_ITEMS(),
    )
    const { user } = await openPicker()
    await choose(user, 'Brand', 'Brand 005')
    expect(await screen.findByText('No product matches')).toBeVisible()
  })

  it('only has a search to clear where there are no filters', async () => {
    serve()
    const { user } = await openPicker({ options: { types: 'brand' } })
    await says(/brands$/)
    await user.type(search(), 'curtains')
    expect(await screen.findByText('No brand matches')).toBeVisible()
    expect(screen.getByText('Try another word.')).toBeVisible()
    await user.click(button('Clear search'))
    await says(/^\d\d+ brands$/)
  })

  it.each([
    ['product', 'products'],
    ['category', 'categories'],
    ['brand', 'brands'],
    ['collection', 'collections'],
  ])('says that Centra has none: %s', async (one, many) => {
    const network = serve()
    const works = change(
      network,
      ({ url }) => url.includes(`/v1/${many}?`),
      async () => NO_ITEMS(),
    )
    const { user } = await openPicker({ options: { types: one } })
    expect(await screen.findByText(`Centra has no ${many} yet`)).toBeVisible()
    expect(statusLine()).toBe(`No ${many}`)
    works()
    await user.click(button('Get fresh data'))
    await waitFor(() => expect(results().length).toBeGreaterThan(0))
    expect(button(/^Get fresh data from Centra/)).toHaveFocus()
  })
})

describe('results that can’t be loaded', () => {
  it.each([
    ['product', 'products'],
    ['category', 'categories'],
    ['brand', 'brands'],
    ['collection', 'collections'],
  ])('say why, and are asked again: %s', async (one, many) => {
    const network = serve()
    const { user } = open({ options: { types: one } })
    // The field asks for a category, to know if the editor has access.
    await wait()
    const works = change(
      network,
      ({ url }) => url.includes(`/v1/${many}?`),
      noAnswer,
    )
    await user.click(header())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(`The ${many} can’t be loaded`)
    expect(alert).toHaveTextContent(PROXY_PROBLEMS.down)
    // There is nothing picked to be safe.
    expect(alert).not.toHaveTextContent('safe')
    expect(statusLine()).toBe('')
    works()
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(results().length).toBeGreaterThan(0))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('because of too many requests say so, until the minute ends', async () => {
    const network = serve()
    await network.reachLimit()
    // With an error in the field, the modal wouldn't open.
    const release = hold(network, () => true)
    const { user } = await openPicker()
    release()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Too many requests. Try again in a minute.')
    passMinute()
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    await says(/^254 products$/)

    await network.reachLimit()
    await user.click(button(/^Get fresh data from Centra/))
    await says(/^Too many requests\.Try again$/)
    expect(results()).toHaveLength(25)
    passMinute()
    await user.click(button('Try again'))
    await says(/^254 products$/)
  })

  it('are the ones of a new search, and not the ones of before', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const works = change(network, isSearch, noAnswer)
    await user.type(search(), 'shirt')
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(results()).toEqual([])
    expect(
      network.asked.filter((one) => queryOf(one).has('search')),
    ).toHaveLength(1)
    works()
    const { promise, resolve } = Promise.withResolvers<void>()
    const { answer } = network
    change(network, isSearch, async (request) => {
      await promise
      return answer(request)
    })
    await user.click(button('Try again'))
    expect(statusLine()).toBe('Getting the products…')
    expect(screen.queryByRole('alert')).toBeNull()
    resolve()
    await says(/^1 product$/)
    expect(search()).toHaveValue('shirt')
    await wait()
    expect(announced()).not.toMatch('up to date')
  })

  it('have no button for what trying again can’t correct', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isSearch, async () =>
      Response.json({ error: { code: 'no_token' } }, { status: 401 }),
    )
    await user.click(button('Show 25 more'))
    await says(STOPPED.token)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('leave the ones that are there when it is the next page', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const works = change(network, isSearch, noAnswer)
    await user.click(button('Show 25 more'))
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(results()).toHaveLength(25)
    works()
    network.asked.length = 0
    await user.click(again)
    expect(statusLine()).toBe('254 products')
    await waitFor(() => expect(results()).toHaveLength(50))
    expect(network.asked.map((one) => queryOf(one).get('page'))).toEqual(['2'])
  })

  it('are the whole picker when an option is wrong', async () => {
    serve()
    const { change } = await openPicker()
    change({ options: { proxyUrl: PROXY, max: 'three' } })
    expect(await screen.findByText('The products can’t be shown')).toBeVisible()
    expect(screen.getByRole('main')).toHaveTextContent(
      'The option max is wrong',
    )
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})

describe('fresh data', () => {
  const fresh = () => button(/^Get fresh data from Centra/)

  it('is asked for the results, the filters and the selection, and is kept', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await says('254 products')
    await user.click(button('Show 25 more'))
    await waitFor(() => expect(results()).toHaveLength(50))
    network.asked.length = 0
    const release = hold(network, isSearch)
    await user.click(fresh())
    await says('Getting fresh data…')
    expect(results()).toHaveLength(50)
    release()
    await heard('The list is up to date')
    expect(results()).toHaveLength(50)
    // The health is never remembered.
    const lists = network.asked.filter(({ url }) => !url.endsWith('/health'))
    expect(lists.every((one) => queryOf(one).has('fresh'))).toBe(true)
    const paths = network.asked.map(({ url }) => new URL(url).pathname)
    for (const one of ['products', 'categories', 'brands', 'collections'])
      expect(paths).toContain(`/centra/v1/${one}`)
    expect(network.asked.some((one) => queryOf(one).has('ids'))).toBe(true)

    // The proxy's memory may be older than what is on the screen.
    network.asked.length = 0
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    expect(network.asked.every((one) => queryOf(one).has('fresh'))).toBe(true)
  })

  it('leaves the results when it fails, says so, and can be asked again', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    const { answer } = network
    network.answer = noAnswer
    await user.click(fresh())
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(statusLine()).toMatch(/stopped|answer/i)
    expect(results()).toHaveLength(25)
    await wait()
    expect(announced()).not.toMatch('up to date')
    network.answer = answer
    await user.click(again)
    await heard('The list is up to date')
    await says('254 products')
  })

  it('says when only what is picked can’t be read again', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    const works = change(
      network,
      (request) => queryOf(request).has('ids'),
      noAnswer,
    )
    await user.click(fresh())
    await says(STOPPED.down)
    expect(shown()[0]).toMatch(/Example shirt/)
    // It isn't of the search that is on its way.
    await user.type(search(), 'shirt')
    expect(statusLine()).toBe('Getting the products…')
    await says(STOPPED.down)
    works()
    await user.click(button('Try again'))
    await says(/^1 product$/)
  })

  it.each(['the type changes', 'nothing is picked'])(
    'says nothing of what was picked once %s',
    async (reason) => {
      const network = serve()
      const { user } = await openPicker({
        content: saveOf('product', SHIRT),
        options: { types: TYPES },
      })
      await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
      await says('254 products')
      change(network, isOfPicked, noAnswer)
      await user.click(fresh())
      await says(STOPPED.down)
      if (reason === 'nothing is picked') {
        await user.click(await result(/^Example shirt/))
        expect(statusLine()).toBe('254 products')
      } else {
        await user.click(tab('Categories'))
        await says(/^120 categories$/)
      }
    },
  )

  it('says nothing of what was picked when it fails after that', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    const release = hold(network, isOfPicked, noAnswer)
    await user.click(fresh())
    await user.click(await result(/^Example shirt/))
    expect(shown()).toEqual([])
    release()
    await says('254 products')
  })

  it('gives way to a new search, which has its own pages', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    const release = hold(network, isOfPicked)
    await user.click(fresh())
    await says('Getting fresh data…')
    await user.type(search(), 'sock')
    await says('250 products')
    expect(fresh()).toHaveAttribute('aria-busy', 'false')
    const before = results().length
    await user.click(button(/^Show \d+ more$/))
    await waitFor(() => expect(results().length).toBeGreaterThan(before))
    release()
    await wait(100)
    // It was of another list.
    expect(announced()).not.toMatch('up to date')
  })

  it('lets the next page come when only other things are on their way', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isOf('brands'), never)
    network.asked.length = 0
    await user.click(fresh())
    await waitFor(() => expect(network.asked.some(isSearch)).toBe(true))
    // As long as it is seen, at least.
    await wait(500)
    expect(statusLine()).toBe('Getting fresh data…')
    await user.click(button('Show 25 more'))
    await waitFor(() => expect(results()).toHaveLength(50))
  })

  it('says at once that the next page failed, and asks for it again', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isOf('brands'), never)
    await user.click(fresh())
    // As long as it is seen, at least.
    await wait(500)
    expect(statusLine()).toBe('Getting fresh data…')
    const works = change(network, isSearch, noAnswer)
    await user.click(button('Show 25 more'))
    await says(STOPPED.down)
    expect(results()).toHaveLength(25)
    works()
    await user.click(button('Try again'))
    await waitFor(() => expect(results()).toHaveLength(50))
    expect(statusLine()).toBe('Getting fresh data…')
  })

  it('says that the products failed only when it can be asked again', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isSearch, noAnswer)
    const release = hold(network, isOf('brands'))
    await user.click(fresh())
    // As long as it is seen, at least.
    await wait(500)
    expect(statusLine()).toBe('Getting fresh data…')
    release()
    await says(STOPPED.down)
  })

  it('gives way to another type, and can be asked again there', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: TYPES } })
    await says('254 products')
    const works = change(network, () => true, never)
    await user.click(fresh())
    await says('Getting fresh data…')
    await user.click(tab('Categories'))
    expect(statusLine()).toBe('120 categories')
    works()
    const release = hold(network, isOf('categories'))
    await user.click(fresh())
    expect(statusLine()).toBe('Getting fresh data…')
    release()
    await heard('The list is up to date')
    expect(statusLine()).toBe('120 categories')

    await user.click(tab('Brands'))
    await says(/^\d+ brands$/)
    change(network, () => true, never)
    await user.click(fresh())
    expect(statusLine()).toBe('Getting fresh data…')
    await user.click(tab('Categories'))
    expect(statusLine()).toBe('120 categories')
  })

  it('gives way to a filter', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    change(network, isOfPicked, never)
    await user.click(fresh())
    await choose(user, 'Brand', 'Brand 006')
    await says(/^1 product$/)
  })

  it('goes on while its names are searched, which asks for nothing', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: 'category' } })
    await says('120 categories')
    change(network, isOf('categories'), never)
    await user.click(fresh())
    await user.type(search(), 'women')
    await wait(300)
    expect(statusLine()).toBe('Getting fresh data…')
  })

  it('says nothing of an old failure while it is asked again', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: TYPES } })
    await says('254 products')
    const works = change(network, isOf('categories'), noAnswer)
    await user.click(fresh())
    await says(STOPPED.down)
    works()
    change(network, isOf('categories'), never)
    await user.click(button('Try again'))
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    await user.click(tab('Categories'))
    expect(statusLine()).toBe('120 categories')
  })

  it('says nothing of an old failure of what is picked while it is asked again', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    const works = change(network, isOfPicked, noAnswer)
    await user.click(fresh())
    await says(STOPPED.down)
    works()
    change(network, isOfPicked, never)
    await user.click(button('Try again'))
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
  })

  it('is only said to fail by the latest one', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await waitFor(() => expect(shown()[0]).toMatch(/Example shirt/))
    await says('254 products')
    const { answer } = network
    const release = hold(network, isOfPicked, noAnswer)
    await user.click(fresh())
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    network.answer = answer
    await user.click(fresh())
    await heard('The list is up to date')
    release()
    await wait(100)
    expect(statusLine()).toBe('1 product')
  })

  it('only asks for the lists when nothing is picked', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    network.asked.length = 0
    await user.click(fresh())
    await heard('The list is up to date')
    expect(network.asked.some(isOf('health'))).toBe(false)
  })

  it('corrects what the field said', async () => {
    const network = serve()
    const { promise, resolve } = Promise.withResolvers<void>()
    const works = change(network, isOf('categories'), async (request) => {
      await promise
      return noAnswer(request)
    })
    const { user } = await openPicker()
    resolve()
    await says(STOPPED.down)
    works()
    await user.click(fresh())
    await says('254 products')
    await closePicker(user)
    expect(header()).not.toHaveTextContent(PROXY_PROBLEMS.down)
  })

  it('takes the place of what there was, also for names', async () => {
    const network = serve()
    const { user } = await openPicker({ options: { types: 'product,brand' } })
    await says('254 products')
    const one = (item: object) => async () =>
      Response.json({ items: [item], total: 1, page: 1, lastPage: 1 })
    change(
      network,
      isSearch,
      one({ id: 7, name: 'New', variant: '', productNumber: 'N', uri: 'new' }),
    )
    await user.click(fresh())
    await says(/^1 product$/)
    expect(results()).toHaveLength(1)

    await user.click(tab('Brands'))
    await says(/^\d\d+ brands$/)
    const brand = one({ id: 7, name: 'New', uri: 'new' })
    const release = hold(network, isOf('brands'), brand)
    await user.click(fresh())
    expect(statusLine()).toBe('Getting fresh data…')
    release()
    await says(/^1 brand$/)
  })

  it('waits for what is on its way', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isSearch, never)
    const isFresh = () => network.asked.some((one) => queryOf(one).has('fresh'))
    await user.click(button('Show 25 more'))
    await user.click(fresh())
    expect(isFresh()).toBe(false)
    await user.type(search(), 'shirt')
    await wait(300)
    expect(network.asked.filter(isSearch)).toHaveLength(3)
    await user.click(fresh())
    expect(isFresh()).toBe(false)
  })

  it('is waited for by the next page', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    change(network, isSearch, never)
    await user.click(fresh())
    network.asked.length = 0
    await user.click(button('Show 25 more'))
    expect(network.asked.filter(isSearch)).toEqual([])
  })

  it('isn’t asked twice at the same time', async () => {
    const network = serve()
    const { user } = await openPicker()
    await says('254 products')
    network.asked.length = 0
    await user.dblClick(fresh())
    await heard('The list is up to date')
    expect(network.asked.filter(isSearch)).toHaveLength(1)
  })

  it('marks a picked one that Centra no longer has', async () => {
    const network = serve()
    const { user } = await openPicker({ content: saveOf('product', SHIRT) })
    await says('254 products')
    change(
      network,
      (request) => queryOf(request).has('ids'),
      async () => NO_ITEMS(),
    )
    await user.click(fresh())
    expect(
      await within(selection()).findByText('1 product, 1 missing'),
    ).toBeVisible()
  })
})

describe('a slow answer', () => {
  const searched = (text: string) => (request: Request) =>
    isSearch(request) && queryOf(request).get('search') === text

  it('to an old search never replaces a newer one', async () => {
    const network = serve()
    const release = hold(network, searched('sock'))
    const { user } = await openPicker()
    await says('254 products')
    await user.type(search(), 'sock')
    await waitFor(() => expect(network.asked.some(searched('sock'))).toBe(true))
    await user.clear(search())
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    release()
    await wait(100)
    const searches = network.asked.filter(isSearch).map(queryOf)
    expect(searches.map((one) => one.get('search'))).toEqual([
      null,
      'sock',
      'shirt',
    ])
    expect(statusLine()).toBe('1 product')
    expect(results()).toHaveLength(1)
    expect(await result(/^Example shirt/)).toBeVisible()
  })

  it('to an old search that fails says nothing of a newer one', async () => {
    const network = serve()
    const { promise, resolve } = Promise.withResolvers<void>()
    change(network, searched('sock'), async (request) => {
      await promise
      return noAnswer(request)
    })
    const { user } = await openPicker()
    await says('254 products')
    await user.type(search(), 'sock')
    await waitFor(() => expect(network.asked.some(searched('sock'))).toBe(true))
    await user.clear(search())
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    resolve()
    await wait(100)
    expect(statusLine()).toBe('1 product')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('to a search that was taken back leaves the list of now', async () => {
    const network = serve()
    const release = hold(network, searched('shirt'))
    const { user } = await openPicker()
    await says('254 products')
    await user.type(search(), 'shirt')
    await waitFor(() =>
      expect(network.asked.some(searched('shirt'))).toBe(true),
    )
    await user.clear(search())
    await says('254 products')
    release()
    await wait(100)
    expect(statusLine()).toBe('254 products')
    expect(results()).toHaveLength(25)
    // The list of now was still here.
    expect(network.asked.filter(isSearch)).toHaveLength(2)
  })

  it('to a longer search that was taken back leaves the one of before', async () => {
    const network = serve()
    hold(network, searched('shirts'))
    const { user } = await openPicker()
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    await user.type(search(), 's')
    await waitFor(() =>
      expect(network.asked.some(searched('shirts'))).toBe(true),
    )
    await user.keyboard('{Backspace}')
    await says(/^1 product$/)
    expect(results()).toHaveLength(1)
  })

  it('to a filter never replaces another one', async () => {
    const network = serve()
    const release = hold(
      network,
      (request) => queryOf(request).get('brands') === '5',
    )
    const { user } = await openPicker()
    await says('254 products')
    await choose(user, 'Brand', 'Brand 005')
    await choose(user, 'Brand', 'Brand 006')
    expect(await result(/^Example trousers/)).toBeVisible()
    await says(/^1 product$/)
    release()
    await wait(100)
    expect(results()).toHaveLength(1)
    expect(await result(/^Example trousers/)).toBeVisible()
  })

  it('with the next page isn’t added to another search', async () => {
    const network = serve()
    const release = hold(
      network,
      (request) => isSearch(request) && queryOf(request).get('page') === '2',
    )
    const { user } = await openPicker()
    await says('254 products')
    await user.click(button('Show 25 more'))
    await user.type(search(), 'shirt')
    await says(/^1 product$/)
    release()
    await wait(100)
    expect(results()).toHaveLength(1)
  })

  it('of another type never replaces the open one', async () => {
    const network = serve()
    const release = hold(network, isSearch)
    const { user } = await openPicker({ options: { types: TYPES } })
    await user.click(tab('Brands'))
    await says(/^\d+ brands$/)
    release()
    await wait(100)
    expect(statusLine()).toMatch(/^\d+ brands$/)
    expect(await result(/^Brand 002$/)).toBeVisible()
  })

  it('with old names never replaces the fresh ones', async () => {
    const network = serve()
    const only = (name: string) => async () =>
      Response.json({
        items: [{ id: 7, name, uri: 'one' }],
        total: 1,
        page: 1,
        lastPage: 1,
      })
    change(network, isOf('brands'), only('Old'))
    const release = hold(network, isOf('brands'))
    const { user } = await openPicker()
    await says('254 products')
    change(network, isOf('brands'), only('New'))
    await user.click(button(/^Get fresh data from Centra/))
    await heard('The list is up to date')
    release()
    await wait(100)
    await user.click(screen.getByRole('combobox', { name: 'Brand' }))
    expect(await screen.findByRole('option', { name: 'New' })).toBeVisible()
  })

  it('of another address isn’t shown', async () => {
    const network = serve()
    const release = hold(
      network,
      (request) => isSearch(request) && !request.url.includes('/qa/'),
    )
    const { change: changeStory } = await openPicker()
    await says('Getting the products…')
    changeStory({ options: { proxyUrl: PROXY, environment: 'qa' } })
    expect(await result(/^QA example shirt/)).toBeVisible()
    release()
    await wait(100)
    expect(await result(/^QA example shirt/)).toBeVisible()
  })
})
