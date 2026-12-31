import type { Page } from 'playwright'
import { describe, expect, test } from 'vitest'
import { COMPUTER, PHONE } from './open-store.ts'
import { openTasks } from './open-tasks.ts'

const PLUGINS = ['centra-bundles', 'centra-picker', 'centra-hotspots']

const openCard = async (options = {}) => {
  const opened = await openTasks(options)
  const { page, card, press, order, pick, place } = opened
  const next = (name: string) => card.getByRole('button', { name }).waitFor()
  return {
    ...opened,
    close: card.getByRole('button', { name: 'Close the tasks' }),
    /** The card is over the window, and not in its place. */
    isOver: () =>
      page
        .locator('.tasks')
        .evaluate((one) => getComputedStyle(one).position === 'fixed'),
    order: async () => {
      await press('Try it')
      await order('1')
      await next('Next')
    },
    toEnd: async () => {
      await press('Next')
      await pick()
      await next('Next')
      await press('Next')
      await place()
      await next('Finish')
      await press('Finish')
      await card.getByText('An editor did all of it alone.').waitFor()
    },
  }
}

/** From the line of the steps. */
const dragDown = async (page: Page, y: number, wait = 200, steps = 6) => {
  await page.waitForFunction(
    () => !document.querySelector('.tasks')?.getAnimations().length,
  )
  const box = await page.locator('.tasks .top').boundingBox()
  const start = (box?.y ?? 0) + 40
  await page.mouse.move(195, start)
  await page.mouse.down()
  await page.mouse.move(195, start + y, { steps })
  await page.waitForTimeout(wait)
  await page.mouse.up()
}

const focusOf = (page: Page) =>
  page.evaluate(() => {
    const one = document.activeElement
    return one?.checkVisibility({ visibilityProperty: true })
      ? one.textContent?.trim()
      : 'unseen'
  })

describe('on a phone', () => {
  test('"×" gives the whole window to the store, which keeps the change', async () => {
    const opened = await openCard(PHONE)
    const { page, card, close, isOver, order, variants, showStory } = opened
    expect(await close.isVisible()).toBe(false)
    await order()
    const before = await variants()
    await close.click()
    await expect.poll(isOver).toBe(false)
    expect(await card.isVisible()).toBe(false)
    expect(await variants()).toEqual(before)
    expect(await focusOf(page)).toMatch(/^In the store/)
    expect(await page.locator('[data-mark]').count()).toBe(0)
    await showStory()
    // In its place, with the next one that is left.
    await card.getByText('Shoppers can’t buy the lamp.').waitFor()
    await card.getByRole('button', { name: /^1\s*Order\s*, done/ }).waitFor()
    expect(await isOver()).toBe(false)
    expect(await close.isVisible()).toBe(false)
  })

  test('it doesn’t come back when a change finishes a task', async () => {
    const opened = await openCard(PHONE)
    const { page, card, close, isOver, edit, modalOf, press } = opened
    await opened.order()
    await close.click()
    await expect.poll(isOver).toBe(false)
    const picker = await edit('centra-picker')
    await picker.getByRole('button', { name: /show the selection/ }).click()
    await opened.lamp.click()
    await picker.getByRole('button', { name: /All products/ }).click()
    await opened.breakfast.click()
    // Longer than the card takes to come when it isn't closed.
    await page.waitForTimeout(1000)
    expect(await opened.openModal()).toBe('centra-picker')
    await modalOf('centra-picker').getByRole('button', { name: 'Done' }).click()
    await expect.poll(opened.openModal).toBe('')
    expect(await isOver()).toBe(false)
    await opened.showStory()
    await press('Try it')
    await opened.openModal()
    await opened.place()
    await card.getByRole('button', { name: 'Finish' }).waitFor()
    expect(await isOver()).toBe(true)
  })

  test('Escape closes the editor first, and then the card', async () => {
    const { page, isOver, press, openModal, clay } = await openCard(PHONE)
    await press('Try it')
    await clay.waitFor()
    await page.keyboard.press('Escape')
    await expect.poll(openModal).toBe('')
    expect(await isOver()).toBe(true)
    await page.keyboard.press('Escape')
    await expect.poll(isOver).toBe(false)
  })

  test('at the end it follows the finger, and goes back or away', async () => {
    const opened = await openCard(PHONE)
    const { page, card, isOver, order, toEnd, showStory, press } = opened
    await order()
    await toEnd()
    const step = await card.getByRole('button', { name: /Order/ }).boundingBox()
    expect(step?.width).toBeGreaterThan(80)
    const top = async () => (await card.boundingBox())?.y ?? 0
    const start = await top()
    await dragDown(page, 60)
    await expect.poll(top).toBe(start)
    // The finger was on a step, and that wasn't a press.
    await card.getByText('An editor did all of it alone.').waitFor()
    await dragDown(page, 90, 0, 2)
    await expect.poll(isOver).toBe(false)
    // Without the card, the page ends at its footer.
    const end = await page.locator('.end').boundingBox()
    expect(Math.round((end?.y ?? 0) + (end?.height ?? 0))).toBe(PHONE.height)

    await showStory()
    for (const id of PLUGINS) {
      await card.getByRole('link', { name: `Install ${id}` }).waitFor()
    }
    const links = page.getByRole('link', { name: 'Install from GitHub' })
    expect(await links.count()).toBe(1)
    await press(/^1\s*Order\s*, done/)
    await card.getByText('Shoppers now see Clay first.').waitFor()
    expect(await isOver()).toBe(true)
  })

  test('a slow drag of a part of its height is enough, and a press on a step still works', async () => {
    const { page, card, isOver, order, toEnd } = await openCard(PHONE)
    await order()
    await toEnd()
    await card.getByRole('button', { name: /^2\s*Pick\s*, done/ }).click()
    await card.getByText('Shoppers can buy every favourite.').first().waitFor()
    await card.getByRole('button', { name: 'Finish' }).click()
    await dragDown(page, 220)
    await expect.poll(isOver).toBe(false)
  })

  test('with reduced motion it goes away at once', async () => {
    const opened = await openCard({ ...PHONE, reducedMotion: 'reduce' })
    await opened.order()
    await opened.close.click()
    expect(await opened.isOver()).toBe(false)
  })
})

describe('on a computer', () => {
  test('"×" leaves the line of the steps, and its room to the modal', async () => {
    const opened = await openCard(COMPUTER)
    const { page, card, close, order, edit, press, pick } = opened
    expect(await close.isVisible()).toBe(false)
    await order()
    const modal = page.locator('.modal[data-open]')
    const before = (await modal.boundingBox())?.height ?? 0
    await close.click()
    await expect
      .poll(async () => (await modal.boundingBox())?.height)
      .toBeGreaterThan(before + 80)
    expect((await card.boundingBox())?.height).toBeLessThan(50)
    expect(await focusOf(page)).toMatch(/Pick/)
    // A change without the card doesn't bring it back.
    await edit('centra-picker')
    await pick()
    await card.getByRole('button', { name: /^2\s*Pick\s*, done/ }).waitFor()
    expect((await card.boundingBox())?.height).toBeLessThan(50)
    // A step does.
    await press(/^1\s*Order\s*, done/)
    await card.getByText('Shoppers now see Clay first.').waitFor()
  })

  test('the end leaves room for a modal, and Escape closes it', async () => {
    const opened = await openCard(COMPUTER)
    const { page, card, order, toEnd, edit, openModal } = opened
    await order()
    await toEnd()
    const modal = await (async () => {
      await edit('centra-picker')
      return page.locator('.modal[data-open]').boundingBox()
    })()
    expect(modal?.height).toBeGreaterThan(350)
    await page.keyboard.press('Escape')
    await expect.poll(openModal).toBe('')
    expect((await card.boundingBox())?.height).toBeGreaterThan(50)
    await page.keyboard.press('Escape')
    await expect
      .poll(async () => (await card.boundingBox())?.height)
      .toBeLessThan(50)
  })
})

test('on a computer each step is over its plugin, and in line with "×"', async () => {
  const { page, close, order, toEnd } = await openCard(COMPUTER)
  await order()
  await toEnd()
  const boxes = (selector: string) =>
    page.locator(selector).evaluateAll((all) =>
      all.map((one) => {
        const { left, top, height } = one.getBoundingClientRect()
        return { left: Math.round(left), middle: Math.round(top + height / 2) }
      }),
    )
  const lefts = (await boxes('.steps .number')).map(({ left }) => left)
  const names = (await boxes('.result-name')).map(({ left }) => left)
  expect(names).toEqual(lefts)
  const data = (await boxes('.results summary')).map(({ middle }) => middle)
  expect(new Set(data).size).toBe(1)
  const [step] = await boxes('.steps .number')
  const cross = await close.boundingBox()
  const middle = (cross?.y ?? 0) + (cross?.height ?? 0) / 2
  expect(Math.abs(middle - (step?.middle ?? 0))).toBeLessThanOrEqual(1)
})

test('closed, it keeps its place when the columns change', async () => {
  const { page, card, close, order, showStory } = await openCard(COMPUTER)
  await order()
  await close.click()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await showStory()
  await card.getByRole('button', { name: 'Try it' }).waitFor()
  await page.setViewportSize(COMPUTER)
  await expect
    .poll(async () => (await card.boundingBox())?.height)
    .toBeLessThan(50)
})
