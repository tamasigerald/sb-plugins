import { expect } from 'vitest'
import { openStore } from './open-store.ts'

type Options = NonNullable<Parameters<typeof openStore>[0]>

/** The page as a visitor finds it, with what the card and its tasks need. */
export const openTasks = async (options: Options = {}) => {
  const opened = await openStore({ isAsOpened: true, ...options })
  const { page, modalOf, slid } = opened
  const card = page.getByRole('region', { name: 'What each plugin solves' })
  const bundles = modalOf('centra-bundles')
  const picker = modalOf('centra-picker')
  const hotspots = modalOf('centra-hotspots')
  const clay = bundles.getByRole('textbox', {
    name: 'Position of Alder extendable table, Clay',
  })
  const lamp = picker.getByRole('button', { name: /^Remove Lyra reading lamp/ })
  const breakfast = picker.getByRole('checkbox', { name: /^Breakfast for two/ })
  const image = hotspots.getByRole('application')
  return {
    ...opened,
    card,
    clay,
    lamp,
    breakfast,
    image,
    press: async (name: string | RegExp) => {
      await card.getByRole('button', { name }).click()
      await slid()
    },
    /** What the page says, also while the sheet is over the card. */
    says: (text: string) =>
      expect
        .poll(() => page.locator('.heard').textContent(), { timeout: 5000 })
        .toBe(text),
    /** The row or the button that is marked in a modal. */
    marked: (id: string) =>
      expect.poll(() =>
        modalOf(id)
          .locator('[style*="outline-offset"]')
          .evaluateAll((all) => all.map((one) => one.ariaLabel)),
      ),
    markOf: (id: string) =>
      expect.poll(() =>
        page
          .locator(`#part-${id} [data-mark]`)
          .evaluateAll((all) =>
            all.map((one) => (one as HTMLElement).dataset.mark),
          ),
      ),
    order: async (place: string) => {
      await clay.fill(place)
      await clay.press('Enter')
    },
    pick: async () => {
      await lamp.click()
      await breakfast.click()
    },
    place: async (x = 0.24, y = 0.6, product = /^Alder dining chair/) => {
      const { width = 0, height = 0 } = (await image.boundingBox()) ?? {}
      await image.click({ position: { x: width * x, y: height * y } })
      await hotspots.getByRole('checkbox', { name: product }).click()
    },
  }
}
