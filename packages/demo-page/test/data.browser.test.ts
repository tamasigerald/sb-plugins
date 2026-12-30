import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Page } from 'playwright'
import { describe, expect, inject, test } from 'vitest'
import { PLUGINS, REPOSITORY } from '../src/plugins.ts'
import { openPage } from './open-page.ts'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const IDS = PLUGINS.map(({ id }) => id)
const PHONE = { hasTouch: true, isMobile: true, height: 844 }

const lineOf = (page: Page, id: string) =>
  page
    .locator('summary', { hasText: 'Data in the story' })
    .and(page.locator(`section[aria-labelledby="${id}"] summary`))
const boxOf = (page: Page, id: string) =>
  page.getByRole('group', { name: `Data of ${id} in the story`, exact: true })
const copyOf = (page: Page, id: string) =>
  page.getByRole('button', { name: `Copy the data of ${id}`, exact: true })
/** What a screen reader is told, which is seen only when it is a problem. */
const saidOf = (page: Page, id: string) =>
  page.locator(`section[aria-labelledby="${id}"] [role="status"]`)
/** Also while its line is closed. */
const textOf = (page: Page, id: string) =>
  page.locator(`section[aria-labelledby="${id}"] pre`).textContent()
const dataOf = async (page: Page, id: string) =>
  JSON.parse((await textOf(page, id)) ?? '')

/** Each plugin keeps the value that the page gave it after the last change. */
const keepGiven = (page: Page) =>
  page.addInitScript(() => {
    addEventListener('message', ({ origin, data }) => {
      if (origin === location.origin && data.action === 'state-changed') {
        Object(window).given = data.model
      }
    })
  })
const givenTo = (page: Page, id: string) =>
  page
    .frame({ url: new RegExp(`plugin=${id}&place=field`) })
    ?.evaluate(() => Object(window).given)
/** The whole JSON, and not only the part that a test changed. */
const expectSameValue = async (page: Page, id: string) =>
  expect.poll(() => givenTo(page, id)).toStrictEqual(await dataOf(page, id))

const scrollsSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )

test('each plugin starts with its line closed, in the HTML of the page', async () => {
  const { page } = await openPage({
    prepare: (page) => page.route('**/assets/*.js', (route) => route.abort()),
  })
  for (const { id, start } of PLUGINS) {
    expect(await lineOf(page, id).isVisible()).toBe(true)
    expect(await boxOf(page, id).isVisible()).toBe(false)
    expect(await dataOf(page, id)).toEqual(start)
  }
})

test('the data at the start is what the plugins show', async () => {
  const { page, fieldOf, settled } = await openPage()
  await settled()
  await fieldOf('centra-bundles').getByText('4 custom orders').waitFor()
  expect((await dataOf(page, 'centra-bundles')).bundles).toHaveLength(4)
  await fieldOf('centra-picker').getByText('4 products').waitFor()
  expect((await dataOf(page, 'centra-picker')).items).toHaveLength(4)
  await fieldOf('centra-hotspots').getByText('4 products, 1 unplaced').waitFor()
  const look = await dataOf(page, 'centra-hotspots')
  expect(look.products).toHaveLength(4)
  expect(look.points).toHaveLength(2)
  const texts = await fieldOf('string-list')
    .getByRole('textbox')
    .evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value))
  expect((await dataOf(page, 'string-list')).texts).toEqual(texts)
})

test('what a visitor selects before the plugins arrive stays selected', async () => {
  const { page, settled } = await openPage({
    prepare: (page) =>
      page.addInitScript(() => {
        // The HTML is there, and the script of the page hasn't run yet.
        document.addEventListener(
          'readystatechange',
          () => {
            const box = document.querySelector('[data-of="centra-picker"]')
            box?.closest('details')?.setAttribute('open', '')
            if (box) getSelection()?.selectAllChildren(box)
          },
          { once: true },
        )
      }),
  })
  await settled()
  const selected = await page.evaluate(() => getSelection()?.toString())
  expect(selected).toBe(await textOf(page, 'centra-picker'))
})

test('the address of the first image is of the page that is open', async () => {
  const { page, fieldOf, settled } = await openPage()
  await settled()
  const { filename } = (await dataOf(page, 'centra-hotspots')).image
  expect(filename).toBe(`${inject('url')}looks/day.svg`)
  const shown = fieldOf('centra-hotspots').locator('img')
  await expect.poll(() => shown.getAttribute('src')).toBe(filename)
  await expect
    .poll(() => shown.evaluate((one) => (one as HTMLImageElement).naturalWidth))
    .toBe(1200)
})

test('the data has an indent of 2 spaces, and each list of IDs in one line', async () => {
  const { page, settled } = await openPage()
  await settled()
  expect(await textOf(page, 'centra-hotspots')).toBe(`{
  "format": 1,
  "view": "points",
  "image": {
    "id": 3,
    "filename": "${inject('url')}looks/day.svg"
  },
  "products": [{ "id": 4301 }, { "id": 4200 }, { "id": 5002 }, { "id": 4107 }],
  "points": [
    {
      "x": 57,
      "y": 43,
      "products": [4301]
    },
    {
      "x": 79,
      "y": 62,
      "products": [4200, 5002]
    }
  ]
}`)
  expect(await textOf(page, 'centra-bundles')).toContain(
    '"products": [4203, 4201, 4200, 4202, 4204]\n',
  )
})

describe('the data follows its plugin', () => {
  test('when a product is moved in the modal of centra-bundles', async () => {
    const { page, modalOf, settled } = await openPage({ prepare: keepGiven })
    await settled()
    const position = modalOf('centra-bundles')
      .getByRole('textbox', { name: /^Position/ })
      .first()
    await position.fill('3')
    await position.press('Enter')
    const first = async () =>
      (await dataOf(page, 'centra-bundles')).bundles[0].sections[0].products
    await expect.poll(first).toEqual([4201, 4200, 4203, 4202, 4204])
    await expectSameValue(page, 'centra-bundles')
  })

  test('when one is picked in the modal of centra-picker', async () => {
    const { page, fieldOf, modalOf, settled } = await openPage({
      prepare: keepGiven,
    })
    await settled()
    await fieldOf('centra-picker')
      .getByRole('button', { name: /^4 products/ })
      .click()
    await modalOf('centra-picker')
      .getByRole('checkbox', { name: /^Dining room for six/ })
      .click()
    const items = async () => (await dataOf(page, 'centra-picker')).items
    await expect.poll(items).toHaveLength(5)
    expect((await items()).slice(0, 4)).toEqual([
      { id: 4408 },
      { id: 4318 },
      { id: 4601 },
      { id: 4100 },
    ])
    await expectSameValue(page, 'centra-picker')
  })

  test('when one is placed in the modal of centra-hotspots', async () => {
    const { page, fieldOf, modalOf, settled } = await openPage({
      prepare: keepGiven,
    })
    await settled()
    await fieldOf('centra-hotspots')
      .getByRole('button', { name: 'Edit look' })
      .click()
    const modal = modalOf('centra-hotspots')
    await modal.getByRole('application').click({
      position: { x: 20, y: 20 },
    })
    await modal.getByRole('checkbox', { name: /Alder dining chair/ }).click()
    const points = async () => (await dataOf(page, 'centra-hotspots')).points
    await expect.poll(points).toHaveLength(3)
    expect((await points())[2].products).toEqual([4107])
    await expectSameValue(page, 'centra-hotspots')
  })

  test('when a text is written in string-list, and shows it as it was written', async () => {
    const { page, fieldOf, settled } = await openPage({ prepare: keepGiven })
    await settled()
    await lineOf(page, 'string-list').click()
    const text =
      '</pre><script>document.title = "x"</script><img src=x onerror="document.title = 1">'
    const title = await page.title()
    await fieldOf('string-list').getByRole('textbox').first().fill(text)
    const first = async () => (await dataOf(page, 'string-list')).texts[0]
    await expect.poll(first).toBe(text)
    await expectSameValue(page, 'string-list')
    const box = boxOf(page, 'string-list')
    expect(await box.textContent()).toContain(JSON.stringify(text))
    // The colours are elements of the page, and nothing in the text is one.
    expect(await box.locator(':not(span)').count()).toBe(0)
    expect(await page.title()).toBe(title)
  })

  test('a text that looks like a list of IDs stays as it was written', async () => {
    const { page, fieldOf, settled } = await openPage()
    await settled()
    const text = '[ 1,  2 ] { "id": 1  }'
    await fieldOf('string-list').getByRole('textbox').first().fill(text)
    const first = async () => (await dataOf(page, 'string-list')).texts[0]
    await expect.poll(first).toBe(text)
  })

  test('when everything is removed', async () => {
    const { page, fieldOf, settled } = await openPage()
    await settled()
    const remove = fieldOf('centra-picker').getByRole('button', {
      name: /^Remove/,
    })
    for (let left = 4; left > 0; left -= 1) {
      await expect.poll(() => remove.count()).toBe(left)
      await remove.first().click()
    }
    const items = async () => (await dataOf(page, 'centra-picker')).items
    await expect.poll(items).toEqual([])
    expect(await textOf(page, 'centra-picker')).toContain('"items": []')
  })
})

test('a plugin that doesn’t load keeps its line, with the data of the start', async () => {
  const { page } = await openPage({
    prepare: (page) =>
      page.route('**/plugins/centra-picker.js', (route) => route.abort()),
  })
  await page.getByText('This plugin didn’t load.').waitFor()
  await lineOf(page, 'centra-picker').click()
  expect(await boxOf(page, 'centra-picker').isVisible()).toBe(true)
  const { start } = PLUGINS.find(({ id }) => id === 'centra-picker') ?? {}
  expect(await dataOf(page, 'centra-picker')).toEqual(start)
})

test('what is open stays open in another theme and in one column, and each one opens on its own', async () => {
  const { page, settled } = await openPage()
  await settled()
  await lineOf(page, 'centra-picker').click()
  const open = async () => {
    const all = await Promise.all(IDS.map((id) => boxOf(page, id).isVisible()))
    return IDS.filter((_, index) => all[index])
  }
  expect(await open()).toEqual(['centra-picker'])
  await lineOf(page, 'string-list').click()
  const both = ['centra-picker', 'string-list']
  expect(await open()).toEqual(both)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await settled()
  expect(await open()).toEqual(both)
  await page.setViewportSize({ width: 390, height: 844 })
  await page
    .locator('section iframe[title="centra-bundles, modal"]')
    .waitFor({ state: 'attached' })
  expect(await open()).toEqual(both)
})

test('in one column, the line is after the open modal', async () => {
  const { page, fieldOf, openModal, settled } = await openPage({
    width: 390,
    height: 844,
  })
  await settled()
  await fieldOf('centra-bundles').getByRole('button').click()
  await expect.poll(openModal).toBe('centra-bundles')
  const modal = await page
    .locator('.modal[data-plugin="centra-bundles"]')
    .boundingBox()
  const line = await lineOf(page, 'centra-bundles').boundingBox()
  expect(line?.y).toBeGreaterThanOrEqual((modal?.y ?? 0) + (modal?.height ?? 0))
})

describe.each([
  { width: 320, ...PHONE },
  { width: 375, ...PHONE },
  { width: 1280 },
])('at $width px', (size) => {
  test('the box keeps its height and its scroll when the data changes, and nothing scrolls sideways', async () => {
    const { page, fieldOf, settled } = await openPage(size)
    await settled()
    for (const id of IDS) await lineOf(page, id).click()
    expect(await scrollsSideways(page)).toBe(false)

    const box = boxOf(page, 'centra-picker')
    const field = page.locator('.field[data-plugin="centra-picker"]')
    const [before, wide] = [await box.boundingBox(), await field.boundingBox()]
    expect(before?.height).toBe(240)
    const outside = await page.locator('.code', { has: box }).boundingBox()
    expect(outside?.width).toBe(wide?.width)

    const list = boxOf(page, 'string-list')
    const text = 'long'.repeat(100)
    await fieldOf('string-list').getByRole('textbox').first().fill(text)
    const first = async () => (await dataOf(page, 'string-list')).texts[0]
    await expect.poll(first).toBe(text)
    const sizes = await list.evaluate((one) => {
      one.scrollTop = 60
      const { scrollWidth, clientWidth, offsetHeight } = one as HTMLElement
      return { isWide: scrollWidth > clientWidth, offsetHeight }
    })
    expect(sizes).toEqual({ isWide: false, offsetHeight: 240 })
    // A word that is longer than the box starts next to its indent.
    const space = await list.evaluate((box) => {
      const word = [...box.querySelectorAll('span')].find(({ textContent }) =>
        textContent?.startsWith('"long'),
      )
      const line = word?.parentElement?.getBoundingClientRect().top ?? 0
      return (word?.getBoundingClientRect().top ?? 99) - line
    })
    expect(space).toBeLessThan(10)
    await fieldOf('string-list').getByRole('textbox').nth(1).fill(text)
    const second = async () => (await dataOf(page, 'string-list')).texts[1]
    await expect.poll(second).toBe(text)
    expect(await list.evaluate((one) => one.scrollTop)).toBe(60)
    // Also when what changes is above what is seen.
    await list.evaluate((one) => {
      one.scrollTop = 120
    })
    await fieldOf('string-list').getByRole('textbox').first().fill('short')
    await expect.poll(first).toBe('short')
    expect(await list.evaluate((one) => one.scrollTop)).toBe(120)
    expect((await list.boundingBox())?.height).toBe(240)
    expect(await scrollsSideways(page)).toBe(false)
  })
})

test.each([320, 375, 1280])(
  'at %i px, a line that wraps keeps its indent',
  async (width) => {
    const { page, settled } = await openPage({ width })
    await settled()
    await lineOf(page, 'centra-bundles').click()
    const wrapped = await boxOf(page, 'centra-bundles').evaluate((box) => {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      /** Where each row of each line of the JSON starts. */
      const lines: Map<number, number>[] = [new Map()]
      while (walker.nextNode()) {
        const text = walker.currentNode as Text
        for (const [at, letter] of [...text.data].entries()) {
          if (letter === '\n') lines.push(new Map())
          if (!letter.trim()) continue
          const range = document.createRange()
          range.setStart(text, at)
          range.setEnd(text, at + 1)
          const { top, left } = range.getBoundingClientRect()
          const rows = lines.at(-1)
          if (!rows?.has(top)) rows?.set(top, left)
        }
      }
      return lines
        .map((rows) => [...rows.values()])
        .filter(({ length }) => length > 1)
    })
    expect(wrapped.length).toBeGreaterThan(0)
    for (const [first = 0, ...others] of wrapped) {
      for (const left of others) expect(left).toBeCloseTo(first, 0)
    }
  },
)

test('each kind of value has its colour, also after a change', async () => {
  const { page, fieldOf, settled } = await openPage()
  await settled()
  const colours = (id: string, texts: string[]) =>
    boxOf(page, id).evaluate(
      (box, texts) =>
        texts.map((text) => {
          const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
          while (walker.nextNode()) {
            const { textContent, parentElement } = walker.currentNode
            // The whole text: the port in the address of the image may have 5002.
            if (parentElement && textContent?.trim() === text) {
              return getComputedStyle(parentElement).color
            }
          }
          return 'not there'
        }),
      texts,
    )
  await lineOf(page, 'centra-hotspots').click()
  const kinds = await colours('centra-hotspots', [
    '"view"',
    '"points"',
    '5002',
    '{',
  ])
  expect(new Set(kinds).size).toBe(4)
  expect(kinds).not.toContain('not there')

  await lineOf(page, 'string-list').click()
  // Text that looks like the rest of the JSON is still text.
  const text = 'a \\ "key": 12, [true]'
  await fieldOf('string-list').getByRole('textbox').first().fill(text)
  const first = async () => (await dataOf(page, 'string-list')).texts[0]
  await expect.poll(first).toBe(text)
  expect(
    await colours('string-list', ['"texts"', JSON.stringify(text), '1']),
  ).toEqual([kinds[0], kinds[1], kinds[2]])
})

test('with the keyboard, the line opens and closes, and the box scrolls', async () => {
  const { page, settled } = await openPage()
  await settled()
  const line = lineOf(page, 'centra-bundles')
  const box = boxOf(page, 'centra-bundles')
  await line.focus()
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key)
    await box.waitFor()
    await page.keyboard.press(key)
    await box.waitFor({ state: 'hidden' })
  }
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  const copy = copyOf(page, 'centra-bundles')
  expect(await copy.evaluate((one) => one === document.activeElement)).toBe(
    true,
  )
  await page.keyboard.press('Tab')
  expect(await box.evaluate((one) => one === document.activeElement)).toBe(true)
  await page.keyboard.press('ArrowDown')
  await expect
    .poll(() => box.evaluate((one) => one.scrollTop))
    .toBeGreaterThan(0)
})

describe('"Copy"', () => {
  /** Where everything of an open line is. */
  const placesOf = (page: Page, id: string) =>
    page
      .locator(`section[aria-labelledby="${id}"] details`)
      .locator('summary, .code, .bar, button, button svg, pre, a')
      .evaluateAll((all) =>
        all.map((one) => {
          const { x, y, width, height } = one.getBoundingClientRect()
          return [x, y, width, height]
        }),
      )

  test('copies the JSON as it is now, says so, and moves nothing', async () => {
    const { page, fieldOf, settled } = await openPage({
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    await settled()
    await fieldOf('string-list').getByRole('textbox').first().fill('<b>new')
    const first = async () => (await dataOf(page, 'string-list')).texts[0]
    await expect.poll(first).toBe('<b>new')
    await lineOf(page, 'string-list').click()
    const copy = copyOf(page, 'string-list')
    const said = saidOf(page, 'string-list')
    expect(await said.textContent()).toBe('')
    // A press on what is out of view scrolls to it first.
    await copy.scrollIntoViewIfNeeded()
    const before = await placesOf(page, 'string-list')
    await copy.click()
    await expect.poll(() => said.textContent()).toBe('Copied')
    const copied = copy.getByText('Copied')
    const opacity = () =>
      copied.evaluate((one) => getComputedStyle(one).opacity)
    expect(await opacity()).toBe('1')
    expect(await placesOf(page, 'string-list')).toEqual(before)
    const text = await page.evaluate(() => navigator.clipboard.readText())
    expect(text).toBe(await textOf(page, 'string-list'))
    await expect.poll(opacity).toBe('0')
    expect(await said.textContent()).toBe('')
  })

  test.each([320, 1280])(
    'says that it couldn’t, at %i px, until it can',
    async (width) => {
      const { page, settled } = await openPage({
        width,
        permissions: ['clipboard-read', 'clipboard-write'],
        prepare: (page) =>
          page.addInitScript(() => {
            const write = navigator.clipboard.writeText
            navigator.clipboard.writeText = (text) => {
              navigator.clipboard.writeText = write
              return Promise.reject(new Error(`not ${text.length}`))
            }
          }),
      })
      await settled()
      await lineOf(page, 'centra-picker').click()
      await copyOf(page, 'centra-picker').scrollIntoViewIfNeeded()
      const before = await placesOf(page, 'centra-picker')
      await copyOf(page, 'centra-picker').click()
      const problem = page.getByText('Couldn’t copy')
      await problem.waitFor()
      const { width: wide = 0 } = (await problem.boundingBox()) ?? {}
      expect(wide).toBeGreaterThan(50)
      expect(await placesOf(page, 'centra-picker')).toEqual(before)
      await copyOf(page, 'centra-picker').click()
      const said = saidOf(page, 'centra-picker')
      await expect.poll(() => said.textContent()).toBe('Copied')
      expect((await said.boundingBox())?.width).toBe(1)
    },
  )
})

test('a finger has 44 px for each line, each button and each link', async () => {
  const { page, settled } = await openPage({ width: 320, ...PHONE })
  await settled()
  for (const id of IDS) {
    const line = lineOf(page, id)
    await line.tap()
    const link = page.getByRole('link', { name: `How a store reads it, ${id}` })
    for (const one of [line, copyOf(page, id), link]) {
      const { width = 0, height = 0 } = (await one.boundingBox()) ?? {}
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    }
  }
})

test.each(['light', 'dark'] as const)(
  'what is open passes axe, in %s',
  async (colorScheme) => {
    const { page, settled } = await openPage({ colorScheme, permissions: [] })
    await settled()
    for (const id of IDS) await lineOf(page, id).click()
    // Without the permission, so that its problem is there too.
    await copyOf(page, 'centra-picker').click()
    await page.getByText('Couldn’t copy').waitFor()
    await page.addScriptTag({ path: AXE })
    const violations = await page.evaluate(async () => {
      const { violations } = await Object(window).axe.run('details', {
        iframes: false,
      })
      return violations.map(({ id }: { id: string }) => id)
    })
    expect(violations).toEqual([])
  },
)

test('a screen reader hears which plugin each line is of, and no change', async () => {
  const { page, fieldOf, settled } = await openPage()
  await settled()
  for (const id of IDS) {
    await lineOf(page, id).click()
    const tree = await page
      .locator(`section[aria-labelledby="${id}"] details`)
      .ariaSnapshot()
    expect(tree).toContain(`Data in the story of ${id}`)
    expect(tree).toContain(`Copy the data of ${id}`)
    expect(tree).toContain(`Data of ${id} in the story`)
    expect(tree).toContain(`How a store reads it, ${id}`)
  }
  // Only "Copy" says something.
  const live = page.locator(
    'details :is([aria-live], [role="status"], [role="alert"], [role="log"])',
  )
  expect(await live.count()).toBe(IDS.length)
  await fieldOf('string-list').getByRole('textbox').first().fill('new')
  const first = async () => (await dataOf(page, 'string-list')).texts[0]
  await expect.poll(first).toBe('new')
  expect(await live.allTextContents()).toEqual(IDS.map(() => ''))
})

test.each(IDS)(
  'the link of $0 opens how a store reads its data',
  async (id) => {
    const { page } = await openPage()
    await lineOf(page, id).click()
    const link = page.getByRole('link', { name: `How a store reads it, ${id}` })
    expect(await link.innerText()).toBe('How a store reads it')
    const path = `plugins/${id}/README.md`
    expect(await link.getAttribute('href')).toBe(
      `${REPOSITORY}/blob/main/${path}#read-it-in-a-store`,
    )
    const readme = readFileSync(
      new URL(`../../../${path}`, import.meta.url),
      'utf8',
    )
    expect(readme).toMatch(/^## Read it in a store$/m)
  },
)
