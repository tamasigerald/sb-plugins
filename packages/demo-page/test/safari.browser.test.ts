import type { Locator } from 'playwright'
import { expect, test } from 'vitest'
import { openTasks } from './open-tasks.ts'

// Safari also scrolls the page around a frame when something in the frame is
// brought into view. Chrome doesn't.
test.each([
  { width: 393, height: 760 },
  { width: 768, height: 1024 },
  { width: 874, height: 402 },
])(
  'in Safari at $width × $height the store stays over the sheet in the three tasks',
  async (size) => {
    const { page, partOf, press, slid, clay, lamp, breakfast, says } =
      await openTasks({
        ...size,
        isSafari: true,
        hasTouch: true,
        isMobile: true,
      })
    const boxOf = async (one: Locator) => {
      const box = await one.boundingBox()
      if (!box) throw new Error('It has no box')
      return box
    }
    /** Playwright's own press scrolls the page before it. */
    const tap = async (one: Locator) => {
      const { x, y, width, height } = await boxOf(one)
      await page.touchscreen.tap(x + width / 2, y + height / 2)
    }
    /** Where the part is, once nothing scrolls. */
    const topOf = async (id: string) => {
      await slid()
      await page.waitForTimeout(900)
      return Math.round(Math.abs((await boxOf(partOf(id))).y))
    }

    await press('Try it')
    expect(await topOf('centra-bundles')).toBe(0)
    await clay.evaluate((one: HTMLInputElement) => one.select())
    await page.keyboard.type('1')
    await page.keyboard.press('Enter')
    await says('Shoppers now see Clay first. Nothing changed in Centra.')
    await press('Next')

    expect(await topOf('centra-picker')).toBe(0)
    await tap(lamp)
    await expect.poll(() => breakfast.isVisible()).toBe(true)
    expect(await topOf('centra-picker')).toBe(0)
    await tap(breakfast)
    await page.getByRole('button', { name: 'Next' }).waitFor()
    await press('Next')

    // At the end of the page, a pixel can be left.
    expect(await topOf('centra-hotspots')).toBeLessThan(2)
  },
)
