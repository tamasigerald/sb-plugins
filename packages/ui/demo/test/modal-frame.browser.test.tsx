import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { QaMark } from '#components/marks'
import { ModalFrame } from '#components/modal-frame'
import { VersionLine } from '#components/version-line'
import '../src/style.css'

const EDITOR = '?host=app.storyblok.com'
const SANDBOX = '?host=plugin-sandbox.storyblok.com'

/** The page of the modal, and how much of it, from the top, Storyblok covers
 * with the browser's bars shown. From a real iPhone in Chrome (#43), and from a
 * simulated one in Safari on a copy of Storyblok's page. `most` is what it can
 * cover of a page of that height, with the highest bars and without a banner. */
const COVERED = [
  {
    phone: 'an iPhone, in Chrome',
    width: 290,
    height: 570,
    covered: 45,
    most: 45,
  },
  {
    phone: 'an iPhone, in Safari',
    width: 298,
    height: 539,
    covered: 18,
    most: 49,
  },
  { phone: 'one on its side', width: 611, height: 228, covered: 73, most: 73 },
]

const { search } = location
const close = vi.fn()

/** Every browser of an iPhone or an iPad knows this property, and no other. */
const pretendIos = () => {
  const supports = CSS.supports.bind(CSS)
  vi.spyOn(CSS, 'supports').mockImplementation(
    ((...query: [string, string]) =>
      query[0] === '-webkit-touch-callout' ||
      supports(...query)) as typeof CSS.supports,
  )
}

const open = async (
  { width, height }: { width: number; height: number },
  query: string,
) => {
  history.replaceState(null, '', location.pathname + query)
  await page.viewport(width, height)
  await render(
    <ModalFrame
      title="The order of the products of every bundle in the shop"
      mark={<QaMark />}
      onClose={close}
      footer={<VersionLine version="0.1.0" />}
    >
      <p>Inside</p>
    </ModalFrame>,
  )
  await Promise.all(document.getAnimations().map(({ finished }) => finished))
}

const boxOf = (element: Element) => element.getBoundingClientRect()
const title = () => page.getByRole('heading').element()
const done = () => page.getByRole('button', { name: 'Done' }).element()

const cover = (height: number) => {
  const header = document.createElement('div')
  header.dataset.cover = ''
  header.style.cssText = `position:fixed;inset:0 0 auto;height:${height}px`
  document.body.append(header)
}

const touch = async (x: number, y: number) => {
  const send = (type: string, touchPoints: object[]) =>
    cdp().send('Input.dispatchTouchEvent', { type, touchPoints } as never)
  // The tests run in a frame of the page that gets the touch.
  const frame = window.frameElement?.getBoundingClientRect()
  const scale = frame ? frame.width / innerWidth : 1
  const at = {
    x: (frame?.x ?? 0) + x * scale,
    y: (frame?.y ?? 0) + y * scale,
  }
  await send('touchStart', [at])
  await send('touchEnd', [])
}

beforeEach(async () => {
  close.mockClear()
  await cdp().send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 1,
  })
})
afterEach(async () => {
  vi.restoreAllMocks()
  document.querySelector('[data-cover]')?.remove()
  history.replaceState(null, '', location.pathname + search)
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
})

describe.each(COVERED)('the modal of $phone', ({ covered, most, ...size }) => {
  beforeEach(async () => {
    pretendIos()
    await open(size, EDITOR)
    cover(covered)
  })

  it('has its whole bar below what Storyblok covers', () => {
    const mark = page.getByText('QA', { exact: true }).element()
    for (const part of [title(), mark, done()]) {
      expect(boxOf(part).top).toBeGreaterThanOrEqual(covered)
      expect(boxOf(part).right).toBeLessThanOrEqual(size.width)
    }
    expect(done().scrollWidth).toBeLessThanOrEqual(done().clientWidth)
  })

  it('leaves only the most that Storyblok can cover', () => {
    const bar = title().parentElement as HTMLElement
    expect(Math.round(boxOf(bar).top)).toBe(most)
  })

  it('closes with a touch at the top of "Done"', async () => {
    const { left, top, width } = boxOf(done())
    await touch(left + width / 2, top + 2)
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
  })

  it('keeps the version at the bottom', () => {
    const version = page.getByText('v0.1.0').element()
    expect(boxOf(version).bottom).toBeLessThanOrEqual(size.height)
    expect(document.documentElement.scrollHeight).toBe(size.height)
  })
})

describe('the bar is at the top', () => {
  const PHONE = { width: 298, height: 539 }
  const expectTop = () =>
    expect(title().parentElement?.getBoundingClientRect().top).toBe(0)

  it('in a browser that shows the whole modal, at the size of a phone', async () => {
    await open(PHONE, EDITOR)
    expectTop()
    const { left, top } = boxOf(done())
    await touch(left + 10, top + 2)
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
  })

  it.each([
    ['in the Plugin Sandbox', PHONE, SANDBOX],
    ['outside Storyblok', PHONE, ''],
    ['on an iPad', { width: 627, height: 704 }, EDITOR],
  ])('%s', async (_, size, query) => {
    pretendIos()
    await open(size, query)
    expectTop()
  })
})
