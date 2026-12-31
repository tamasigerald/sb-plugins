import type { Locator } from 'playwright'
import { expect, test } from 'vitest'
import { openTasks } from './open-tasks.ts'

// Safari also scrolls the page around a frame when something in the frame is
// brought into view. Chrome doesn't. In CI, a job of its own has WebKit.
test.skipIf(process.env.WITHOUT_WEBKIT).each([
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
    /** The pictures start over the sheet, once nothing scrolls. */
    const isSeen = async (id: string) => {
      await slid()
      await page.waitForTimeout(900)
      const pictures = partOf(id).locator('.set, .picked ul, .look')
      const { y } = await boxOf(pictures.first())
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThan(100)
    }

    await press('Try it')
    await isSeen('centra-bundles')
    await clay.evaluate((one: HTMLInputElement) => one.select())
    await page.keyboard.type('1')
    await page.keyboard.press('Enter')
    await says('Shoppers now see Clay first. Nothing changed in Centra.')
    await press('Next')

    await isSeen('centra-picker')
    await tap(lamp)
    await expect.poll(() => breakfast.isVisible()).toBe(true)
    await isSeen('centra-picker')
    await tap(breakfast)
    await page.getByRole('button', { name: 'Next' }).waitFor()
    await press('Next')

    await isSeen('centra-hotspots')
  },
)
