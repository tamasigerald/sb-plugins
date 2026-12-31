import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  type Page,
  webkit,
} from 'playwright'
import { afterAll, afterEach, beforeAll, inject } from 'vitest'
import { PLUGINS } from '../src/plugins.ts'

/** One for each field, and one for each modal. */
const FRAMES = PLUGINS.flatMap(({ hasModal }) =>
  hasModal ? ['field', 'modal'] : ['field'],
).length

/** The script that counts the visits. */
export const VISITS = '**/_vercel/insights/script.js'

let browser: Browser
/** Only the files that ask for it open it. */
let safari: Browser | undefined
beforeAll(async () => {
  browser = await chromium.launch({ channel: 'chrome' })
})
afterAll(() => Promise.all([browser.close(), safari?.close()]))
/** What a visitor has, for a test that fails only on another computer. */
const stateOf = (page: Page) =>
  page.evaluate(() => {
    const open = document.querySelector<HTMLElement>('.modal[data-open]')
    const modal = open?.querySelector('iframe')?.contentDocument
    return {
      task: document.documentElement.dataset.task,
      said: document.querySelector('.heard')?.textContent,
      open: open?.dataset.plugin,
      sheet: document.querySelector('.sheet')?.getBoundingClientRect().top,
      // biome-ignore lint/performance/useDomNodeTextContent: only what is seen.
      modal: modal?.body.innerText.slice(0, 600),
    }
  })
// Each page loads every plugin, most of them twice, so many pages are slow.
afterEach(async ({ task }) => {
  const contexts = [...browser.contexts(), ...(safari?.contexts() ?? [])]
  if (task.result?.state === 'fail') {
    for (const page of contexts.flatMap((one) => one.pages())) {
      console.log(task.name, await stateOf(page).catch(String))
    }
  }
  await Promise.all(contexts.map((one) => one.close()))
})

type Options = BrowserContextOptions & {
  width?: number
  height?: number
  /** Without it, a computer goes to the fields, where most of the tests are. */
  isAsOpened?: boolean
  /** In WebKit, which is what Safari has, also on an iPhone. */
  isSafari?: boolean
  /** Before anything of the page is asked for. */
  prepare?: (page: Page) => Promise<unknown>
}

/** The built page, in a browser that has never seen it. */
export const openPage = async ({
  width = 1280,
  height = 800,
  isAsOpened = false,
  isSafari = false,
  prepare,
  ...options
}: Options = {}) => {
  if (isSafari) safari ??= await webkit.launch()
  const context = await (isSafari && safari ? safari : browser).newContext({
    viewport: { width, height },
    ...options,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  // Only Vercel has it. What it does isn't tested here.
  await page.route(VISITS, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: '' }),
  )
  await prepare?.(page)
  await page.goto(inject('url'), { waitUntil: 'domcontentloaded' })
  if (!isAsOpened && width > 1040) {
    // Not a press, which would give the focus to the tab.
    await page.locator('#tab-story').evaluate((tab: HTMLElement) => tab.click())
  }
  const frame = (plugin: string, place: 'field' | 'modal') =>
    page.frameLocator(`iframe[title="${plugin}, ${place}"]`)
  /**
   * While a tab slides to the other one, nothing in the page can be pressed. While
   * the sheet rises or goes away, a press can miss what it was for.
   */
  const slid = () =>
    page.evaluate(async () => {
      await Object(document).activeViewTransition?.finished
      const sheet = document.querySelector('.sheet')
      await Promise.allSettled(
        (sheet?.getAnimations() ?? []).map(({ finished }) => finished),
      )
    })
  return {
    page,
    slid,
    fieldOf: (plugin: string) => frame(plugin, 'field'),
    modalOf: (plugin: string) => frame(plugin, 'modal'),
    /** The modal that a visitor sees, or nothing, once it doesn't move. */
    openModal: async () => {
      await slid()
      const titles = await page
        .locator('iframe[title$=", modal"]:visible')
        .evaluateAll((frames) =>
          frames.map((one) =>
            (one as HTMLElement).title.replace(', modal', ''),
          ),
        )
      return titles.join()
    },
    /** Once every plugin is there, in its field and in its modal. */
    settled: () =>
      page.waitForFunction(
        (count) => document.querySelectorAll('.is-ready').length === count,
        FRAMES,
      ),
    /** Which frame has the focus, by its title. */
    focused: () =>
      page.evaluate(() => (document.activeElement as HTMLElement).title),
  }
}
