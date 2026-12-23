import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Placeholder } from '#components/placeholder'
import { ProductRow } from '#components/product-row'
import {
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { VersionLine } from '#components/version-line'
import { addAnnouncements } from '#lib/announce'
import { showTheme } from '#lib/theme'
import { Alone } from '../src/app'
import { VERSIONS } from '../src/hard-cases'
import '../src/style.css'

/** A desktop's modal, and the narrowest one that Storyblok leaves on a phone. */
const WIDTHS = [1232, 250]

const openPage = async () => {
  location.hash = '#components'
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
afterEach(() => {
  history.replaceState(null, '', location.pathname + location.search)
  showTheme('field')
})

const problems = async () => {
  // A colour that is still changing has a contrast that nobody sees. The
  // placeholder never stops.
  const ending = document
    .getAnimations()
    .filter((one) => one.effect?.getComputedTiming().endTime !== Infinity)
  await Promise.all(ending.map((one) => one.finished.catch(() => {})))
  const { violations } = await axe.run()
  return violations.map(({ id, nodes }) => [
    id,
    ...nodes.map((node) => `${node.html} ${node.failureSummary}`),
  ])
}

describe.each(WIDTHS)('the page with every component, at %i px', (width) => {
  beforeEach(async () => {
    await page.viewport(width, 800)
    await openPage()
  })

  it('has no accessibility problem', async () => {
    expect(await problems()).toEqual([])
  })

  it('has none when a search finds nothing', async () => {
    await page.getByRole('searchbox').fill('zzz')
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
    expect(document.documentElement.scrollWidth).toBe(width)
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
    await page.getByRole('searchbox').fill('chair')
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
      ]
      const screen = await render(
        <div className="@container">
          <Placeholder
            label="Getting the products…"
            rows={1}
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
