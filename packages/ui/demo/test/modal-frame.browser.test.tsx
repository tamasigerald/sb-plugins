import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { QaMark } from '#components/marks'
import { ModalFrame } from '#components/modal-frame'
import { VersionLine } from '#components/version-line'
import { showTheme } from '#lib/theme'
import { Alone } from '../src/app'
import '../src/style.css'

afterEach(() => {
  showTheme('field')
  document.body.style.height = ''
  sessionStorage.clear()
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const boxOf = (element: Element) => element.getBoundingClientRect()
const title = () => page.getByRole('heading', { level: 1 }).element()
const done = () => page.getByRole('button', { name: 'Done' }).element()

/** The tests run in a frame of the page that gets the mouse and the touch. */
const inPage = (x: number, y: number) => {
  const frame = window.frameElement?.getBoundingClientRect()
  const scale = frame ? frame.width / innerWidth : 1
  return { x: (frame?.x ?? 0) + x * scale, y: (frame?.y ?? 0) + y * scale }
}

/** What Storyblok's dialog leaves for the plugin on phones of these sizes. */
describe.each([
  { phone: 'a phone of 320 px', width: 270, height: 466 },
  { phone: 'a phone of 402 px', width: 352, height: 612 },
  { phone: 'a phone on its side', width: 700, height: 240 },
  { phone: 'a phone on its side with toolbars', width: 700, height: 239 },
])('the modal on $phone', ({ width, height }) => {
  const hasVersion = height >= 240
  const close = vi.fn()
  const setTouch = (enabled: boolean) =>
    cdp().send('Emulation.setTouchEmulationEnabled', {
      enabled,
      maxTouchPoints: 1,
    })

  const touch = async (x: number, y: number) => {
    const send = (type: 'touchStart' | 'touchEnd', touchPoints: object[]) =>
      cdp().send('Input.dispatchTouchEvent', { type, touchPoints } as never)
    await send('touchStart', [inPage(x, y)])
    await send('touchEnd', [])
  }

  beforeEach(async () => {
    close.mockClear()
    await setTouch(true)
    await page.viewport(width, height)
    showTheme('modal')
    await render(
      <ModalFrame
        title="The order of the products of every bundle in the shop"
        mark={<QaMark />}
        onClose={close}
        footer={
          <VersionLine
            version="0.1.0"
            newVersion={{ version: '0.2.0', link: '#', mayNeedChanges: true }}
          />
        }
      >
        <p>Inside</p>
      </ModalFrame>,
    )
  })
  afterEach(() => setTouch(false))

  it(`has its title, the QA mark and "Done" in view, ${hasVersion ? 'with' : 'without'} the version`, () => {
    const mark = page.getByText('QA', { exact: true }).element()
    const version = document.querySelector('[data-slot=version-line]')
    const link = page.getByRole('link', { name: /^New version/ })
    expect(version?.checkVisibility()).toBe(hasVersion)
    expect(link.elements()).toHaveLength(hasVersion ? 1 : 0)
    const lines = hasVersion && version ? [version] : []
    for (const part of [title(), mark, done(), ...lines]) {
      const { top, bottom, left, right } = boxOf(part)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(left).toBeGreaterThanOrEqual(0)
      expect(right).toBeLessThanOrEqual(width)
      expect(bottom).toBeLessThanOrEqual(height)
    }
    // Only the title is cut, and nothing is over another.
    for (const part of [mark, done(), ...lines]) {
      expect(part.scrollWidth).toBeLessThanOrEqual(part.clientWidth)
    }
    expect(boxOf(title()).width).toBeGreaterThan(100)
    expect(boxOf(mark).left).toBeGreaterThanOrEqual(boxOf(title()).right)
    expect(boxOf(done()).left).toBeGreaterThanOrEqual(boxOf(mark).right)
  })

  it('closes with a touch near any edge of "Done"', async () => {
    const { left, right, top, bottom } = boxOf(done())
    const [x, y] = [(left + right) / 2, (top + bottom) / 2]
    const points = [
      [x, top + 2],
      [x, bottom - 2],
      [left + 2, y],
      [right - 2, y],
    ] as const
    for (const [index, point] of points.entries()) {
      await touch(...point)
      await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(index + 1))
    }
  })
})

it('opens at its top from a page of the field that was scrolled', async () => {
  await page.viewport(640, 240)
  await render(<Alone />)
  const field = page.getByRole('button', { name: /custom orders/ })
  await userEvent.wheel(field, { delta: { y: 40 } })
  await expect.poll(() => scrollY).toBe(40)
  await field.click()
  await expect
    .element(page.getByRole('heading', { name: 'Bundle orders' }))
    .toBeVisible()
  expect(boxOf(done()).top).toBeGreaterThan(0)
  expect(scrollY).toBe(0)
})

describe.each([
  [640, 240],
  [1230, 500],
])(
  'when the field is higher than the modal, at %i × %i px',
  (width, height) => {
    beforeEach(async () => {
      await page.viewport(width, height)
      await render(<Alone />)
      await page.getByRole('button', { name: /custom orders/ }).click()
      await expect
        .element(page.getByRole('heading', { name: 'Bundle orders' }))
        .toBeVisible()
      expect(document.body.clientHeight).toBeGreaterThan(height)
    })

    it('keeps its bar in view with the wheel', async () => {
      const before = boxOf(done()).top
      const scrolled = vi.fn()
      document.addEventListener('scroll', scrolled)
      await userEvent.wheel(title(), { delta: { y: 300 } })
      // Longer than Chrome takes to start a scroll.
      await wait(200)
      document.removeEventListener('scroll', scrolled)
      expect(scrolled).not.toHaveBeenCalled()
      expect(boxOf(done()).top).toBe(before)
    })

    it('keeps its bar in view when a row is held at the bottom edge', async () => {
      const chairs = page.getByRole('region', { name: 'Chairs' })
      // Where there is no room for both panes, the bundle isn't open yet.
      if (!chairs.query()) {
        await page.getByRole('button', { name: /^Dining room for six/ }).click()
      }
      await expect.element(chairs).toBeVisible()
      const list = chairs.element().parentElement as HTMLElement
      list.scrollTop = list.scrollHeight
      await wait(100)

      // The drag library scrolls the page once the list is at its end.
      const before = boxOf(done()).top
      const handles = page.getByRole('button', { name: /^Move / }).elements()
      const from = boxOf(handles.at(-1) as Element)
      const x = from.x + from.width / 2
      const y = from.y + from.height / 2
      const mouse = (type: string, atY: number) =>
        cdp().send('Input.dispatchMouseEvent', {
          type,
          button: 'left',
          buttons: type === 'mouseReleased' ? 0 : 1,
          clickCount: type === 'mouseMoved' ? 0 : 1,
          ...inPage(x, atY),
        } as never)
      await mouse('mousePressed', y)
      for (let step = 1; step <= 10; step++) {
        await mouse('mouseMoved', y + ((height - 4 - y) * step) / 10)
        await wait(16)
      }
      await expect.element(page.getByText(/picked up/)).toBeInTheDocument()
      await wait(700)
      expect(boxOf(done()).top).toBe(before)
      await mouse('mouseReleased', height - 4)
      await wait(300)
      expect(boxOf(done()).top).toBe(before)
    })
  },
)
