import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  type Page,
} from 'playwright'
import { afterAll, afterEach, beforeAll, inject } from 'vitest'

let browser: Browser
beforeAll(async () => {
  browser = await chromium.launch({ channel: 'chrome' })
})
afterAll(() => browser.close())
// Each page has seven plugins, so many of them are slow.
afterEach(() => Promise.all(browser.contexts().map((one) => one.close())))

type Options = BrowserContextOptions & {
  width?: number
  height?: number
  /** Before anything of the page is asked for. */
  prepare?: (page: Page) => Promise<unknown>
}

/** The built page, in a browser that has never seen it. */
export const openPage = async ({
  width = 1280,
  height = 800,
  prepare,
  ...options
}: Options = {}) => {
  const context = await browser.newContext({
    viewport: { width, height },
    ...options,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  await prepare?.(page)
  await page.goto(inject('url'), { waitUntil: 'domcontentloaded' })
  const frame = (plugin: string, place: 'field' | 'modal') =>
    page.frameLocator(`iframe[title="${plugin}, ${place}"]`)
  return {
    page,
    fieldOf: (plugin: string) => frame(plugin, 'field'),
    modalOf: (plugin: string) => frame(plugin, 'modal'),
    /** The modal that a visitor sees, or nothing. */
    openModal: async () => {
      const titles = await page
        .locator('iframe[title$=", modal"]:visible')
        .evaluateAll((frames) =>
          frames.map((one) =>
            (one as HTMLElement).title.replace(', modal', ''),
          ),
        )
      return titles.join()
    },
    /** Once every plugin is there: four fields and three modals. */
    settled: () =>
      page.waitForFunction(
        () => document.querySelectorAll('.is-ready').length === 7,
      ),
    /** Which frame has the focus, by its title. */
    focused: () =>
      page.evaluate(() => (document.activeElement as HTMLElement).title),
  }
}
