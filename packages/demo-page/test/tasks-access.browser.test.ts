import { createRequire } from 'node:module'
import type { Page } from 'playwright'
import { describe, expect, test } from 'vitest'
import { COMPUTER, PHONE, SIZES } from './open-store.ts'
import { openTasks } from './open-tasks.ts'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

const violationsIn = (page: Page) =>
  page.evaluate(async () => {
    // Each plugin has its own test.
    const { violations } = await Object(window).axe.run(document, {
      iframes: false,
    })
    return violations.map((one: { id: string; nodes: object[] }) => ({
      id: one.id,
      nodes: one.nodes.map((node) => Object(node).html),
    }))
  })

/** What can be pressed in the page, and has less than 44 px for it. */
const smallIn = (page: Page) =>
  page
    .locator('.tasks :is(button, a, summary):visible, .grip:visible')
    .evaluateAll((all) =>
      all
        .map((one) => {
          const box = one.getBoundingClientRect()
          const over = getComputedStyle(one, '::before')
          const px = (value: string) => Number.parseFloat(value) || 0
          const extra =
            over.position === 'absolute' ? -px(over.top) - px(over.bottom) : 0
          return {
            name: one.textContent?.trim() || one.ariaLabel,
            size: Math.round(Math.min(box.width, box.height + extra)),
          }
        })
        .filter(({ size }) => size < 44),
    )

const finishAll = async ({
  press,
  order,
  pick,
  place,
  says,
}: Awaited<ReturnType<typeof openTasks>>) => {
  await press('Try it')
  await order('1')
  await press('Next')
  await pick()
  await press('Next')
  await place()
  await press('Finish')
  await says(
    'An editor did all of it alone. In your space, the story keeps it and your store reads it.',
  )
}

describe.each(SIZES)('$name', ({ size }) => {
  test.each(['light', 'dark'] as const)(
    'the card, the editor and the end pass axe, in %s',
    async (colorScheme) => {
      const opened = await openTasks({ ...size, colorScheme })
      const { page, press, order, marked, card, clay } = opened
      await page.addScriptTag({ path: AXE })
      expect(await violationsIn(page)).toEqual([])
      await press('Try it')
      await marked('centra-bundles').toHaveLength(1)
      await clay.waitFor()
      await page.waitForTimeout(500)
      expect(await violationsIn(page)).toEqual([])
      await order('1')
      await card.getByRole('button', { name: 'Before' }).waitFor()
      await page.waitForTimeout(400)
      expect(await violationsIn(page)).toEqual([])
      await press('Next')
      await opened.pick()
      await press('Next')
      await opened.place()
      await press('Finish')
      await card.getByText('Data in the story').first().click()
      await page.waitForTimeout(300)
      expect(await violationsIn(page)).toEqual([])
    },
  )
})

test('a finger has 44 px in the card, the sheet and the end', async () => {
  const opened = await openTasks({ ...PHONE, width: 320, height: 640 })
  const { page, press, order, card, pick, place } = opened
  expect(await smallIn(page)).toEqual([])
  await press('Try it')
  await opened.clay.waitFor()
  await expect.poll(() => smallIn(page)).toEqual([])
  await order('1')
  await card.getByRole('button', { name: 'Before' }).waitFor()
  expect(await smallIn(page)).toEqual([])
  await press('Next')
  await pick()
  await press('Next')
  await place()
  await press('Finish')
  await card.getByText('Data in the story').first().waitFor()
  expect(await smallIn(page)).toEqual([])
})

describe('the focus', () => {
  test('is at what to press, and at the card when the sheet goes away', async () => {
    const { page, clay, press, order, focused, modalOf } =
      await openTasks(PHONE)
    await press('Try it')
    await expect.poll(focused).toBe('centra-bundles, modal')
    const inside = () =>
      modalOf('centra-bundles')
        .locator(':focus')
        .evaluate((one) => one.ariaLabel)
    await expect.poll(inside).toMatch(/^Move Alder extendable table, Clay/)
    await clay.waitFor()
    await order('1')
    const isAtCard = () =>
      page.evaluate(() => document.activeElement?.className)
    await expect.poll(isAtCard).toBe('task')
    // Then a Tab goes to what the card has.
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.ariaLabel)).toBe(
      'Install centra-bundles',
    )
  })

  test('never goes to what isn’t seen', async () => {
    for (const { size } of SIZES) {
      const { page, press, clay } = await openTasks(size)
      const unseen = () =>
        page.evaluate(() => {
          const one = document.activeElement
          return one &&
            one !== document.body &&
            !one.checkVisibility({
              visibilityProperty: true,
            })
            ? one.outerHTML.slice(0, 80)
            : ''
        })
      const walk = async () => {
        for (let steps = 0; steps < 14; steps++) {
          await page.keyboard.press('Shift+Tab')
          expect(await unseen()).toBe('')
        }
      }
      await walk()
      await press('Try it')
      await clay.waitFor()
      await walk()
    }
  })

  test('the tasks can be done with the keyboard alone', async () => {
    const { page, card, says, focused, modalOf } = await openTasks(COMPUTER)
    await card.getByRole('button', { name: 'Try it' }).focus()
    await page.keyboard.press('Enter')
    await expect.poll(focused).toBe('centra-bundles, modal')
    await expect
      .poll(() =>
        modalOf('centra-bundles')
          .locator(':focus')
          .evaluate((one) => one.ariaLabel),
      )
      .toMatch(/^Move Alder extendable table, Clay/)
    await page.keyboard.press('Space')
    await page.waitForTimeout(200)
    await page.keyboard.press('ArrowUp')
    await page.waitForTimeout(300)
    await page.keyboard.press('Space')
    await says('Shoppers now see Clay first. Nothing changed in Centra.')
  })
})

test('a screen reader hears the problem, what to do and the result, once each', async () => {
  const opened = await openTasks({
    prepare: (page) =>
      page.addInitScript(() => {
        const said: string[] = []
        Object.assign(window, { said })
        addEventListener('DOMContentLoaded', () => {
          const box = document.querySelector('.heard')
          if (!box) return
          new MutationObserver(() => said.push(box.textContent ?? '')).observe(
            box,
            { childList: true, characterData: true, subtree: true },
          )
        })
      }),
  })
  await finishAll(opened)
  expect(await opened.page.evaluate(() => Object(window).said)).toEqual([
    'Shoppers see the Ink table first. Drag Clay to first place.',
    'Shoppers now see Clay first. Nothing changed in Centra.',
    'Shoppers can’t buy the lamp. It is sold out. Take it out.',
    'The favourites are one short. Now tick “Breakfast for two”.',
    'Shoppers can buy every favourite. None of them is sold out.',
    'The photo doesn’t sell the chair. Press the chair, and choose it.',
    expect.stringMatching(/^The photo now sells the chair\./),
    expect.stringMatching(/^An editor did all of it alone\./),
  ])
})

test.each([
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1041, height: 700 },
  { width: 1280, height: 620 },
  { width: 1440, height: 900 },
])('nothing moves while the page loads, at $width × $height', async (size) => {
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve
  })
  const { page, settled } = await openTasks({
    ...size,
    isWhole: false,
    prepare: (page) =>
      page.route(/start-.*\.js|plugin\.html/, async (route) => {
        await waiting
        await route.continue()
      }),
  })
  await page.evaluate(() => document.fonts.ready)
  const places = () =>
    page
      .locator(
        '.about, .about > *, .task > *, .tasks button, .beside, .sides, .part, .field',
      )
      .evaluateAll((all) =>
        all
          .filter((one) => one.checkVisibility())
          .map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect()
            return [one.className, x, y, width, height].join(' ')
          }),
      )
  const before = await places()
  arrive()
  await settled()
  if (size.width > 1040) {
    await page.getByRole('button', { name: 'Edit centra-picker' }).waitFor()
  }
  expect(await places()).toEqual(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    size.width,
  )
})

test.each([
  { ...PHONE, width: 320, height: 568 },
  { ...PHONE, width: 667, height: 375 },
  { width: 1280, height: 620 },
])(
  'in a low window of $width × $height the tasks can be done, and the card is whole',
  async (size) => {
    const opened = await openTasks(size)
    const { page, card, press, order, pick, place, says } = opened
    const isWhole = async () => {
      const { y = -1, height = 0 } = (await card.boundingBox()) ?? {}
      return y >= 0 && y + height <= size.height
    }
    await press('Try it')
    await order('1')
    await card.getByRole('button', { name: 'Next' }).waitFor()
    await expect.poll(isWhole).toBe(true)
    await press('Next')
    await pick()
    await press('Next')
    await place()
    await press('Finish')
    await says(
      'An editor did all of it alone. In your space, the story keeps it and your store reads it.',
    )
    await expect.poll(isWhole).toBe(true)
    // The last line of the end can be reached.
    const last = card.getByText('Data in the story').last()
    await last.scrollIntoViewIfNeeded()
    const box = await last.boundingBox()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(size.height)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(size.width)
  },
)
