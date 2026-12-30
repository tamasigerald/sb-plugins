import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Page } from 'playwright'
import { describe, expect, inject, test } from 'vitest'
import { PLUGINS, REPOSITORY, SITE } from '../src/plugins.ts'
import { openPage, VISITS } from './open-page.ts'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

/** What nobody sees is waited for too. */
const ATTACHED = { state: 'attached' } as const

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
  { width: 375, ...PHONE },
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
    page
      .locator('main :is(h1, h2, p, a, .place, summary):visible')
      .evaluateAll((all) =>
        all.map((one) => {
          const { x, y, width, height } = one.getBoundingClientRect()
          return [one.className, x, y, width, height].join(' ')
        }),
      )
  await page.evaluate(() => document.fonts.ready)
  const before = await places()
  // Each height that a field has on the way, also for one frame.
  await page.evaluate(() => {
    const sizes = new ResizeObserver((all) => {
      for (const { target, contentRect } of all) {
        const { dataset } = target as HTMLElement
        dataset.heights = `${dataset.heights ?? ''} ${contentRect.height}`
      }
    })
    for (const one of document.querySelectorAll('.field')) sizes.observe(one)
  })
  arrive()
  await settled()
  expect(await places()).toEqual(before)
  const heights = await page
    .locator('.field')
    .evaluateAll((all) =>
      all.map((one) => (one as HTMLElement).dataset.heights?.trim()),
    )
  expect(heights).toHaveLength(PLUGINS.length)
  for (const one of heights) expect(one).toMatch(/^[\d.]+$/)
})

test('a field that is lower than its box gets its own height, until another frame takes its place', async () => {
  const LOW = `
    const uid = new URLSearchParams(location.search).get('uid')
    const say = (more) => parent.postMessage({ action: 'plugin-changed', uid, ...more }, '*')
    say({ event: 'loaded' })
    say({ event: 'heightChange', height: 20 })`
  const open = () =>
    openPage({
      prepare: (page) =>
        page.route('**/plugins/string-list.js', (route) =>
          route.fulfill({ contentType: 'text/javascript', body: LOW }),
        ),
    })
  const heightIn = (page: Page) => () =>
    page
      .locator('.field[data-plugin="string-list"]')
      .evaluate((one) => one.clientHeight)

  const { page } = await open()
  await expect.poll(heightIn(page)).toBe(20)

  const { page: other, fieldOf } = await open()
  await fieldOf('string-list')
    .locator('script[src^="/plugins/"]')
    .waitFor(ATTACHED)
  await other.unroute('**/plugins/string-list.js')
  await other.emulateMedia({ colorScheme: 'dark' })
  await fieldOf('string-list').getByRole('textbox').first().waitFor()
  await other.waitForTimeout(1500)
  expect(await heightIn(other)()).toBe(335)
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
        await section.getByRole('link', { name: /^Install/ }).isVisible(),
      ).toBe(true)

      expect(await page.getByText(PROBLEM).count()).toBe(1)
      await fieldOf('centra-hotspots')
        .getByRole('button', { name: 'Edit look' })
        .click()
      await expect.poll(openModal).toBe('centra-hotspots')
    },
  )

  test('stops saying so when it arrives late', async () => {
    const { page, fieldOf } = await openPage({
      prepare: (page) =>
        page.route('**/plugins/string-list.js', (route) =>
          route.fulfill({
            contentType: 'text/javascript',
            body: `setTimeout(() => import('/plugins/string-list.js?late'), 3500)`,
          }),
        ),
    })
    await page.getByText(PROBLEM).waitFor()
    await fieldOf('string-list').getByRole('textbox').first().waitFor()
    await expect.poll(() => page.getByText(PROBLEM).count()).toBe(0)
  })

  test('says so once when the theme changes before it was said', async () => {
    const { page } = await openPage({
      prepare: (page) =>
        page.route('**/plugins/string-list.js', (route) => route.abort()),
    })
    // The page writes its problem 2 seconds after this.
    await page
      .frameLocator('iframe[title="string-list, field"]')
      .locator('script[src="/plugins/string-list.js"]')
      .waitFor({ state: 'attached' })
    await page.waitForTimeout(700)
    expect(await page.getByText(PROBLEM).count()).toBe(0)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.getByText(PROBLEM).first().waitFor()
    await page.waitForTimeout(2500)
    expect(await page.getByText(PROBLEM).count()).toBe(1)
  })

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

test.each(PLUGINS)('$id doesn’t look for new versions', ({ options }) => {
  expect(options).toContainEqual({ name: 'updates', value: 'off' })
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

test.each([390, 1280])(
  'the page ends with its copyright and what happens with the data of its visits, at %i px',
  async (width) => {
    const { page, settled } = await openPage({ width })
    await settled()
    const footer = page.getByRole('contentinfo')
    expect(await footer.innerText()).toMatch(/^© 2026 Gerald Tamasi\s+Privacy$/)
    expect(await footer.getByRole('link').getAttribute('href')).toBe(
      'https://tamasigerald.com/privacy',
    )
    const below = await footer.evaluate(
      (one) =>
        document.documentElement.scrollHeight -
        (one.getBoundingClientRect().bottom + scrollY),
    )
    expect(below).toBeCloseTo(0, 0)
  },
)

test('a visit is counted once, by the page and not by its plugins', async () => {
  const askedBy: string[] = []
  const { settled } = await openPage({
    prepare: (page) =>
      page.route(VISITS, (route) => {
        askedBy.push(new URL(route.request().frame().url()).pathname)
        return route.fallback()
      }),
  })
  await settled()
  expect(askedBy).toEqual(['/'])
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
      'Storyblok field plugins for Centra stores',
      'Order bundles, pick products and place them on an image, without leaving the story. These are the plugins themselves, with invented products. You need no account, and nothing is saved.',
      'Install from GitHub',
      'Made by Gerald Tamasi. An independent project, not affiliated with or endorsed by Storyblok or Centra.',
      'Editors choose the order of the products inside a Centra bundle.',
      'Editors pick products, categories, brands or collections from Centra, and put them in order.',
      'Editors link an image to the products that appear in it, as a list or as points on the image.',
      'Editors write a list of short texts, such as the selling points of a product, and put it in order.',
      '© 2026 Gerald Tamasi',
      'Privacy',
    ]
    for (const text of texts) {
      const one = page
        .getByText(text, { exact: true })
        .filter({ visible: true })
        .last()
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

test('the main action opens the installation on GitHub', async () => {
  const { page } = await openPage()
  const link = page.getByRole('link', { name: 'Install from GitHub' })
  expect(await link.getAttribute('href')).toBe(`${REPOSITORY}#install`)
  const readme = readFileSync(
    new URL('../../../README.md', import.meta.url),
    'utf8',
  )
  expect(readme).toMatch(/^## Install$/m)
})

test.each(PLUGINS)(
  'the link of $id opens its own installation',
  async ({ id }) => {
    const { page } = await openPage()
    const link = page
      .getByRole('region', { name: id, exact: true })
      .getByRole('link', { name: `Install ${id}` })
    expect(await link.innerText()).toBe('Install')
    const path = `plugins/${id}/README.md`
    expect(await link.getAttribute('href')).toBe(
      `${REPOSITORY}/blob/main/${path}#install-it`,
    )
    const readme = readFileSync(
      new URL(`../../../${path}`, import.meta.url),
      'utf8',
    )
    expect(readme).toMatch(/^## Install it$/m)
  },
)

test('a phone has an icon for its home screen', async () => {
  const { page } = await openPage()
  const icon = page.locator('link[rel="apple-touch-icon"]')
  const path = (await icon.getAttribute('href')) ?? ''
  const served = await fetch(new URL(path, inject('url')))
  expect(served.headers.get('content-type')).toBe('image/png')
  // A PNG has its width and its height at these places.
  const bytes = new DataView(await served.arrayBuffer())
  expect([bytes.getUint32(16), bytes.getUint32(20)]).toEqual([180, 180])
})

test('a shared link has the address, the text and the picture of the page', async () => {
  const { page } = await openPage()
  const contentOf = (name: string) =>
    page
      .locator(`meta[property="${name}"], meta[name="${name}"]`)
      .getAttribute('content')
  const canonical = page.locator('link[rel="canonical"]')
  expect(await canonical.getAttribute('href')).toBe(`${SITE}/`)
  expect(await contentOf('og:url')).toBe(`${SITE}/`)
  expect(await contentOf('og:title')).toBe(await page.title())
  expect(await contentOf('og:description')).toBe(await contentOf('description'))
  expect(await contentOf('description')).toMatch(/^Order bundles/)
  expect(await contentOf('twitter:card')).toBe('summary_large_image')

  const picture = (await contentOf('og:image')) ?? ''
  expect(picture.startsWith(`${SITE}/`)).toBe(true)
  const served = await fetch(new URL(new URL(picture).pathname, inject('url')))
  expect(served.headers.get('content-type')).toBe('image/png')
  // A PNG has its width and its height at these places.
  const bytes = new DataView(await served.arrayBuffer())
  expect([bytes.getUint32(16), bytes.getUint32(20)]).toEqual([1200, 630])
  expect([
    await contentOf('og:image:width'),
    await contentOf('og:image:height'),
  ]).toEqual(['1200', '630'])
})

test.each(['light', 'dark'] as const)(
  'the main action has a border of 3:1, in %s',
  async (colorScheme) => {
    const { page } = await openPage({ colorScheme })
    const [border = 0, behind = 0] = await page
      .getByRole('link', { name: 'Install from GitHub' })
      .evaluate((link) => {
        const { borderTopColor, backgroundColor } = getComputedStyle(link)
        // WCAG's relative luminance.
        return [borderTopColor, backgroundColor].map((colour) => {
          const [r = 0, g = 0, b = 0] = (colour.match(/[\d.]+/g) ?? [])
            .map((one) => Number(one) / 255)
            .map((one) =>
              one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4,
            )
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        })
      })
    const contrast =
      (Math.max(border, behind) + 0.05) / (Math.min(border, behind) + 0.05)
    expect(contrast).toBeGreaterThanOrEqual(3)
  },
)

test('who made the page takes one line at 1280 px, so the modal keeps its height', async () => {
  const { page, settled } = await openPage()
  await settled()
  const heights = await page
    .locator('.by, .beside .modal[data-open]')
    .evaluateAll((all) => all.map((one) => one.clientHeight))
  expect(heights).toEqual([21, 392])
})

test('on a phone, the link in who made the page doesn’t move its lines apart', async () => {
  const { page } = await openPage({ width: 390, ...PHONE })
  const height = await page.locator('.by').evaluate((one) => one.clientHeight)
  expect(height).toBe(2 * 21)
})

test.each([{ width: 320, ...PHONE }, { width: 1000 }, { width: 1280 }])(
  'the installation of a plugin is on the line of its name, at $width px',
  async (size) => {
    const { page } = await openPage(size)
    for (const { id } of PLUGINS) {
      const places = await page
        .locator('section', { has: page.getByRole('heading', { name: id }) })
        .evaluate((section) =>
          ['h2', 'a', '.field'].map((selector) => {
            const { top, bottom, right } =
              section.querySelector(selector)?.getBoundingClientRect() ??
              new DOMRect()
            return { middle: (top + bottom) / 2, right }
          }),
        )
      const [name, link, field] = places
      // They share a baseline, and the name is larger.
      const apart = Math.abs((link?.middle ?? 0) - (name?.middle ?? 0))
      expect(apart).toBeLessThanOrEqual(1)
      expect(link?.right).toBeCloseTo(field?.right ?? 0, 0)
    }
  },
)

test('each link has room for a finger', async () => {
  const { page } = await openPage({ width: 390, ...PHONE })
  const sizes = await page.getByRole('link').evaluateAll((links) =>
    links.map((link) => {
      link.scrollIntoView({ block: 'center' })
      const { left, right, top, bottom } = link.getBoundingClientRect()
      const isPressed = (y: number) =>
        document.elementFromPoint((left + right) / 2, y) === link
      // What is over a part of the link would get the press.
      const isWhole = isPressed(top + 1) && isPressed(bottom - 1)
      return isWhole ? Math.min(bottom - top, right - left) : 0
    }),
  )
  expect(sizes).toHaveLength(4 + PLUGINS.length)
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)
})
