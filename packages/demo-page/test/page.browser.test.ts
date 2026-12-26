import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, inject, test } from 'vitest'
import { PLUGINS } from '../src/plugins.ts'
import { openPage } from './open-page.ts'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

const PHONE = { hasTouch: true, isMobile: true, height: 844 }

test('when the page opens, it doesn’t scroll and no plugin has the focus', async () => {
  const { page, settled } = await openPage()
  await settled()
  const state = await page.evaluate(() => ({
    scroll: window.scrollY,
    focus: document.activeElement?.tagName,
  }))
  expect(state).toEqual({ scroll: 0, focus: 'BODY' })
})

test.each([
  { width: 1280 },
  { width: 1041 },
  { width: 390, ...PHONE },
  { width: 320, ...PHONE },
])('nothing moves when the plugins arrive, at $width px', async (options) => {
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve
  })
  const { page, settled } = await openPage({
    ...options,
    prepare: (page) =>
      page.route('**/plugin.html*', async (route) => {
        await waiting
        await route.continue()
      }),
  })
  const places = () =>
    page.locator('main :is(h1, h2, p, a, .place):visible').evaluateAll((all) =>
      all.map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect()
        return [one.className, x, y, width, height].join(' ')
      }),
    )
  await page.evaluate(() => document.fonts.ready)
  const before = await places()
  arrive()
  await settled()
  expect(await places()).toEqual(before)
})

describe('a plugin that doesn’t load', () => {
  const PROBLEM = 'This plugin didn’t load. Reload the page to try again.'

  test.each(['**/plugins/centra-picker.js', '**/plugin.html*centra-picker*'])(
    'says so in its place, and the others work: %s',
    async (address) => {
      const { page, fieldOf, openModal } = await openPage({
        prepare: (page) => page.route(address, (route) => route.abort()),
      })
      const section = page.getByRole('region', { name: 'centra-picker' })
      await section.getByText(PROBLEM).waitFor()
      const place = await section.locator('.field').boundingBox()
      expect(place?.height).toBe(363)
      expect(
        await section.getByRole('link', { name: /README/ }).isVisible(),
      ).toBe(true)

      expect(await page.getByText(PROBLEM).count()).toBe(1)
      await fieldOf('centra-hotspots')
        .getByRole('button', { name: 'Edit look' })
        .click()
      await expect.poll(openModal).toBe('centra-hotspots')
    },
  )

  test('also when its modal was open', async () => {
    const { page } = await openPage({
      prepare: (page) =>
        page.route('**/plugins/centra-bundles.js', (route) => route.abort()),
    })
    await expect.poll(() => page.getByText(PROBLEM).count()).toBe(2)
    await expect.poll(() => page.getByRole('alert').count()).toBe(1)
  })
})

test('every plugin has its compiled file at the path that the page asks for', async () => {
  const asked: string[] = []
  const { settled } = await openPage({
    prepare: async (page) => {
      page.on('response', (response) => {
        const { pathname } = new URL(response.url())
        if (pathname.startsWith('/plugins/') && response.ok())
          asked.push(pathname)
      })
    },
  })
  await settled()
  for (const { id } of PLUGINS) {
    const path = `/plugins/${id}.js`
    expect(asked).toContain(path)
    const built = readFileSync(
      new URL(`../../../plugins/${id}/dist/index.js`, import.meta.url),
      'utf8',
    )
    const served = await fetch(new URL(path, inject('url')))
    expect((await served.text()) === built, id).toBe(true)
  }
})

test('the page asks no other site for anything, and keeps nothing', async () => {
  const others: string[] = []
  const { page, fieldOf, modalOf, settled } = await openPage({
    prepare: async (page) => {
      page.on('request', (request) => {
        const url = new URL(request.url())
        const isOwn = url.origin === new URL(inject('url')).origin
        if (!isOwn && !['data:', 'blob:'].includes(url.protocol))
          others.push(request.url())
      })
    },
  })
  await settled()
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^4 products/ })
    .click()
  await modalOf('centra-picker').getByRole('tab', { name: 'Brands' }).click()
  await fieldOf('centra-hotspots')
    .getByRole('button', { name: 'Change image' })
    .click()
  await fieldOf('centra-hotspots')
    .getByRole('button', { name: 'Keep points' })
    .click()

  expect(others).toEqual([])
  const kept = await page.evaluate(async () => [
    localStorage.length,
    sessionStorage.length,
    document.cookie,
    (await indexedDB.databases()).length,
    (await caches.keys()).length,
  ])
  expect(kept).toEqual([0, 0, '', 0, 0])
})

test.each(['light', 'dark'] as const)(
  'the page passes axe, in %s',
  async (colorScheme) => {
    for (const size of [{ width: 1280 }, { width: 390, ...PHONE }]) {
      const { page, settled } = await openPage({ ...size, colorScheme })
      await settled()
      await page.addScriptTag({ path: AXE })
      const violations = await page.evaluate(async () => {
        // Each plugin has its own test. Its page answers to nobody but the SDK.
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
  },
)

test.each([320, 390, 1041, 1280])(
  'the title and the text are seen whole, at %i px',
  async (width) => {
    const { page, settled } = await openPage({ width })
    await settled()
    const texts = [
      'Try these Storyblok field plugins',
      'These are the plugins themselves, with invented products. You need no account, and nothing is saved. Press a field to open it.',
      'Code and installation on GitHub',
      'Editors choose the order of the products inside a Centra bundle.',
      'Editors pick products, categories, brands or collections from Centra, and put them in order.',
      'Editors link an image to the products that appear in it, as a list or as points on the image.',
      'Editors write a list of short texts, such as the selling points of a product, and put it in order.',
    ]
    for (const text of texts) {
      const one = page.getByText(text, { exact: true }).last()
      await one.scrollIntoViewIfNeeded()
      const isWhole = await one.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect()
        const at = document.elementFromPoint(left + 4, (top + bottom) / 2)
        return (
          left >= 0 &&
          right <= innerWidth &&
          (at === element || !!at?.contains(element))
        )
      })
      expect(isWhole, text).toBe(true)
    }
    const { scrollWidth, clientWidth } = await page.evaluate(
      () => document.documentElement,
    )
    expect(scrollWidth).toBe(clientWidth)
  },
)

test('each link is high enough for a finger', async () => {
  const { page } = await openPage({ width: 390, ...PHONE })
  const heights = await page
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => link.getBoundingClientRect().height),
    )
  expect(heights).toHaveLength(1 + PLUGINS.length)
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
})
