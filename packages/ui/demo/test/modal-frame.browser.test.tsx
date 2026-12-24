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

const boxOf = (element: Element) => element.getBoundingClientRect()
const title = () => page.getByRole('heading', { level: 1 }).element()
const done = () => page.getByRole('button', { name: 'Done' }).element()

/** What Storyblok's dialog leaves for the plugin on phones of these sizes. */
describe.each([
  { phone: 'a phone of 320 px', width: 270, height: 466 },
  { phone: 'a phone of 402 px', width: 352, height: 612 },
  { phone: 'a phone on its side', width: 700, height: 238 },
])('the modal on $phone', ({ width, height }) => {
  const close = vi.fn()
  const setTouch = (enabled: boolean) =>
    cdp().send('Emulation.setTouchEmulationEnabled', {
      enabled,
      maxTouchPoints: 1,
    })

  const touch = async (x: number, y: number) => {
    const send = (type: 'touchStart' | 'touchEnd', touchPoints: object[]) =>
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
    await setTouch(true)
    await page.viewport(width, height)
    showTheme('modal')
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
  })
  afterEach(() => setTouch(false))

  it('has its title, the QA mark, "Done" and the version in view', () => {
    const mark = page.getByText('QA', { exact: true }).element()
    const version = page.getByText('v0.1.0').element()
    for (const part of [title(), mark, done(), version]) {
      const { top, bottom, left, right } = boxOf(part)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(left).toBeGreaterThanOrEqual(0)
      expect(right).toBeLessThanOrEqual(width)
      expect(bottom).toBeLessThanOrEqual(height)
    }
    // Only the title is cut, and nothing is over another.
    for (const part of [mark, done(), version]) {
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

it.each([
  [640, 240],
  [1230, 500],
])(
  'keeps its bar in view when the field is higher, at %i × %i px',
  async (width, height) => {
    await page.viewport(width, height)
    await render(<Alone />)
    await page.getByRole('button', { name: /custom orders/ }).click()
    await expect
      .element(page.getByRole('heading', { name: 'Bundle orders' }))
      .toBeVisible()
    expect(document.body.clientHeight).toBeGreaterThan(height)

    const before = boxOf(done()).top
    const scrolled = vi.fn()
    document.addEventListener('scroll', scrolled)
    await userEvent.wheel(title(), { delta: { y: 300 } })
    // Longer than Chrome takes to start a scroll.
    await new Promise((resolve) => setTimeout(resolve, 200))
    document.removeEventListener('scroll', scrolled)
    expect(scrolled).not.toHaveBeenCalled()
    expect(boxOf(done()).top).toBe(before)
  },
)
