import axe from 'axe-core'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Placeholder } from '#components/placeholder'
import { ProductRow } from '#components/product-row'
import { SectionHeader } from '#components/section-header'
import {
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { VersionLine } from '#components/version-line'
import { addAnnouncements } from '#lib/announce'
import { showTheme } from '#lib/theme'
import { toast } from '#lib/toast'
import { Alone } from '../src/app'
import { VERSIONS } from '../src/hard-cases'
import '../src/style.css'

/** A desktop's modal, and the one of a phone of 320 px, in both themes. */
const SCREENS = ['default', 'dark'].flatMap((theme) => [
  { theme, width: 1232, isTouch: false },
  { theme, width: 270, isTouch: true },
])

/** The part of the page with only a search, because the picker has one too. */
const part = (title = 'Search and product row') =>
  page.getByRole('region', { name: title })
const searchOf = (title?: string) => part(title).getByRole('searchbox')

/** On a touch screen, what can be pressed is bigger. */
const touch = (enabled: boolean) =>
  cdp().send('Emulation.setTouchEmulationEnabled', {
    enabled,
    maxTouchPoints: 1,
  })

const openPage = async (theme = 'default') => {
  history.replaceState(
    null,
    '',
    `${location.pathname}?theme=${theme}#components`,
  )
  await render(<Alone />)
  await expect
    .element(page.getByRole('heading', { name: 'Shared components' }))
    .toBeVisible()
}

/** What `mount` gives to every plugin. */
beforeEach(() => {
  document.documentElement.lang = 'en'
  document.title = 'Shared components'
  addAnnouncements()
})
afterEach(async () => {
  history.replaceState(null, '', location.pathname)
  showTheme('field')
  await touch(false)
  // The next page would show the notices of this one.
  toast.dismiss()
})

/** No colour is still changing. */
const settle = async () => {
  // The placeholder never stops, and the fade of the tabs follows their scroll.
  const ending = document
    .getAnimations()
    .filter(
      ({ timeline, effect }) =>
        timeline === document.timeline &&
        effect?.getComputedTiming().endTime !== Infinity,
    )
  await Promise.all(ending.map((one) => one.finished.catch(() => {})))
}

const problems = async () => {
  await settle()
  const { violations } = await axe.run()
  return violations.map(({ id, nodes }) => [
    id,
    ...nodes.map((node) => `${node.html} ${node.failureSummary}`),
  ])
}

describe.each(SCREENS)(
  'every component, at $width px in the theme $theme',
  (screen) => {
    beforeEach(async () => {
      await touch(screen.isTouch)
      await page.viewport(screen.width, 800)
      await openPage(screen.theme)
    })

    it('has no accessibility problem', async () => {
      expect(await problems()).toEqual([])
    })

    it('has none when a search finds nothing', async () => {
      await searchOf().fill('zzz')
      await expect.element(page.getByText('No product matches')).toBeVisible()
      expect(await problems()).toEqual([])
    })

    it('never scrolls sideways', () => {
      const wide = [...document.querySelectorAll('main, main *')].filter(
        (element) =>
          element.scrollWidth > element.clientWidth &&
          ['auto', 'scroll'].includes(getComputedStyle(element).overflowX) &&
          element.role !== 'tablist',
      )
      expect(wide).toEqual([])
      expect(document.documentElement.scrollWidth).toBe(screen.width)
    })
  },
)

describe('the products of the page', () => {
  beforeEach(async () => {
    await page.viewport(1232, 800)
    await openPage()
  })

  it('are found again with "Clear search", and the search has the focus', async () => {
    const search = searchOf()
    await search.fill('zzz')
    await page.getByRole('button', { name: 'Clear search' }).click()
    await expect.element(search).toHaveValue('')
    await expect
      .element(page.getByText('No product matches'))
      .not.toBeInTheDocument()
    await expect.element(search).toHaveFocus()
  })

  it('are counted without what there is none of', async () => {
    const summary = (text: string) =>
      expect.element(page.getByText(text, { exact: true }))
    await summary('300 products, 2 new, 1 missing').toBeVisible()
    await part('Sortable list')
      .getByRole('button', { name: 'Remove Product 9004' })
      .click()
    await summary('299 products, 2 new').toBeVisible()
  })
})

it('shows a product whose position is typed under the name of its section', async () => {
  await page.viewport(1232, 500)
  await render(<Alone />)
  await page.getByRole('button', { name: /custom orders/ }).click()
  const chairs = page.getByRole('region', { name: 'Chairs' })
  const scroller = chairs.element().parentElement
  // Chrome can keep a moved item in view by itself. Not every browser does.
  if (scroller) scroller.style.overflowAnchor = 'none'
  const field = chairs.getByRole('textbox').last()
  await field.fill('2')
  const input = field.element()
  await userEvent.keyboard('{Enter}')
  await expect.element(input as HTMLElement).toHaveValue('2')
  await settle()

  const name = chairs.element().querySelector('[data-slot="section-header"]')
  const top = input.closest('li')?.getBoundingClientRect().top
  expect(top).toBeGreaterThanOrEqual(
    Number(name?.getBoundingClientRect().bottom),
  )
  expect(input).toHaveFocus()
})

it('gives the focus back to the products when one of two removals is undone', async () => {
  await page.viewport(1232, 800)
  await render(<Alone />)
  await page.getByRole('button', { name: /custom orders/ }).click()
  await page.getByRole('button', { name: 'Remove order' }).click()
  const removed = page.getByRole('button', { name: 'Remove Product 3987' })
  await removed.click()
  await expect.element(removed).not.toBeInTheDocument()
  const next = document.activeElement
  expect(next?.closest('[aria-label="Chairs"]')).toBeTruthy()

  // The other notice, of the order, has an "Undo" too.
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Product 3987 removed' })
    .getByRole('button', { name: 'Undo' })
    .click()
  await expect.element(removed).toBeVisible()
  expect(document.activeElement).toBe(next)
})

describe('the picker without a choice of type', () => {
  const picker = () => part('Picker')
  beforeEach(async () => {
    await page.viewport(1500, 800)
    await openPage()
  })

  it('picks products up to the most, and says why no more', async () => {
    expect(picker().getByRole('tab').query()).toBeNull()
    expect(picker().getByRole('combobox').query()).toBeNull()
    await expect
      .element(picker().getByText('2 of 5 products, 1 missing'))
      .toBeVisible()
    await searchOf('Picker').fill('mug')
    const boxes = () => picker().getByRole('checkbox').elements()
    const click = (index: number) => (boxes()[index] as HTMLElement).click()
    for (const index of [0, 1, 2]) click(index)
    await expect
      .element(
        picker()
          .getByText(/^5 of 5 picked/)
          .first(),
      )
      .toHaveTextContent('5 of 5 picked. Remove one to pick another.')
    click(3)
    expect(boxes().filter((one) => one.matches(':checked'))).toHaveLength(3)
    expect(boxes()[3]).toHaveAttribute('aria-disabled', 'true')
    expect(boxes()[0]).not.toHaveAttribute('aria-disabled')
  })
})

describe('the pointer', () => {
  const cursorsOf = (selector: string) =>
    new Set(
      [...document.querySelectorAll(selector)].map(
        (element) => getComputedStyle(element).cursor,
      ),
    )

  it('is a hand on what can be used, and an arrow on what can’t', async () => {
    await page.viewport(1232, 800)
    await openPage()
    await searchOf().fill('chair')
    const isDisabled = ':is(:disabled, [aria-disabled="true"])'
    const isHandle = '[data-slot="sortable-handle"]'

    expect(
      cursorsOf(`:is(button, a, [role="tab"]):not(${isDisabled}, ${isHandle})`),
    ).toEqual(new Set(['pointer']))
    expect(cursorsOf(isHandle)).toEqual(new Set(['grab']))
    expect(document.querySelector(isDisabled)).not.toBeNull()
    expect(cursorsOf(isDisabled)).toEqual(new Set(['default']))
  })
})

describe('a finger', () => {
  it('has at least 44 px for everything it can press', async () => {
    await touch(true)
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    await page.viewport(375, 800)
    await openPage()
    await searchOf().fill('chair')
    await settle()

    const sizeOf = (element: Element) => {
      // All of its row picks it.
      const row =
        element.matches('[type="checkbox"]') && element.closest('label')
      const { width, height } = (row || element).getBoundingClientRect()
      // A small one has a bigger area around it, which is pressed too.
      const around = getComputedStyle(element, '::before')
      const isAround = around.position === 'absolute'
      return Math.min(
        Math.max(width, isAround ? Number.parseFloat(around.width) : 0),
        Math.max(height, isAround ? Number.parseFloat(around.height) : 0),
      )
    }
    const small = [
      ...document.querySelectorAll('button, a, input, [role="tab"]'),
    ].filter((element) => element.checkVisibility() && sizeOf(element) < 44)
    expect(small).toEqual([])
  })
})

describe('the line above a list', () => {
  const SUMMARY = '1,300 products, 112 new, 101 missing'
  const partsOf = async (width: number, title: string, text = SUMMARY) => {
    await page.viewport(1232, 800)
    await render(
      <div
        className="@container"
        style={{ width }}
      >
        <SectionHeader
          title={title}
          summary={text}
        />
      </div>,
    )
    const header = document.querySelector('[data-slot="section-header"]')
    const [name, summary] = header?.children ?? []
    if (!header || !name || !summary) throw new Error('A part is missing')
    return { header, name, summary }
  }
  const isWhole = ({ scrollWidth, clientWidth }: Element) =>
    scrollWidth <= clientWidth

  it.each([
    ['next to its name', 390, 'Products', false],
    ['under its name, where it is narrow', 250, 'Products', true],
    ['under a long name', 390, 'Chairs, stools and benches', true],
  ])('has its summary %s', async (_, width, title, isUnder) => {
    const { header, name, summary } = await partsOf(width, title)
    const [above, below] = [name, summary].map((part) =>
      part.getBoundingClientRect(),
    )
    expect(Number(below?.top) >= Number(above?.bottom)).toBe(isUnder)
    expect([name, summary].every(isWhole)).toBe(true)
    // As high as while it loads.
    expect(header.getBoundingClientRect().height).toBe(40)
    expect(header.scrollHeight).toBe(header.clientHeight)
  })

  it.each([
    ['name', 'Chairs, stools and benches for the dining room', SUMMARY],
    ['summary', 'Chairs', `${SUMMARY}, 88 not sold in Norway`],
  ] as const)(
    'cuts only a %s that is wider than the line',
    async (wide, title, text) => {
      const { header, ...parts } = await partsOf(250, title, text)
      expect(isWhole(parts.name)).toBe(wide !== 'name')
      expect(isWhole(parts.summary)).toBe(wide !== 'summary')
      expect(isWhole(header)).toBe(true)
      expect(header.scrollHeight).toBe(header.clientHeight)
    },
  )
})

describe('what arrives later', () => {
  const boxOf = (selector: string) =>
    document.querySelector(selector)?.getBoundingClientRect().toJSON()

  it.each([218, 300, 450, 1200])(
    'is a notice that moves nothing, in a line of %i px',
    async (width) => {
      await page.viewport(1232, 800)
      const line = (newVersion?: typeof VERSIONS.long) => (
        <div
          className="@container"
          style={{ width }}
        >
          <VersionLine
            version="0.1.0"
            newVersion={newVersion}
          />
        </div>
      )
      const screen = await render(line())
      const before = [
        boxOf('[data-slot="version-line"]'),
        boxOf('[data-slot="version-line"] > span'),
      ]
      await screen.rerender(line(VERSIONS.long))
      await expect.element(page.getByRole('link')).toBeVisible()

      expect([
        boxOf('[data-slot="version-line"]'),
        boxOf('[data-slot="version-line"] > span'),
      ]).toEqual(before)
      const box = document.querySelector('[data-slot="version-line"]')
      expect(box?.scrollHeight).toBe(box?.clientHeight)
      expect(box?.scrollWidth).toBe(box?.clientWidth)
    },
  )

  it.each([250, 390, 1232])(
    'is a product where its placeholder was, at %i px',
    async (width) => {
      await page.viewport(width, 800)
      const placeOf = () => [
        boxOf('[data-slot="skeleton"], [data-slot="picture"]'),
        boxOf(
          '[data-slot="placeholder"] [aria-hidden] > *, [data-slot="sortable-item"]',
        ),
        // The text next to it.
        boxOf(':is([data-slot="skeleton"], [data-slot="picture"]) + div')?.x,
      ]
      const screen = await render(
        <div className="@container">
          <Placeholder
            label="Getting the products…"
            count={1}
          />
        </div>,
      )
      const before = placeOf()
      await screen.rerender(
        <div className="@container">
          <SortableList
            items={[{ id: 1 }]}
            labelOf={() => 'Mug'}
            onReorder={() => {}}
          >
            {() => (
              <>
                <SortableHandle />
                <SortablePosition />
                <ProductRow
                  name="Mug"
                  detail="Oat, MU-1"
                  price="€18.00"
                />
              </>
            )}
          </SortableList>
        </div>,
      )
      expect(placeOf()).toEqual(before)
    },
  )
})

describe('a product row in a narrow field', () => {
  const placesOf = async (
    props: Partial<ComponentProps<typeof ProductRow>>,
  ) => {
    await render(
      <div
        className="@container flex"
        style={{ width: 300 }}
      >
        <ProductRow
          name="Mug"
          {...props}
        />
      </div>,
    )
    const row = document.querySelector('[data-slot="product-row"]')
    const [first, ...others] = [...(row?.children ?? [])]
      .filter((part) => part.clientHeight > 0)
      .map((part) => part.getBoundingClientRect())
    const box = row?.getBoundingClientRect()
    if (!first || !box) throw new Error('A part is missing')
    return { box, first, last: others.at(-1) ?? first }
  }
  const middleOf = ({ top, height }: DOMRect) => top + height / 2

  it.each([
    ['nothing under its name', {}],
    ['a mark', { mark: 'new' }],
    ['a price', { price: '€18.00' }],
    ['a button', { children: <button type="button">Remove</button> }],
  ] as const)('has its picture in the middle, with %s', async (_, props) => {
    const { box, first } = await placesOf(props)
    expect(middleOf(first)).toBeCloseTo(middleOf(box), 0)
  })

  it('has the mark of a new product under its name', async () => {
    const { first } = await placesOf({ mark: 'new' })
    const mark = page.getByText('New').element().getBoundingClientRect()
    expect(mark.height).toBeGreaterThan(0)
    expect(mark.left).toBeGreaterThan(first.right)
  })

  it('gives all its width to the name and the price without a picture', async () => {
    const { box, first, last } = await placesOf({
      hasPicture: false,
      price: '€18.00',
    })
    expect(first.width).toBe(box.width)
    expect(last.left).toBe(box.left)
    expect(last.top).toBeGreaterThanOrEqual(first.bottom)
  })
})

it('has no accessibility problem in the dark field of a plugin without a modal', async () => {
  history.replaceState(null, '', '?theme=dark')
  showTheme('field')
  await page.viewport(300, 400)
  await render(
    <main>
      <h1>Texts</h1>
      <SortableList
        items={[{ id: 1 }, { id: 2 }]}
        labelOf={({ id }) => `Text ${id}`}
        onReorder={() => {}}
      >
        {({ id }) => (
          <>
            <SortableHandle />
            <SortablePosition />
            <ProductRow
              name={`Text ${id}`}
              mark={id === 1 ? 'new' : 'missing'}
              notSoldIn={['Norway']}
            />
          </>
        )}
      </SortableList>
      <VersionLine
        version="0.1.0"
        newVersion={VERSIONS.breaking}
      />
    </main>,
  )
  await userEvent.tab()
  expect(await problems()).toEqual([])
  history.replaceState(null, '', location.pathname)
})
