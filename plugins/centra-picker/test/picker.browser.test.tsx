// What only a real browser knows of the picker: its places, its sizes, what
// scrolls and what axe finds.
import axe from 'axe-core'
import { demoProxy } from 'ui/demo/proxy'
import { STOPPED } from 'ui/lib/proxy'
import { showTheme } from 'ui/lib/theme'
import { toast } from 'ui/lib/toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Story, type StoryProps } from './modal-story'
import '../src/style.css'

type Size = [width: number, height: number]
const WIDE: Size = [1230, 700]
const NARROW: Size = [352, 612]

const TYPES = 'product,category,brand,collection'
const saveOf = (type: string, ...ids: number[]) => ({
  format: 1,
  type,
  items: ids.map((id) => ({ id })),
})
/** One is missing, one has a long name and one isn't sold everywhere. */
const PICKED = saveOf('product', 4107, 4205, 3987, 4803, 4702, 4102)
/** So many that they scroll in any window. */
const LONG = [
  4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108, 4200, 4201, 4202,
]

const open = async ([width, height]: Size, props: StoryProps = {}) => {
  await page.viewport(width, height)
  // Notices are outside React, and a new page has none.
  toast.dismiss()
  await render(<Story {...props} />)
}
const loaded = (name = 'Products') =>
  expect.element(page.getByRole('list', { name, exact: true })).toBeVisible()

/** The codes that a proxy can answer with, and what the picker says of each. */
const CODES = {
  access_denied: 'denied',
  no_token: 'token',
  qa_not_set_up: 'qa',
  misconfigured: 'settings',
  centra_busy: 'centra',
  too_many_requests: 'busy',
  storyblok_unavailable: 'storyblok',
  unexpected: 'failed',
  unsupported: 'unsupported',
} as const
const PROXY = { proxyUrl: 'https://proxy.example.com' }
/** The demo behind an address, so that a test can stop it. */
const serve = () => {
  const proxy = {
    code: undefined as string | undefined,
    /** What the connection says instead of what the demo does. */
    supports: {},
    wait: Promise.resolve(),
  }
  vi.stubGlobal('fetch', async (input: string | URL) => {
    await proxy.wait
    if (proxy.code)
      return Response.json({ error: { code: proxy.code } }, { status: 500 })
    const path = String(input).split('/v1/')[1] ?? ''
    const answer = Object(await demoProxy(path))
    return Response.json(
      path === 'health'
        ? { ...answer, supports: { ...answer.supports, ...proxy.supports } }
        : answer,
    )
  })
  return proxy
}

const boxOf = (element: Element) => element.getBoundingClientRect()
const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const pane = () => get('[data-slot=list-pane]')
const status = () => get('[data-slot=status]')
/** Whether what it says is inside its line. "Try again" is easy to touch, so it is
    larger than its text. */
const isWhole = () => {
  const [line, text] = [status(), status().firstElementChild as Element].map(
    boxOf,
  )
  if (!line || !text) return false
  return (
    text.top >= line.top &&
    text.bottom <= line.bottom &&
    text.left >= line.left &&
    text.right <= line.right
  )
}
/** The part that scrolls, which is the whole pane where there is little height. */
const scrollerOf = (within: Element) => {
  const found = [within, ...within.querySelectorAll('div')].find(
    (one) => getComputedStyle(one).overflowY === 'auto',
  )
  if (!found) throw new Error('Nothing scrolls')
  return found
}
const boxes = () => [
  ...document.querySelectorAll<HTMLInputElement>('[data-result]'),
]
const rows = () => document.querySelectorAll('[data-slot=sortable-item]')
const title = () => page.getByRole('heading', { name: 'Selection' })
const opener = () => page.getByRole('button', { name: /^\d+ picked/ })
const freshButton = () => page.getByRole('button', { name: /^Get fresh data/ })
const isStill = () =>
  !document.querySelector('[aria-busy=true]') &&
  !document.getAnimations().some((one) => one instanceof CSSTransition)
const setTouch = (enabled: boolean) =>
  cdp().send('Emulation.setTouchEmulationEnabled', {
    enabled,
    maxTouchPoints: 1,
  })

/** The real mouse, which Chrome's own tools can move. */
type Point = { x: number; y: number }
const middleOf = (element: Element): Point => {
  const { x, y, width, height } = boxOf(element)
  return { x: x + width / 2, y: y + height / 2 }
}
const mouse = (
  type: 'mousePressed' | 'mouseMoved' | 'mouseReleased',
  at: Point,
) =>
  cdp().send('Input.dispatchMouseEvent', {
    type,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
    ...at,
  })
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const dragOver = async (from: Point, to: Point) => {
  await mouse('mousePressed', from)
  for (let step = 1; step <= 10; step++) {
    await mouse('mouseMoved', {
      x: from.x + ((to.x - from.x) * step) / 10,
      y: from.y + ((to.y - from.y) * step) / 10,
    })
    await frame()
  }
}

beforeEach(async () => {
  sessionStorage.clear()
  document.documentElement.lang = 'en'
  showTheme('modal')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  vi.unstubAllGlobals()
  await setTouch(false)
})

describe('where both panes fit', () => {
  it('has the results in 320 px, with the selection next to them', async () => {
    await open([768, 612], { content: PICKED })
    await loaded()
    expect(boxOf(pane()).width).toBe(320)
    await expect.element(title()).toBeVisible()
    expect(opener().query()).toBeNull()
  })

  it.each([
    ['three, the first one in a whole line', {}, [295, 143.5, 143.5]],
    ['two, in one line', { brands: false }, [143.5, 143.5]],
  ])(
    'has the filters without an empty place: %s',
    async (_, supports, widths) => {
      const proxy = serve()
      proxy.supports = supports
      await open(WIDE, { options: PROXY })
      await loaded()
      const filters = [...pane().querySelectorAll('[role=combobox]')]
      expect(filters.map((one) => boxOf(one).width)).toEqual(widths)
    },
  )

  it('turns the icon of the button for fresh data until it is there', async () => {
    const proxy = serve()
    await open(WIDE, { options: PROXY })
    await loaded()
    const icon = () =>
      getComputedStyle(get('[aria-label^="Get fresh"] svg')).animationName
    expect(icon()).toBe('none')
    const answer = Promise.withResolvers<void>()
    proxy.wait = answer.promise
    await freshButton().click()
    await expect.poll(icon).toBe('spin')
    answer.resolve()
    await expect.poll(icon).toBe('none')
  })

  it('shows an item that is picked at the end of a long selection', async () => {
    await open([1230, 400], { content: PICKED })
    await loaded()
    boxes()[2]?.click()
    await expect.poll(() => rows().length).toBe(7)
    const list = scrollerOf(get('section[aria-labelledby]'))
    const last = rows()[6] as Element
    expect(boxOf(last).bottom).toBeLessThanOrEqual(boxOf(list).bottom + 0.5)
  })

  it('is at the top of the results after a search', async () => {
    await open(WIDE)
    await loaded()
    const list = scrollerOf(pane())
    list.scrollTop = 500
    await page.getByRole('searchbox').fill('o')
    await expect.poll(() => list.scrollTop).toBe(0)
  })

  it.each([500, 400])(
    'is at the top of the results of another type, also after its undo, %i px high',
    async (height) => {
      await open([1230, height], { content: PICKED, options: { types: TYPES } })
      await loaded()
      // Their names are here from now on, so the list is there at once.
      await page.getByRole('tab', { name: 'Categories' }).click()
      await loaded('Categories')
      const list = get('[data-slot=list-scroller]')
      const scrollers = [list, pane()]
      const scrollDown = () => {
        for (const one of scrollers) one.scrollTop = 150
        expect(scrollers.some((one) => one.scrollTop > 100)).toBe(true)
      }
      const places = () => scrollers.map((one) => one.scrollTop)
      scrollDown()
      get('[data-sonner-toast] button').click()
      await loaded()
      expect(places()).toEqual([0, 0])
      scrollDown()
      get('[role=tab]:nth-of-type(2)').click()
      await loaded('Categories')
      expect(places()).toEqual([0, 0])
    },
  )
})

describe.each<[string, Size]>([
  ['tall', NARROW],
  ['low', [352, 400]],
])('where one pane fits and it is %s', (_, size) => {
  it('shows the results first, and goes back to the same place in them', async () => {
    await open(size, { content: PICKED })
    await loaded()
    expect(title().query()).toBeNull()
    const list = scrollerOf(pane())
    list.scrollTop = 700
    get('[data-slot=status] + button').click()
    await expect.element(title()).toHaveFocus()
    expect(pane().checkVisibility()).toBe(false)
    expect(rows()).toHaveLength(6)
    // Chrome keeps the place of a list that is hidden, and a browser can lose it.
    pane().style.display = 'flex'
    list.scrollTop = 0
    pane().style.display = ''

    await page.getByRole('button', { name: 'All products' }).click()
    await expect.element(opener()).toHaveFocus()
    expect(list.scrollTop).toBe(700)
    expect(title().query()).toBeNull()
  })

  it('is at the top when an undo next to the selection brings another type', async () => {
    await open(size, { content: PICKED, options: { types: TYPES } })
    await loaded()
    await page.getByRole('tab', { name: 'Categories' }).click()
    await loaded('Categories')
    const list = scrollerOf(pane())
    list.scrollTop = 300
    get('[data-slot=status] + button').click()
    await expect.element(title()).toHaveFocus()
    get('[data-sonner-toast] button').click()
    await expect.poll(() => rows().length).toBe(6)
    await page.getByRole('button', { name: 'All products' }).click()
    await loaded()
    expect(list.scrollTop).toBe(0)
  })

  it('leads back to the results when the last one is removed', async () => {
    await open(size, { content: saveOf('product', 4107) })
    await loaded()
    get('[data-slot=status] + button').click()
    await page.getByRole('button', { name: /^Remove Alder/ }).click()
    await expect.element(title()).toHaveFocus()
    await page.getByRole('button', { name: 'Pick products' }).click()
    await loaded()
    expect(get('[data-slot=status] + button').textContent).toMatch(/^0 picked/)
  })
})

it.each<[string, Size, number]>([
  ['a usual window', [768, 612], 20],
  ['a low one, with its title', [1230, 420], 120],
])(
  'drops a product where it is taken when the list is scrolled, in %s',
  async (_, size, scrolled) => {
    await open(size, {
      content: saveOf('product', ...LONG),
    })
    await loaded()
    await expect
      .poll(() => rows()[1]?.querySelector('[aria-describedby]'))
      .toBeTruthy()
    await expect.poll(isStill).toBe(true)
    const scroller = scrollerOf(get('section[aria-labelledby]'))
    scroller.scrollTop = scrolled
    // The browser chooses then which product it keeps in place.
    await frame()
    await frame()
    const names = () => [...rows()].map((one) => one.textContent)
    const before = names()
    const handles = [...rows()].map((one) =>
      middleOf(one.querySelector('[data-slot=sortable-handle]') as Element),
    )
    // The first one that is seen. Dragged down, the edge doesn't scroll the list.
    const index = handles.findIndex(({ y }) => y > boxOf(scroller).top)
    const [from, to] = handles.slice(index) as [Point, Point]
    await dragOver(from, to)
    // Long enough for it to go back, if the products moved under the pointer.
    for (let count = 0; count < 20; count++) {
      await frame()
      expect(scroller.scrollTop).toBe(scrolled)
    }
    await mouse('mouseReleased', to)
    const [taken = ''] = before.splice(index, 1)
    await expect.poll(names).toEqual(before.toSpliced(index + 1, 0, taken))
  },
)

describe('a phone on its side', () => {
  it('scrolls the search and the filters away, to leave the results room', async () => {
    await open([780, 276], { content: PICKED, options: { types: TYPES } })
    await loaded()
    const list = scrollerOf(pane())
    expect(list).toBe(pane())
    expect(boxOf(list).bottom).toBeLessThanOrEqual(boxOf(get('footer')).top)
    boxes()[3]?.closest('li')?.scrollIntoView()
    expect(boxOf(get('search')).bottom).toBeLessThanOrEqual(boxOf(list).top)
    expect(document.documentElement.scrollWidth).toBe(780)
  })

  it.each<Size>([
    [1230, 400],
    [617, 300],
    [352, 300],
    [270, 300],
  ])(
    'never has the focus behind why nothing more can be picked, in %i × %i px',
    async (...size) => {
      const proxy = serve()
      await open(size, { content: PICKED, options: { ...PROXY, max: '6' } })
      await loaded()
      proxy.code = 'centra_busy'
      await freshButton().click()
      await expect.poll(() => status().textContent).toContain(STOPPED.centra)
      const why = get(`[id="${boxes()[0]?.getAttribute('aria-describedby')}"]`)
      boxes()[0]?.focus()
      for (const [index, box] of boxes().entries()) {
        if (index > 0) await userEvent.tab()
        expect(document.activeElement).toBe(box)
        const row = boxOf(box.closest('label') as Element)
        expect(row.bottom, `${index}`).toBeLessThanOrEqual(boxOf(why).top)
      }
    },
  )

  it.each([
    [239, false],
    [240, true],
  ])('%i px high, shows the version: %s', async (height, isShown) => {
    await open([700, height])
    await loaded()
    expect(get('[data-slot=version-line]').checkVisibility()).toBe(isShown)
  })

  it('leaves room for that line only while it is there', async () => {
    const proxy = serve()
    await open([1230, 400], {
      content: PICKED,
      options: { ...PROXY, max: '6' },
    })
    await loaded()
    const room = () => getComputedStyle(pane()).scrollPaddingBottom
    expect(room()).toBe('auto')
    proxy.code = 'centra_busy'
    await freshButton().click()
    await expect.poll(room).toBe('64px')
    await page.getByRole('button', { name: /^Remove Alder ext/ }).click()
    await expect.poll(room).toBe('auto')
    expect(status().textContent).toContain(STOPPED.centra)
  })
})

describe.each([270, 352, 780])('in %i px', (width) => {
  it('moves nothing when the products arrive, or an error', async () => {
    const proxy = serve()
    const answer = Promise.withResolvers<void>()
    proxy.wait = answer.promise
    await open([width, 612], {
      content: PICKED,
      options: { ...PROXY, types: TYPES },
    })
    const measure = () =>
      ['[role=tablist]', 'search', '[data-slot=status]', 'footer'].map(
        (one) => {
          const { top, height } = boxOf(get(one))
          return [top, height]
        },
      )
    const before = measure()
    expect(status().textContent).toBe('Getting the products…')
    answer.resolve()
    await loaded()
    expect(measure()).toEqual(before)
    await expect.poll(isStill).toBe(true)

    for (const [code, problem] of Object.entries(CODES)) {
      proxy.code = code
      await freshButton().click()
      await expect
        .poll(() => status().textContent)
        .toContain(STOPPED[problem as keyof typeof STOPPED])
      await expect.element(freshButton()).toHaveAttribute('aria-busy', 'false')
      expect(measure(), code).toEqual(before)
      expect(isWhole(), code).toBe(true)
      expect(document.documentElement.scrollWidth, code).toBe(width)
    }
  })

  it('moves nothing when the most is reached, which it says in full', async () => {
    await open([width, 612], {
      content: PICKED,
      options: { types: TYPES, max: '7' },
    })
    await loaded()
    const before = boxOf(boxes()[0] as Element).top
    boxes()[0]?.click()
    await expect
      .poll(() => status().textContent)
      .toBe('7 of 7 picked. Remove one to pick another.')
    expect(boxOf(boxes()[0] as Element).top).toBe(before)
    expect(isWhole()).toBe(true)
  })

  it.each([612, 400])(
    'moves nothing when an error comes at the most, and says both, %i px high',
    async (height) => {
      const proxy = serve()
      await open([width, height], {
        content: PICKED,
        options: { ...PROXY, types: TYPES, max: '6' },
      })
      await loaded()
      const top = () => boxOf(boxes()[0] as Element).top
      const before = top()
      const why = get(`[id="${boxes()[0]?.getAttribute('aria-describedby')}"]`)
      expect(why.checkVisibility()).toBe(false)
      proxy.code = 'centra_busy'
      await freshButton().click()
      await expect.poll(() => status().textContent).toContain(STOPPED.centra)
      expect(top()).toBe(before)
      expect(why.textContent).toMatch(/^6 of 6 picked/)
      expect(boxOf(why).height).toBeGreaterThan(0)
      expect(boxOf(why).bottom).toBeLessThanOrEqual(boxOf(get('footer')).top)
      expect(why.scrollWidth).toBeLessThanOrEqual(why.clientWidth)
      expect(document.documentElement.scrollWidth).toBe(width)
    },
  )

  it('has rows that are loading as high as the ones that arrive', async () => {
    const proxy = serve()
    const answer = Promise.withResolvers<void>()
    proxy.wait = answer.promise
    await open([width, 612], {
      content: saveOf('product', 4107),
      options: { ...PROXY, pricelist: '1' },
    })
    const heights = () => {
      const [result, picked] = [
        get('[data-slot=list-scroller] li'),
        get('[data-slot=sortable-item]'),
      ].map((one) => boxOf(one).height)
      return [result, picked]
    }
    const before = heights()
    answer.resolve()
    await loaded()
    // The demo's bundles, which are the first ones, have no price.
    await page.getByRole('searchbox').fill('alder dining')
    await expect.poll(() => status().textContent).toBe('10 products')
    await expect.poll(isStill).toBe(true)
    expect(heights()).toEqual(before)
  })
})

describe('with a finger', () => {
  beforeEach(() => setTouch(true))

  it.each([270, 352])('can be touched everywhere, in %i px', async (width) => {
    await open([width, 612], { content: PICKED, options: { types: TYPES } })
    await loaded()
    const measure = () => {
      const parts = get('main').querySelectorAll(
        'button, [role=combobox], input[type=search], label:has([data-result])',
      )
      let count = 0
      for (const part of parts) {
        if (!part.checkVisibility()) continue
        count += 1
        const name = part.ariaLabel ?? part.textContent ?? ''
        // The layout of Chrome counts in parts of 1/64 px.
        expect(boxOf(part).height, name).toBeGreaterThanOrEqual(43.98)
        expect(boxOf(part).width, name).toBeGreaterThanOrEqual(43.98)
      }
      return count
    }
    expect(measure()).toBeGreaterThan(30)
    expect(document.documentElement.scrollWidth).toBe(width)
    await opener().click()
    expect(measure()).toBeGreaterThan(12)
    expect(document.documentElement.scrollWidth).toBe(width)
  })
})

it('selects no text when a result is pressed twice', async () => {
  await open(WIDE)
  await loaded()
  await userEvent.dblClick(page.getByText('Breakfast for two'))
  expect(getSelection()?.toString().trim()).toBe('')
  expect(getComputedStyle(get('label')).userSelect).toBe('none')
  expect(boxes()[1]?.checked).toBe(false)
})

describe('the pointer', () => {
  const cursor = (element: Element) => getComputedStyle(element).cursor

  it('is a hand over what can be pressed, and an arrow over what can’t', async () => {
    await open(WIDE, {
      content: PICKED,
      options: { types: TYPES, max: '6' },
    })
    await loaded()
    const pickedBox = () => boxes().find(({ checked }) => checked)
    expect(pickedBox()).toBeUndefined()
    for (const one of ['[role=tab]', '[role=combobox]', 'main button'])
      expect(cursor(get(one)), one).toBe('pointer')
    const row = boxes()[0]?.closest('label') as Element
    expect(cursor(row)).toBe('default')
    expect(cursor(boxes()[0] as Element)).toBe('default')
    const look = () => getComputedStyle(boxes()[0] as Element).backgroundColor
    const blocked = look()
    await page.getByRole('button', { name: /^Remove Alder ext/ }).click()
    await expect.poll(() => cursor(row)).toBe('pointer')
    expect(cursor(boxes()[0] as Element)).toBe('pointer')
    await expect.poll(look).not.toBe(blocked)
  })

  it('is an arrow over the handle of the only item', async () => {
    await open(WIDE, { content: saveOf('product', 4107, 4205) })
    await loaded()
    const handle = () => get('[data-slot=sortable-handle]')
    expect(cursor(handle())).toBe('grab')
    await page.getByRole('button', { name: /^Remove Alder ext/ }).click()
    await expect.poll(() => cursor(handle())).toBe('default')
  })
})

it('greys all of a result that can’t be picked, and nothing of the others', async () => {
  // The first one isn't sold everywhere.
  await open(WIDE, {
    content: saveOf('product', 4205, 4702),
    options: { max: '2' },
  })
  await loaded()
  const market = () => get('[data-slot=list-pane] [data-slot=not-sold-in]')
  const row = () => market().closest('label') as Element
  const look = () => {
    const picture = row().querySelector('[data-slot=picture]') as Element
    return {
      picture: getComputedStyle(picture).opacity,
      isGrey:
        getComputedStyle(market()).color === getComputedStyle(row()).color,
    }
  }
  expect(look()).toEqual({ picture: '0.5', isGrey: true })
  const picked = get('[data-slot=sortable-item] [data-slot=picture]')
  expect(getComputedStyle(picked).opacity).toBe('1')
  await page
    .getByRole('button', { name: /^Remove/ })
    .first()
    .click()
  await expect.poll(look).toEqual({ picture: '1', isGrey: false })
})

it('goes through the picker with the keyboard, and picks', async () => {
  await open(WIDE, { options: { types: TYPES } })
  await loaded()
  await expect.element(page.getByRole('searchbox')).toHaveFocus()
  // The button for fresh data and the three filters.
  for (let step = 0; step < 5; step++) await userEvent.tab()
  expect(document.activeElement).toBe(boxes()[0])
  await userEvent.keyboard(' ')
  await expect.poll(() => rows().length).toBe(1)
  expect(document.activeElement).toBe(boxes()[0])

  await userEvent.click(page.getByRole('tab', { name: 'Products' }))
  await userEvent.keyboard('{ArrowRight}{Enter}')
  await loaded('Categories')
  await expect.poll(() => rows().length).toBe(0)
  await expect
    .element(page.getByRole('tab', { name: 'Categories' }))
    .toHaveFocus()
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each<[string, Size, StoryProps, string | RegExp, string?]>([
    ['both panes', WIDE, { content: PICKED }, 'Dining room for six'],
    [
      'the most that is allowed',
      WIDE,
      { content: PICKED, options: { max: '6' } },
      /^6 of 6 picked/,
    ],
    [
      'more than is allowed',
      WIDE,
      { content: PICKED, options: { max: '2' } },
      /^Only 2 allowed/,
    ],
    ['nothing picked', WIDE, {}, 'Nothing is picked yet'],
    ['a narrow place', NARROW, { content: PICKED }, 'Dining room for six'],
    [
      'results that can’t be loaded',
      WIDE,
      { options: PROXY },
      /can’t be loaded/,
      'centra_busy',
    ],
    [
      'filters that aren’t supported',
      WIDE,
      { options: PROXY },
      /can’t be loaded/,
      'unsupported',
    ],
  ])(
    'has no problem that axe finds in %s',
    async (_, size, props, text, code) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      serve().code = code
      await open(size, {
        ...props,
        options: { types: TYPES, ...props.options },
      })
      await expect.element(page.getByText(text).first()).toBeVisible()
      await expect.poll(isStill).toBe(true)
      const { violations } = await axe.run('main')
      expect(violations).toEqual([])
    },
  )
})
