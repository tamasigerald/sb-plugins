import type { Page } from 'playwright'
import { describe, expect, test } from 'vitest'
import { COMPUTER, PHONE } from './open-store.ts'
import { openTasks } from './open-tasks.ts'

const HIGH = 0.08
const USUAL = 0.42

/** Where the top of the sheet is, as a part of the window. */
const topOf = (page: Page) => () =>
  page
    .locator('.sheet')
    .evaluate((one) =>
      Number((one.getBoundingClientRect().top / innerHeight).toFixed(2)),
    )

const openSheet = async (options = {}) => {
  const opened = await openTasks({ ...PHONE, ...options })
  const { page, press } = opened
  await press('Try it')
  await expect.poll(topOf(page)).toBe(USUAL)
  const grip = page.getByRole('button', { name: /^Make the editor/ })
  const dragBy = async (y: number, wait = 200, steps = 6) => {
    await page.waitForFunction(
      () => !document.querySelector('.sheet')?.getAnimations().length,
    )
    const box = await grip.boundingBox()
    const start = (box?.y ?? 0) + 14
    await page.mouse.move(195, start)
    await page.mouse.down()
    await page.mouse.move(195, start + y, { steps })
    // A finger that stops before it leaves has no speed.
    await page.waitForTimeout(wait)
    return start
  }
  return { ...opened, grip, dragBy, top: topOf(page) }
}

describe('the sheet', () => {
  test('follows the finger, and stops at the nearest height', async () => {
    const { page, dragBy, top } = await openSheet()
    await dragBy(-100)
    expect(await top()).toBeCloseTo(USUAL - 100 / 844, 1)
    await page.mouse.up()
    await expect.poll(top).toBe(USUAL)
    await dragBy(-250)
    await page.mouse.up()
    await expect.poll(top).toBe(HIGH)
    // Over its end it gives less than the finger asks for.
    await dragBy(-60)
    expect(await top()).toBeLessThan(HIGH)
    expect(await top()).toBeGreaterThan(HIGH - 40 / 844)
    await page.mouse.up()
    await expect.poll(top).toBe(HIGH)
  })

  test('goes away with a drag down, and the card has what comes next', async () => {
    const { page, dragBy, openModal, card } = await openSheet()
    await dragBy(300)
    await page.mouse.up()
    await expect.poll(openModal).toBe('')
    await card.getByRole('button', { name: 'Open the editor' }).waitFor()
  })

  test('goes on in the direction of a quick finger', async () => {
    // In two steps, so that a busy computer doesn't make the finger slow.
    const { page, dragBy, openModal, top } = await openSheet()
    await dragBy(-120, 0, 2)
    await page.mouse.up()
    await expect.poll(top).toBe(HIGH)
    await dragBy(120, 0, 2)
    await page.mouse.up()
    await expect.poll(top).toBe(USUAL)
    await dragBy(120, 0, 2)
    await page.mouse.up()
    await expect.poll(openModal).toBe('')
  })

  test('can be caught while it moves', async () => {
    const { page, grip, top } = await openSheet()
    // Slow, so that it is still under the pointer after its place is read.
    await page.addStyleTag({ content: '.sheet { transition-duration: 9s }' })
    await grip.click()
    await page.waitForTimeout(200)
    const box = await grip.boundingBox()
    const y = (box?.y ?? 0) + 14
    await page.mouse.move(195, y)
    await page.mouse.down()
    const caught = await top()
    await page.waitForTimeout(300)
    expect(await top()).toBe(caught)
    await page.mouse.up()
  })

  test('has a handle for a press and for the keyboard, and Escape closes it', async () => {
    const { page, grip, openModal, top } = await openSheet()
    await grip.click()
    await expect.poll(top).toBe(HIGH)
    expect(await grip.getAttribute('aria-label')).toBe('Make the editor lower')
    await grip.press('Enter')
    await expect.poll(top).toBe(USUAL)
    await grip.press('Space')
    await expect.poll(top).toBe(HIGH)
    await page.keyboard.press('Escape')
    await expect.poll(openModal).toBe('')
  })

  test('keeps its part of the window when the window changes', async () => {
    const { page, top } = await openSheet()
    await page.setViewportSize({ width: 390, height: 720 })
    await expect.poll(top).toBe(USUAL)
    const bottom = () =>
      page
        .locator('.sheet')
        .evaluate((one) => Math.round(one.getBoundingClientRect().bottom))
    await expect.poll(bottom).toBe(720)
  })
})

test.each([
  { width: 320, height: 568 },
  { width: 375, height: 812 },
])('Clay can be dragged to first place at $width × $height', async (size) => {
  const { page, modalOf, press, says } = await openTasks({
    ...PHONE,
    ...size,
  })
  await press('Try it')
  const handle = modalOf('centra-bundles').getByRole('button', {
    name: /^Move Alder extendable table, Clay/,
  })
  await expect
    .poll(() => handle.evaluate((one) => one === document.activeElement))
    .toBe(true)
  await page.waitForTimeout(500)
  const isScrolled = await handle.evaluate((one) => {
    let up = one.parentElement
    while (up && up.scrollTop === 0) up = up.parentElement
    return !!up
  })
  expect(isScrolled).toBe(true)
  const { x = 0, y = 0 } = (await handle.boundingBox()) ?? {}
  await page.mouse.move(x + 20, y + 20)
  await page.mouse.down()
  await page.mouse.move(x + 20, y, { steps: 5 })
  await page.mouse.move(x + 20, y - 45, { steps: 10 })
  await page.waitForTimeout(200)
  await page.mouse.up()
  await says('Shoppers now see Clay first. Nothing changed in Centra.')
})

describe('from one tab to the other', () => {
  const open = async (options = {}) => {
    const opened = await openTasks({
      ...COMPUTER,
      ...options,
      prepare: (page) =>
        page.addInitScript(() => {
          const start = document.startViewTransition?.bind(document)
          Object.assign(window, { slides: 0 })
          document.startViewTransition = (change) => {
            Object(window).slides += 1
            return start(change)
          }
        }),
    })
    const slides = () => opened.page.evaluate(() => Object(window).slides)
    const shown = () =>
      opened.page.getByRole('tab', { selected: true }).innerText()
    return { ...opened, slides, shown }
  }

  test('the column slides for a press, and not for the keyboard', async () => {
    const { page, slides, shown, showStory } = await open()
    await showStory()
    await expect.poll(shown).toBe('In the story')
    expect(await slides()).toBe(1)
    await page.keyboard.press('ArrowRight')
    expect(await shown()).toBe('In the store')
    expect(await slides()).toBe(1)
  })

  test('two quick presses end at the last one', async () => {
    const { page, shown } = await open()
    await page.evaluate(() => {
      for (const id of ['tab-story', 'tab-store', 'tab-story']) {
        document
          .getElementById(id)
          ?.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
      }
    })
    await expect.poll(shown).toBe('In the story')
    await page.waitForTimeout(500)
    expect(await shown()).toBe('In the story')
  })

  test('with reduced motion nothing slides, and the tasks work', async () => {
    for (const size of [COMPUTER, PHONE]) {
      const { page, slides, press, order, says } = await open({
        ...size,
        reducedMotion: 'reduce',
      })
      await press('Try it')
      if (size === PHONE) expect(await topOf(page)()).toBe(USUAL)
      await order('1')
      await says('Shoppers now see Clay first. Nothing changed in Centra.')
      expect(await slides()).toBe(0)
    }
  })
})
