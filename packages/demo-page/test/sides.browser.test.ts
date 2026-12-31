import { createRequire } from 'node:module'
import type { Page } from 'playwright'
import { describe, expect, test } from 'vitest'
import { COMPUTER, openStore, PHONE, SIZES } from './open-store.ts'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const SCRIPT = '**/assets/start-*.js'
const PROBLEM = 'The store didn’t load. Reload the page to try again.'

test('a computer opens the page with the store, next to the modal', async () => {
  const { page } = await openStore({ isAsOpened: true })
  await page.getByRole('heading', { name: 'Example Home' }).waitFor()
  const store = page.getByRole('tab', { selected: true })
  expect(await store.innerText()).toBe('In the store')
  expect(await store.getAttribute('tabindex')).toBe('0')
  expect(await page.locator('#tab-story').getAttribute('tabindex')).toBe('-1')
  await page.keyboard.press('Escape')
  await page
    .getByText('Press the name of a plugin in the store to open it here.')
    .waitFor()
})

test('a phone opens the page with the story, and nothing says that the store changed', async () => {
  const { page, showStore } = await openStore(PHONE)
  const story = page.getByRole('tab', { name: 'In the story' })
  const store = page.getByRole('tab', { name: 'In the store', exact: true })
  expect(await story.getAttribute('aria-selected')).toBe('true')
  expect(await store.getAttribute('aria-selected')).toBe('false')
  const name = page.getByRole('heading', { name: 'Example Home' })
  expect(await name.count()).toBe(0)

  await showStore()
  await name.waitFor()
  expect(await story.getAttribute('aria-selected')).toBe('false')
  expect(await store.getAttribute('aria-selected')).toBe('true')
  expect(
    await page.getByRole('heading', { name: 'centra-bundles' }).count(),
  ).toBe(0)
})

test('a press slides from one tab to the other, and not with reduced motion', async () => {
  const slides = async (reducedMotion: 'reduce' | 'no-preference') => {
    const { page } = await openStore()
    await page.emulateMedia({ reducedMotion })
    return page.evaluate(async () => {
      const tab = document.querySelector('#tab-store')
      tab?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      await Object(document).activeViewTransition?.ready
      return document
        .getAnimations()
        .filter(({ effect }) =>
          Object(effect).pseudoElement?.startsWith('::view-transition'),
        )
        .map(({ effect }) => effect?.getTiming().duration)
    })
  }
  expect(await slides('no-preference')).toEqual([320, 320])
  expect(await slides('reduce')).toEqual([])
})

describe('the keyboard', () => {
  const focused = (page: Page) =>
    page.evaluate(() => {
      const one = document.activeElement as HTMLElement
      return one.title || one.textContent?.trim().replace(/\s+/g, ' ')
    })

  test('changes the tab with the arrows, and only the chosen one takes a Tab', async () => {
    const { page } = await openStore()
    const chosen = page.getByRole('tab', { selected: true })
    await chosen.focus()
    const keys = [
      ['ArrowRight', 'In the store'],
      ['ArrowRight', 'In the story'],
      ['ArrowLeft', 'In the store'],
      ['Home', 'In the story'],
      ['End', 'In the store'],
    ] as const
    for (const [key, name] of keys) {
      await page.keyboard.press(key)
      expect(await chosen.innerText()).toBe(name)
      expect(await focused(page)).toMatch(name)
    }
    await page.getByRole('button', { name: 'Edit centra-bundles' }).waitFor()
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('Edit centra-bundles')
    await page.keyboard.press('Shift+Tab')
    expect(await focused(page)).toMatch('In the store')
    await page.keyboard.press('Shift+Tab')
    expect(await focused(page)).not.toBe('In the story')
  })

  test('goes only to what is seen, and what has the focus is seen whole', async () => {
    for (const size of [COMPUTER, { width: 390, height: 844 }]) {
      const { page, showStore } = await openStore(size)
      await showStore()
      await page.getByRole('button', { name: 'Edit centra-bundles' }).focus()
      const seen: (string | undefined)[] = []
      while (seen.at(-1) !== 'Privacy') {
        seen.push(await focused(page))
        const isInView = await page.evaluate(() => {
          const one = document.activeElement
          if (!one) return false
          const { left, right, top, bottom } = one.getBoundingClientRect()
          const x = (left + right) / 2
          return [top + 2, bottom - 2].every((y) => {
            const over = document.elementFromPoint(x, y)
            return one.contains(over) || !!over?.closest('label, li')
          })
        })
        expect(isInView, seen.at(-1)).toBe(true)
        if (seen.at(-1) !== 'Privacy') await page.keyboard.press('Tab')
      }
      expect(seen).not.toContain('centra-bundles, field')
      expect(seen).toContain('Edit centra-hotspots')
    }
  })
})

test.each(['light', 'dark'] as const)(
  'the store passes axe, in %s',
  async (colorScheme) => {
    const passAxe = async (page: Page) => {
      await page.addScriptTag({ path: AXE })
      const violations = await page.evaluate(async () => {
        const { violations } = await Object(window).axe.run(document, {
          iframes: false,
        })
        return violations.map((one: { id: string; nodes: object[] }) => ({
          id: one.id,
          nodes: one.nodes.map((node) => Object(node).html),
        }))
      })
      expect(violations).toEqual([])
    }
    for (const { size } of SIZES) {
      const { page, showStore } = await openStore({ ...size, colorScheme })
      await showStore()
      await page.getByRole('button', { name: /^2: / }).click()
      await passAxe(page)

      const broken = await openStore({
        ...size,
        colorScheme,
        prepare: (page) => page.route(SCRIPT, (route) => route.abort()),
      })
      await broken.showStore()
      await broken.page.getByText(PROBLEM).waitFor()
      await passAxe(broken.page)
    }
  },
)

test('a finger has 44 px for everything, and the tabs stay over the end of the screen', async () => {
  const { page, showStore } = await openStore(PHONE)
  // The line of a phone to go home.
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { bottom: 34 },
  })
  await showStore()
  await page.getByRole('button', { name: 'Edit centra-hotspots' }).waitFor()
  const small = await page
    .locator('.sides button, .store :is(button, select, label, li):visible')
    .evaluateAll((all) =>
      all
        .map((one) => {
          const { width, height } = one.getBoundingClientRect()
          return { name: one.textContent, size: Math.min(width, height) }
        })
        .filter(({ size }) => size < 44),
    )
  expect(small).toEqual([])
  const tab = await page.getByRole('tab').first().boundingBox()
  expect((tab?.y ?? 0) + (tab?.height ?? 0)).toBe(PHONE.height - 34)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  const link = await page.getByRole('link', { name: 'Privacy' }).boundingBox()
  expect((link?.y ?? 0) + (link?.height ?? 0)).toBeLessThan(tab?.y ?? 0)
})

test('a change of what the store shows has a mark until the store is opened', async () => {
  const { page, fieldOf, showStore, showStory } = await openStore()
  const changed = page.getByRole('tab', { name: 'In the store (changed)' })
  await fieldOf('string-list')
    .getByRole('button', { name: /^Remove/ })
    .first()
    .click()
  expect(await changed.count()).toBe(0)
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^Remove/ })
    .first()
    .click()
  await changed.waitFor()
  await showStore()
  expect(await changed.count()).toBe(0)
  await showStory()
  expect(await changed.count()).toBe(0)
})

describe('where the store opens', () => {
  test('at the part of the modal that is open, and then where it was', async () => {
    const { page, showStore, showStory, partOf } = await openStore({
      width: 1280,
      height: 900,
    })
    await showStore()
    const top = async () => (await partOf('centra-bundles').boundingBox())?.y
    const { y = 0, height = 0 } =
      (await partOf('centra-bundles').boundingBox()) ?? {}
    expect(y).toBeGreaterThanOrEqual(48)
    expect(y + height).toBeLessThanOrEqual(900)
    // The title of the page is still whole.
    const title = await page.getByRole('heading', { level: 1 }).boundingBox()
    expect(title?.y).toBeGreaterThanOrEqual(0)

    await page.evaluate(() => scrollTo(0, 200))
    const before = await top()
    await showStory()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await showStore()
    expect(await top()).toBe(before)
  })

  test('at the part that changed', async () => {
    const { fieldOf, showStore, partOf } = await openStore(PHONE)
    await fieldOf('centra-picker')
      .getByRole('button', { name: /^Remove/ })
      .first()
      .click()
    await showStore()
    const { y = 0, height = 0 } =
      (await partOf('centra-picker').boundingBox()) ?? {}
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y + height).toBeLessThanOrEqual(844 - 52)
  })
})

test('a change in the open modal is shown in the store, which scrolls only as much as it needs', async () => {
  const { page, showStore, edit, partOf } = await openStore()
  await showStore()
  const modal = await edit('centra-picker')
  const scroll = () => page.evaluate(() => scrollY)
  const middle = await partOf('centra-picker').evaluate((one) => {
    one.scrollIntoView({ block: 'center', behavior: 'instant' })
    return scrollY
  })
  const remove = modal.getByRole('button', { name: /^Remove / }).first()
  await remove.click()
  await page.waitForTimeout(300)
  expect(await scroll()).toBe(middle)

  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await remove.click()
  const top = async () => (await partOf('centra-picker').boundingBox())?.y
  await expect.poll(top).toBeGreaterThanOrEqual(48)
})

test.each(SIZES)(
  'the line of the open part is under the tabs, $name',
  async ({ size }) => {
    const { page, partOf, edit, showStore } = await openStore({
      ...size,
      reducedMotion: 'reduce',
    })
    await showStore()
    await edit('centra-picker')
    await showStore()
    const part = partOf('centra-picker')
    await part.getByRole('heading').waitFor()
    const clip = await page.locator('.sides').boundingBox()
    if (!clip) throw new Error('No tabs')
    // The part goes behind the tabs, at the top or at the bottom.
    await part.evaluate(
      (one, middle) => {
        const { top, bottom } = one.getBoundingClientRect()
        scrollBy({
          top: (middle < innerHeight / 2 ? top : bottom) - middle,
          behavior: 'instant',
        })
      },
      clip.y + clip.height / 2,
    )
    // Their colour takes a moment to change.
    const seen = () => page.screenshot({ clip, animations: 'disabled' })
    const withLine = await seen()
    await part.evaluate((one) => one.removeAttribute('data-open'))
    expect(withLine.equals(await seen())).toBe(true)
  },
)

describe('the button of a part', () => {
  const PARTS = ['centra-hotspots', 'centra-picker', 'centra-bundles']

  test.each(PARTS)(
    'opens the modal of %s, and gets the focus back when it closes',
    async (id) => {
      const { page, showStore, edit, editOf, modalOf, openModal, focused } =
        await openStore()
      await showStore()
      const closings = [
        () => modalOf(id).getByRole('button', { name: 'Done' }).click(),
        () => page.keyboard.press('Escape'),
      ]
      for (const close of closings) {
        await edit(id)
        await expect.poll(focused).toBe(`${id}, modal`)
        const part = page.locator(`#part-${id}`)
        expect(await part.getAttribute('data-open')).not.toBeNull()
        await close()
        await expect.poll(openModal).toBe('')
        const isFocused = () =>
          editOf(id).evaluate((one) => one === document.activeElement)
        await expect.poll(isFocused).toBe(true)
        await page
          .getByText('Press the name of a plugin in the store to open it here.')
          .waitFor()
      }
    },
  )

  test.each(PARTS)(
    'on a phone, opens the modal of %s with its part over it',
    async (id) => {
      const { page, showStore, edit, editOf, partOf, focused, openModal } =
        await openStore(PHONE)
      await showStore()
      await edit(id)
      await expect.poll(focused).toBe(`${id}, modal`)
      const modal = page.locator(`iframe[title="${id}, modal"]`)
      const top = async () => (await partOf(id).boundingBox())?.y ?? -1
      await expect.poll(top).toBeGreaterThanOrEqual(-1)
      await expect.poll(top).toBeLessThan((await modal.boundingBox())?.y ?? 0)
      await page.keyboard.press('Escape')
      await expect.poll(openModal).toBe('')
      const isFocused = () =>
        editOf(id).evaluate((one) => one === document.activeElement)
      await expect.poll(isFocused).toBe(true)
    },
  )
})

test('Escape in the products of a point closes them, and leaves the modal open', async () => {
  const { page, showStore, openModal, partOf } = await openStore()
  await showStore()
  const look = partOf('centra-hotspots')
  await look.getByRole('button', { name: /^1: / }).click()
  const products = look.getByRole('list')
  await products.waitFor()
  await page.keyboard.press('Escape')
  await expect.poll(() => products.count()).toBe(0)
  expect(await openModal()).toBe('centra-bundles')
  await page.keyboard.press('Escape')
  await expect.poll(openModal).toBe('')
})

describe.each([
  COMPUTER,
  { ...COMPUTER, width: 1041 },
  PHONE,
  { ...PHONE, width: 320 },
])('at $width px', (size) => {
  test('the store has its shape before it arrives, and nothing moves then', async () => {
    let arrive = () => {}
    const waiting = new Promise<void>((resolve) => {
      arrive = resolve
    })
    const { page, showStore } = await openStore({
      ...size,
      prepare: (page) =>
        page.route(SCRIPT, async (route) => {
          await waiting
          await route.continue()
        }),
    })
    await showStore()
    await page.getByText('The store is loading.').waitFor()
    const places = () =>
      page
        .locator(
          '.part, .part .over, .part .picture, .look img, .look-image, .choice, .part li',
        )
        .evaluateAll((all) =>
          all
            // The products of a point are there too, and closed.
            .filter((one) => one.checkVisibility())
            .map((one) => {
              const { x, y, width, height } = one.getBoundingClientRect()
              return [x, y, width, height].map(Math.round).join(' ')
            }),
        )
    const before = await places()
    expect(before.length).toBeGreaterThan(30)
    arrive()
    await page.getByRole('button', { name: 'Edit centra-picker' }).waitFor()
    expect(await places()).toEqual(before)
  })

  test('the page has no sideways scroll, also with the longest names', async () => {
    const { page, showStore, fieldOf, modalOf } = await openStore(size)
    const width = () =>
      page.evaluate(() => document.documentElement.scrollWidth)
    expect(await width()).toBe(size.width)
    if (size.width > 1040) {
      const picker = fieldOf('centra-picker').getByRole('button')
      await picker.first().click()
      const modal = modalOf('centra-picker')
      await modal.getByRole('searchbox').fill('Hand-knotted')
      await modal
        .getByRole('checkbox', { name: /^Hand-knotted/ })
        .first()
        .click()
    }
    await showStore()
    await page
      .getByRole('combobox', { name: 'Bundle in the store' })
      .selectOption({ label: LONGEST })
    await page.getByRole('heading', { name: LONGEST }).waitFor()
    expect(await width()).toBe(size.width)
  })
})

const LONGEST =
  'Everything you need for a first apartment: table, chairs and a lamp that go together'

describe.each(SIZES)('$name', ({ size }) => {
  test('a store that doesn’t load says so, and the plugins work', async () => {
    const { page, showStore, showStory, fieldOf, openModal } = await openStore({
      ...size,
      prepare: (page) => page.route(SCRIPT, (route) => route.abort()),
    })
    await showStore()
    await page.getByRole('alert').getByText(PROBLEM).waitFor()
    await showStory()
    await fieldOf('centra-hotspots')
      .getByRole('button', { name: 'Edit look' })
      .click()
    await expect.poll(openModal).toBe('centra-hotspots')
  })
})
