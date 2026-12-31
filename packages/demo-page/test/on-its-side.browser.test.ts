import type { Page } from 'playwright'
import { expect, test } from 'vitest'
import { PHONE } from './open-store.ts'
import { openTasks } from './open-tasks.ts'

/** What an iPhone keeps for its camera, on both sides, and for its line. */
const CAMERA = 62
const LINE = 21

const putCamera = async (page: Page, side: number) => {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { left: side, right: side, bottom: side && LINE },
  })
}

/** The sides of what is read or pressed in the sheet or in the card. */
const sidesOf = (page: Page, box: string) =>
  page
    .locator(box)
    .locator('.number, .says span, .task-name a, .compare, .go, .modal')
    .evaluateAll((all) => {
      const boxes = all
        .filter((one) => one.checkVisibility({ visibilityProperty: true }))
        .map((one) => one.getBoundingClientRect())
      return {
        left: Math.min(...boxes.map(({ left }) => left)),
        right: Math.max(...boxes.map(({ right }) => right)),
      }
    })

// Safari leaves more or less of the height, with its bar or without it.
test.each([
  { width: 874, height: 402, side: CAMERA },
  { width: 874, height: 340, side: CAMERA },
  { width: 667, height: 375, side: 0 },
])(
  'on a phone on its side of $width × $height, what to press and what changes are whole',
  async ({ side, ...size }) => {
    const opened = await openTasks({ ...PHONE, ...size })
    const { page, card, partOf, modalOf, press, order, pick, place } = opened
    await putCamera(page, side)
    const isClear = async (box: string) => {
      const { left, right } = await sidesOf(page, box)
      expect(left).toBeGreaterThanOrEqual(side)
      expect(right).toBeLessThanOrEqual(size.width - side)
    }
    /** How much of the marked row is under the end of the modal. */
    const isRowWhole = (id: string) =>
      expect
        .poll(() =>
          modalOf(id)
            .locator('li:has([style*="outline-offset"])')
            .evaluate((row) => {
              const { top, bottom } = row.getBoundingClientRect()
              return top > 0 && bottom <= innerHeight
            }),
        )
        .toBe(true)
    /** All of the picture that changed, over the card. */
    const isSeen = async (id: string, picture: string) => {
      await card.getByRole('button', { name: /^(Next|Finish)$/ }).waitFor()
      await expect
        .poll(async () => {
          const seen = await partOf(id).locator(picture).first().boundingBox()
          const over = await card.boundingBox()
          if (!seen || !over) return false
          return seen.y >= 0 && seen.y + seen.height <= over.y
        })
        .toBe(true)
      await isClear('.tasks')
    }

    await press('Try it')
    await isRowWhole('centra-bundles')
    await isClear('.sheet')
    await order('1')
    await isSeen('centra-bundles', '.set')

    await press('Next')
    await isRowWhole('centra-picker')
    await pick()
    await isSeen('centra-picker', '[data-mark] .picture')

    await press('Next')
    await place()
    await isSeen('centra-hotspots', '.look')
  },
)
