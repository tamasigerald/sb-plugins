import type { Locator } from 'playwright'
import { expect, test } from 'vitest'
import { openStore } from './open-store.ts'
import { openTasks } from './open-tasks.ts'

const boxOf = async (one: Locator) => {
  const box = await one.boundingBox()
  if (!box) throw new Error('It has no box')
  const { x, y, width, height } = box
  return { left: x, top: y, right: x + width, bottom: y + height, width }
}

const END =
  'An editor did all of it alone. In your space, the story keeps it and your store reads it.'

test.each([
  { width: 1280, height: 800, column: 446, beyond: 0 },
  { width: 1440, height: 900, column: 446, beyond: 0 },
  { width: 1700, height: 900, column: 552, beyond: 0 },
  { width: 1920, height: 1080, column: 640, beyond: 66 },
  { width: 2560, height: 1440, column: 640, beyond: 386 },
])(
  'at $width px the card is as wide as the modal, and the store is next to them',
  async ({ column, beyond, ...size }) => {
    const { page, card } = await openTasks(size)
    const modal = await boxOf(page.locator('.modal[data-open]'))
    const tasks = await boxOf(card)
    const store = await boxOf(page.locator('.store'))
    // The border of the modal is outside its column.
    expect(modal.width - tasks.width).toBeLessThanOrEqual(2)
    expect(Math.abs(modal.right - tasks.right)).toBeLessThanOrEqual(1)
    expect(store.width).toBe(column)
    expect(store.right).toBe(size.width - beyond)
    expect(store.left - tasks.right).toBe(24)
    const made = await boxOf(page.getByText('© 2026'))
    expect(made.left).toBe(tasks.left)
  },
)

test.each([
  { width: 1041, height: 800 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
])(
  'at $width × $height the title and the modal stay where they are in the three tasks',
  async (size) => {
    const { page, press, order, pick, place, says } = await openTasks(size)
    // After a smooth scroll of the store.
    const places = async () => {
      await page.waitForTimeout(700)
      const title = await boxOf(page.getByRole('heading', { level: 1 }))
      const modal = await boxOf(page.locator('.modal[data-open]'))
      return [title.top, modal.top].map(Math.round)
    }
    await press('Try it')
    const start = await places()
    expect(start[0]).toBeGreaterThan(0)
    await order('1')
    expect(await places()).toEqual(start)
    await press('Next')
    expect(await places()).toEqual(start)
    await pick()
    await says('Shoppers can buy every favourite. None of them is sold out.')
    expect(await places()).toEqual(start)
    await press('Next')
    await place()
    expect(await places()).toEqual(start)
  },
)

test.each([
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
])(
  'on a tablet of $width × $height the whole image of the look is seen over the sheet and at the end',
  async (size) => {
    const opened = await openTasks({ ...size, hasTouch: true, isMobile: true })
    const { page, card, press, order, pick, place, says, slid } = opened
    const image = page.locator('.store .look img')
    await press('Try it')
    await order('1')
    await press('Next')
    await pick()
    await press('Next')
    await slid()
    const sheet = await boxOf(page.locator('.sheet'))
    await expect
      .poll(async () => (await boxOf(image)).bottom)
      .toBeLessThanOrEqual(sheet.top)
    expect((await boxOf(image)).top).toBeGreaterThanOrEqual(0)
    await place()
    await press('Finish')
    await says(END)
    const chair = page.locator('.store .look').getByRole('button').last()
    await expect
      .poll(async () => (await boxOf(chair)).top)
      .toBeGreaterThanOrEqual(0)
    await expect
      .poll(async () => (await boxOf(chair)).bottom)
      .toBeLessThan((await boxOf(card)).top)
  },
)

test('while the tabs slide in a wide window, each one is cut to the column', async () => {
  const { page } = await openStore({
    width: 2560,
    height: 1440,
    isAsOpened: true,
  })
  await page.getByRole('tab', { name: 'In the story' }).click()
  const cut = await page.evaluate(async () => {
    await Object(document).activeViewTransition.ready
    return ['group', 'old', 'new'].map(
      (one) =>
        getComputedStyle(
          document.documentElement,
          `::view-transition-${one}(root)`,
        ).clipPath,
    )
  })
  // 640 px of the column, and 386 px at its right.
  expect(cut).toEqual(Array(3).fill('inset(0px 386px 0px calc(100% - 1026px))'))
})
