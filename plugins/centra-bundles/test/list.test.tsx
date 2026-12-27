// The list of bundles, in the modal that the field opens.
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { answerCentra } from '../../../packages/sb-centra-proxy/test/world'
import { PROXY_PROBLEMS } from '../src/proxy'
import { never, noAnswer, PROXY, passMinute, serve } from './network'
import { openModal } from './open-modal'

const order = (id: number) => ({ id, sections: [{ id: 12, products: [102] }] })
const saved = (...ids: number[]) => ({ format: 1, bundles: ids.map(order) })

const real = { options: { proxyUrl: PROXY } }

const list = () => screen.findByRole('list', { name: 'Bundles' })
const rows = () =>
  within(screen.getByRole('list', { name: 'Bundles' }))
    .getAllByRole('listitem')
    .map((row) => within(row).getAllByRole('button')[0] as HTMLElement)
const row = (name: RegExp) => screen.getByRole('button', { name })
const announced = () => document.querySelector('#announcements')?.textContent
const status = () => document.querySelector('[data-slot=status]')?.textContent
const says = (text: string) => waitFor(() => expect(status()).toBe(text))
const search = () => screen.getByRole('searchbox', { name: 'Search bundles' })
const freshButton = () => row(/^Get fresh data from Centra$/)
const choose = async (user: UserEvent, label: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}
/** Keeps back every answer, until they are let go. */
const hold = (network: ReturnType<typeof serve>, answer = network.answer) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  network.answer = async (request) => {
    await promise
    return answer(request)
  }
  return resolve
}
const title = (name: string) => screen.getByRole('heading', { level: 2, name })

// jsdom has no layout to tell what is visible, and never scrolls.
beforeEach(() => {
  Element.prototype.checkVisibility = () => true
})

describe('the list', () => {
  it('has only the bundles, from every page of the store’s products', async () => {
    const network = serve()
    await openModal({ ...real, content: saved(501) })
    await list()
    expect(rows().map((one) => one.textContent)).toEqual([
      expect.stringMatching(/^Example outfit.*Custom order$/),
      expect.stringMatching(/^Example gift box/),
    ])
    const pages = network.asked
      .map(({ url }) => new URL(url).searchParams)
      .filter((query) => query.get('limit') === '100')
    // The invented store has 253 products that Centra lists.
    expect(pages.map((query) => query.get('page'))).toEqual(['1', '2', '3'])
    expect(pages.every((query) => !query.has('fresh'))).toBe(true)
  })

  it('has the picture of a bundle, and says where it isn’t sold', async () => {
    await openModal()
    await list()
    expect(row(/^Dining room for six/).querySelector('img')).toHaveAttribute(
      'src',
      expect.stringMatching(/^data:image/),
    )
    expect(row(/^Weekend outfit/)).toHaveAccessibleName(
      /Not sold in Norway and Switzerland/,
    )
    expect(row(/^Sofa refresh/)).not.toHaveAccessibleName(/Not sold|Nothing to/)
  })

  it('shows 25 bundles, and more of them with the focus on the first new one', async () => {
    const { user } = await openModal()
    await list()
    expect(status()).toBe('32 bundles')
    expect(rows()).toHaveLength(25)
    await user.click(row(/^Show 7 more$/))
    expect(rows()).toHaveLength(32)
    expect(rows()[25]).toHaveFocus()
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull()
  })

  it('has the shape of its rows until the bundles arrive', async () => {
    serve().answer = never
    await openModal(real)
    expect(status()).toBe('Getting the bundles…')
    expect(document.querySelectorAll('[data-slot=skeleton]').length).toBe(24)
    expect(screen.queryByText(/no bundles|you choose/i)).toBeNull()
  })

  it('reads the store again when it changes between two pages', async () => {
    const network = serve()
    const works = network.answer
    network.answer = async (request) => {
      const response = await works(request)
      const query = new URL(request.url).searchParams
      if (query.get('page') !== '2' || query.has('fresh')) return response
      return Response.json({ ...(await response.json()), total: 252 })
    }
    await openModal(real)
    await list()
    const pages = network.asked.filter(({ url }) => url.includes('limit=100'))
    expect(pages).toHaveLength(6)
    expect(pages.slice(3).every(({ url }) => /fresh=true/.test(url))).toBe(true)
  })
})

describe('the search and the filters', () => {
  it('search by name, whatever the capital letters', async () => {
    const { user } = await openModal()
    await list()
    await user.type(search(), ' dining ROOM ')
    await says('3 bundles')
    expect(rows().map((one) => one.textContent)).toEqual([
      expect.stringMatching(/^Dining room for six/),
      expect.stringMatching(/^Dining room for two/),
      expect.stringMatching(/^Dining room for four/),
    ])
    await user.click(row(/^Clear the search$/))
    await says('32 bundles')
  })

  it('leave the bundles of a category', async () => {
    const { user } = await openModal({ content: saved(612) })
    await list()
    await choose(user, 'Category', 'Kitchen')
    await says('7 bundles')
    expect(row(/^Tea for two/)).toBeVisible()
    // Nobody knows the category of one that is missing.
    expect(screen.queryByText('Bundle 612')).toBeNull()
  })

  it('leave the bundles with an order, or without one', async () => {
    const { user } = await openModal({ content: saved(502, 612) })
    await list()
    await choose(user, 'Bundle order', 'Custom order')
    await says('2 bundles')
    expect(row(/^Breakfast for two.*Custom order$/)).toBeVisible()
    expect(row(/^Bundle 612/)).toBeVisible()
    await choose(user, 'Bundle order', 'Centra’s order')
    await says('31 bundles')
  })

  it('start again from the first page', async () => {
    const { user } = await openModal()
    await list()
    await user.click(row(/^Show 7 more$/))
    await user.type(search(), 'o')
    await user.clear(search())
    await waitFor(() => expect(rows()).toHaveLength(25))
  })

  it('say when no bundle matches, and are cleared together', async () => {
    const { user } = await openModal()
    await list()
    await choose(user, 'Category', 'Kitchen')
    await choose(user, 'Bundle order', 'Centra’s order')
    await user.type(search(), 'curtains')
    expect(await screen.findByText('No bundle matches')).toBeVisible()
    expect(status()).toBe('0 bundles')
    await user.click(row(/^Clear search and filters$/))
    await says('32 bundles')
    expect(search()).toHaveValue('')
    expect(search()).toHaveFocus()
    expect(
      screen.getByRole('combobox', { name: 'Category' }),
    ).toHaveTextContent('All categories')
    expect(
      screen.getByRole('combobox', { name: 'Bundle order' }),
    ).toHaveTextContent('All bundles')
  })
})

describe('an open bundle', () => {
  it('is the first that can be ordered, before the editor chooses', async () => {
    await openModal({ content: saved(612) })
    await list()
    expect(title('Dining room for six')).toBeVisible()
    expect(row(/^Dining room for six/)).toHaveAttribute('aria-current', 'true')
  })

  it('gets the focus with the keyboard, and gives it back', async () => {
    const { user } = await openModal()
    await list()
    row(/^Breakfast for two/).focus()
    await user.keyboard('{Enter}')
    expect(title('Breakfast for two')).toHaveFocus()
    await user.tab({ shift: true })
    expect(row(/^Breakfast for two/)).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    expect(row(/^Breakfast for two/)).not.toHaveFocus()
  })

  it('says where it isn’t sold, and only a fixed one has nothing to order', async () => {
    const { user } = await openModal()
    await list()
    await user.click(row(/^Weekend outfit/))
    // In its row, and where it is open.
    expect(screen.getAllByText(/Not sold in Norway/)).toHaveLength(2)
    expect(screen.queryByText('Nothing to order')).toBeNull()
  })

  it('goes back to the same search, filter and page', async () => {
    const { user } = await openModal()
    await list()
    await choose(user, 'Category', 'Living')
    await user.type(search(), 'r')
    await says('13 bundles')
    await user.click(row(/^Reading corner/))
    await user.click(row(/^All bundles$/))
    expect(search()).toHaveValue('r')
    expect(status()).toBe('13 bundles')
    expect(
      screen.getByRole('combobox', { name: 'Category' }),
    ).toHaveTextContent('Living')
    expect(row(/^Reading corner/)).toHaveFocus()
  })

  it('explains that a fixed one has nothing to order', async () => {
    const { user } = await openModal()
    await list()
    const gift = row(/^Starter gift box/)
    expect(gift).toHaveAccessibleName(
      /Nothing to order: one product per section/,
    )
    await user.click(gift)
    expect(title('Starter gift box')).toHaveFocus()
    expect(
      screen.getByText(/Each section of this bundle has one product/),
    ).toBeVisible()
  })
})

describe('a bundle that is missing in Centra', () => {
  it('is marked with its reason, and the others keep their mark', async () => {
    const { events } = await openModal({ content: saved(612, 501) })
    await list()
    expect(rows()[0]).toHaveAccessibleName(
      /^Bundle 612 Missing in Centra It may be inactive, or outside/,
    )
    expect(status()).toBe('33 bundles')
    expect(events).not.toContain('update')
  })

  it('isn’t one that the pages left out, because it is asked for by its ID', async () => {
    const network = serve()
    const works = network.answer
    network.answer = async (request) => {
      const response = await works(request)
      if (!request.url.includes('limit=100')) return response
      const page = await response.json()
      const items = page.items.filter(({ id }: { id: number }) => id !== 502)
      return Response.json({ ...page, items })
    }
    // 101 is a product and not a bundle. 3000000000 can't be an ID in Centra.
    await openModal({ ...real, content: saved(502, 101, 999, 3_000_000_000) })
    await list()
    expect(row(/^Example gift box.*Custom order$/)).toBeVisible()
    for (const id of [101, 999, 3_000_000_000]) {
      expect(row(new RegExp(`^Bundle ${id} Missing`))).toBeVisible()
    }
    const byId = network.asked.filter(({ url }) => url.includes('ids='))
    expect(byId).toHaveLength(1)
    expect(new URL(byId[0]?.url ?? '').searchParams.get('ids')).toBe(
      '502,101,999',
    )
  })

  it.each(['in its row', 'where it is open'])(
    'loses only its order, %s, and gets it back',
    async (where) => {
      const { user, saved: stored } = await openModal({
        content: saved(501, 612, 502),
      })
      await list()
      if (where === 'in its row') {
        await user.click(row(/^Remove order of bundle 612$/))
        // The one that takes its place.
        expect(row(/^Dining room for six/)).toHaveFocus()
      } else {
        await user.click(row(/^Bundle 612/))
        expect(screen.getAllByText('Missing in Centra')).toHaveLength(2)
        await user.click(row(/^Remove order$/))
        expect(title('Dining room for six')).toHaveFocus()
      }
      expect(stored).toEqual([saved(501, 502)])
      expect(screen.queryByText('Bundle 612')).toBeNull()

      await user.click(await screen.findByRole('button', { name: 'Undo' }))
      expect(stored.at(-1)).toEqual(saved(501, 612, 502))
      expect(row(/^Bundle 612/)).toBeVisible()
      await waitFor(() => expect(announced()).toBe('Undone'))
    },
  )

  it('can be the only one, and then its order leaves an empty list', async () => {
    const { user, saved: stored } = await openModal({ content: saved(612) })
    await list()
    await user.click(row(/^Remove order of bundle 612$/))
    expect(stored).toEqual([saved()])
  })

  it('gives the focus to the one before, or to the fresh data', async () => {
    const { user } = await openModal({ content: saved(612, 613) })
    await list()
    await user.type(search(), 'bundle 61')
    await says('2 bundles')
    await user.click(row(/^Remove order of bundle 613$/))
    expect(row(/^Bundle 612/)).toHaveFocus()
    await user.click(row(/^Remove order of bundle 612$/))
    expect(freshButton()).toHaveFocus()
  })

  it('can be removed right after another one', async () => {
    const { user, saved: stored } = await openModal({
      content: saved(612, 613, 614),
    })
    await list()
    await user.click(row(/^Remove order of bundle 612$/))
    await user.click(row(/^Remove order of bundle 613$/))
    expect(stored.at(-1)).toEqual(saved(614))
    const [first] = await screen.findAllByRole('button', { name: 'Undo' })
    await user.click(first as HTMLElement)
    await waitFor(() => expect(stored).toHaveLength(3))
    expect(stored.at(-1)).toMatchObject({ bundles: { length: 2 } })
  })
})

describe('the undo of a removed order', () => {
  const remove = async () => {
    const story = await openModal({ content: saved(501, 612) })
    await list()
    await story.user.click(row(/^Remove order of bundle 612$/))
    return story
  }
  const field = (name: RegExp) => screen.findByRole('button', { name })

  it('is still offered after the modal closes', async () => {
    const { user, saved: stored } = await remove()
    await user.click(row(/^Done$/))
    await field(/^1 custom order /)
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(stored.at(-1)).toEqual(saved(501, 612))
    expect(await field(/^2 custom orders/)).toBeVisible()
  })

  it.each([
    [
      'its time has passed',
      (left: { removed: { until: number }[] }) => {
        for (const one of left.removed) one.until = Date.now() - 1
      },
    ],
    [
      'the story has changed',
      (left: { after: unknown }) => {
        left.after = saved(501, 502)
      },
    ],
    [
      'what is stored can’t be read',
      (left: { removed: unknown }) => {
        left.removed = {}
      },
    ],
    [
      'its order can’t be read',
      (left: { removed: { order: unknown }[] }) => {
        for (const one of left.removed) one.order = { id: '612' }
      },
    ],
    [
      'its place is no list',
      (left: { removed: { before: unknown }[] }) => {
        for (const one of left.removed) one.before = 501
      },
    ],
    [
      'its place is after what is no ID',
      (left: { removed: { before: unknown }[] }) => {
        for (const one of left.removed) one.before = [501, 0.5]
      },
    ],
    [
      'its time is longer than it can be',
      (left: { removed: { until: number }[] }) => {
        for (const one of left.removed) one.until = Date.now() + 60_000
      },
    ],
  ])('isn’t offered after that when %s', async (_, change) => {
    const { user } = await remove()
    const key = Object.keys(sessionStorage).find((one) => /undo$/.test(one))
    const left = JSON.parse(sessionStorage.getItem(key ?? '') ?? '')
    expect(left.removed).toHaveLength(1)
    change(left)
    sessionStorage.setItem(key ?? '', JSON.stringify(left))
    await user.click(row(/^Done$/))
    await field(/^1 custom order /)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('goes away when the story changes', async () => {
    const { change } = await remove()
    await screen.findByRole('button', { name: 'Undo' })
    change({ content: saved(502) })
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(),
    )
    expect(row(/^Breakfast for two.*Custom order$/)).toBeVisible()
  })
})

describe('fresh data', () => {
  it('is asked to Centra, and the list stays meanwhile', async () => {
    const network = serve()
    const { user } = await openModal(real)
    await list()
    const before = network.asked.length
    const release = hold(network)
    await user.click(freshButton())
    expect(status()).toBe('Getting fresh data…')
    expect(rows()).toHaveLength(2)
    // One question at a time.
    await user.click(freshButton())
    release()
    await says('2 bundles')
    await waitFor(() => expect(announced()).toBe('The list is up to date'))
    const asked = network.asked.slice(before).map(({ url }) => url)
    // The three pages, and the open bundle.
    expect(asked).toHaveLength(4)
    expect(asked.filter((url) => url.includes('/bundles/501'))).toHaveLength(1)
    expect(asked.every((url) => url.includes('fresh=true'))).toBe(true)
  })

  it('can no longer have the category that was chosen', async () => {
    const network = serve()
    const { user } = await openModal(real)
    await list()
    await choose(user, 'Category', 'Women / Shirts')
    await says('1 bundle')
    const works = network.answer
    network.answer = async (request) => {
      if (request.url.includes('/bundles/')) return works(request)
      const page = await (await works(request)).json()
      const items = page.items.map((item: object) => ({
        ...item,
        category: null,
      }))
      return Response.json({ ...page, items })
    }
    await user.click(freshButton())
    await says('2 bundles')
    expect(
      screen.getByRole('combobox', { name: 'Category' }),
    ).toHaveTextContent('All categories')
  })
})

describe('a store without bundles', () => {
  const withoutBundles = async (request: Request) =>
    Response.json(
      JSON.parse(
        (await (await answerCentra(request)).text()).replaceAll(
          /"bundle":\{"type":"\w+"\}/g,
          '"bundle":null',
        ),
      ),
    )

  it('says where to create one, and looks again', async () => {
    const network = serve({ centra: withoutBundles })
    const { user } = await openModal(real)
    expect(await screen.findByText('Centra has no bundles yet')).toBeVisible()
    expect(status()).toBe('No bundles')
    expect(screen.getByText('The bundle you choose opens here.')).toBeVisible()

    network.answer = serve().answer
    await user.click(row(/^Get fresh data$/))
    expect(freshButton()).toHaveFocus()
    expect(await list()).toBeVisible()
  })

  it('still has the missing ones, whose order can be removed', async () => {
    serve({ centra: withoutBundles })
    await openModal({ ...real, content: saved(501) })
    await list()
    expect(row(/^Bundle 501 Missing in Centra/)).toBeVisible()
    expect(title('Bundle 501')).toBeVisible()
  })
})

describe('an error', () => {
  it('before there is a list says who can fix it, and tries again', async () => {
    const network = serve()
    const works = network.answer
    network.answer = (request) =>
      request.url.includes('limit=100') ? noAnswer(request) : works(request)
    const { user } = await openModal({ ...real, content: saved(501) })
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(
      /can’t be loaded.*No proxy answers.*developer/,
    )
    expect(status()).toBe('')
    // Nobody knows whether it is missing.
    expect(screen.queryByText('Bundle 501')).toBeNull()

    network.answer = works
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(freshButton()).toHaveFocus()
    expect(await list()).toBeVisible()
    expect(network.asked.some(({ url }) => url.includes('fresh'))).toBe(false)
    // It isn't fresh, so it isn't said to be.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(announced()).not.toBe('The list is up to date')
  })

  it('of too many requests says so without a list and over it, until the minute ends', async () => {
    const network = serve()
    await network.reachLimit()
    // With an error in the field, the modal wouldn't open.
    const release = hold(network)
    const { user } = await openModal({ ...real, content: saved(501) })
    release()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Too many requests. Try again in a minute.')
    passMinute()
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await list()).toBeVisible()
    await says('2 bundles')

    await network.reachLimit()
    await user.click(freshButton())
    await says('Too many requests.Try again')
    expect(rows()).toHaveLength(2)
    passMinute()
    await user.click(row(/^Try again$/))
    await says('2 bundles')
  })

  it('of an address that isn’t a proxy says so', async () => {
    const network = serve()
    const works = network.answer
    network.answer = async (request) =>
      request.url.includes('limit=100') ? Response.json({}) : works(request)
    await openModal(real)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      PROXY_PROBLEMS.url,
    )
  })

  it.each([
    ['The proxy', noAnswer, 'The proxy stopped answering.'],
    [
      'Centra',
      async () =>
        Response.json({ error: { code: 'centra_busy' } }, { status: 503 }),
      'Centra stopped answering.',
    ],
    [
      'something else',
      async () =>
        Response.json({ error: { code: 'unexpected' } }, { status: 500 }),
      'The proxy failed.',
    ],
  ])(
    'of %s keeps the list, the search and the order',
    async (_, answer, text) => {
      const network = serve()
      const works = network.answer
      const { user, events } = await openModal({ ...real, content: saved(501) })
      await list()
      await user.type(search(), 'outfit')
      network.answer = answer
      await user.click(freshButton())
      await says(`${text}Try again`)
      expect(rows()).toHaveLength(1)
      expect(row(/^Example outfit.*Custom order$/)).toBeVisible()

      const release = hold(network, works)
      await user.click(row(/^Try again$/))
      expect(freshButton()).toHaveFocus()
      expect(status()).toBe('Getting fresh data…')
      release()
      await says('1 bundle')
      expect(events).not.toContain('update')
    },
  )

  it.each([
    ['no_token', 'No preview token. Ask a space admin.'],
    ['unknown_route', 'No proxy found. Ask your developer.'],
    ['qa_not_set_up', 'QA isn’t set up. Ask your developer.'],
    ['misconfigured', 'Wrong proxy setup. Ask your developer.'],
    ['unsupported', 'No bundle support. Ask your developer.'],
  ])(
    'over a list says who can fix %s, which trying again can’t',
    async (code, text) => {
      const network = serve()
      const { user } = await openModal(real)
      await list()
      network.answer = async () =>
        Response.json({ error: { code } }, { status: 400 })
      await user.click(freshButton())
      await says(text)
      expect(rows()).toHaveLength(2)
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    },
  )

  it('of an option that changes meanwhile takes the place of the list', async () => {
    const { change } = await openModal()
    await list()
    change({ options: { proxyUrl: 'demo', environment: 'staging' } })
    expect(await screen.findByText('The bundles can’t be shown')).toBeVisible()
    const main = within(screen.getByRole('main'))
    expect(main.getByText(/environment is wrong/)).toBeVisible()
  })

  it('of the saved data takes the place of the list too', async () => {
    const { change } = await openModal()
    await list()
    change({ content: { format: 99 } })
    expect(await screen.findByText('The bundles can’t be shown')).toBeVisible()
  })
})

it.each([
  ['environment', { proxyUrl: PROXY, environment: 'qa' }],
  ['proxy', { proxyUrl: 'demo' }],
])('starts again with another %s', async (_, options) => {
  serve()
  const { user, change } = await openModal(real)
  await list()
  await user.type(search(), 'outfit')
  change({ options: { updates: 'off', ...options } })
  await waitFor(() => expect(search()).toHaveValue(''))
})
