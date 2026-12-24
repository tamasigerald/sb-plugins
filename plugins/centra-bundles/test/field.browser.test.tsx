import axe from 'axe-core'
import { FieldFrame } from 'ui/components/field-button'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { Field } from '../src/field'
import { readOptions } from '../src/options'
import { PROXY_PROBLEMS } from '../src/proxy'
import '../src/style.css'

const NOTHING = () => {}
const show = (
  width: number,
  props: Partial<React.ComponentProps<typeof Field>> = {},
) =>
  render(
    <div style={{ width }}>
      <Field
        count={5}
        isQa={false}
        isTrying={false}
        onRetry={NOTHING}
        onOpen={NOTHING}
        {...props}
      />
    </div>,
  )

beforeEach(async () => {
  document.documentElement.lang = 'en'
  document.documentElement.classList.add('in-field')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(() => document.documentElement.classList.remove('dark'))

// Storyblok's column is 300 to 450 px wide, with 20 px at each side.
describe.each([260, 289, 290, 304, 305, 335, 410])('in %i px', (width) => {
  it.each([
    ['', { count: 5 }],
    [' without orders', { count: 0 }],
    [' in QA', { count: 1234, isQa: true }],
    [' in QA without orders', { count: 0, isQa: true }],
  ])('an error of the proxy moves nothing%s', async (_, props) => {
    const measure = async (more = {}) => {
      const { container, unmount } = await show(width, { ...props, ...more })
      const title = container.querySelector('.font-medium')
      const box = container.getBoundingClientRect()
      const topOf = (element?: Element | null) =>
        element && element.getBoundingClientRect().top - box.top
      const at = {
        height: box.height,
        icon: topOf(container.querySelector('svg')),
        title: topOf(title),
        mark: topOf(
          [...container.querySelectorAll('span')].find(
            ({ textContent }) => textContent === 'QA',
          ),
        ),
      }
      await unmount()
      return at
    }
    const before = await measure()
    for (const proxyProblem of Object.values(PROXY_PROBLEMS)) {
      expect(await measure({ proxyProblem }), proxyProblem).toEqual(before)
      expect(await measure({ proxyProblem, isTrying: true })).toEqual(before)
    }
  })
})

it('is as high before Storyblok answers, and with a short text about an option', async () => {
  const heightOf = async (field: ReturnType<typeof show>) => {
    const { container, unmount } = await field
    const { height } = container.getBoundingClientRect()
    await unmount()
    return height
  }
  const frame = render(
    <div style={{ width: 300 }}>
      <FieldFrame />
    </div>,
  )
  expect(await heightOf(frame)).toBe(await heightOf(show(300)))
  const { problem } = readOptions({ proxyUrl: 'demo', environment: 'staging' })
  expect(await heightOf(show(300, { isQa: true, problem }))).toBe(
    await heightOf(show(300, { isQa: true })),
  )
})

it('shows only one of "Try again" and "Trying…"', async () => {
  const { container } = await show(300, {
    proxyProblem: PROXY_PROBLEMS.down,
  })
  const shown = [...container.querySelectorAll('span')]
    .filter(({ textContent }) => /^Try(ing…| again)$/.test(textContent ?? ''))
    .filter((text) => getComputedStyle(text).visibility === 'visible')
  expect(shown.map(({ textContent }) => textContent)).toEqual(['Try again'])
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each([
    ['with orders', {}],
    ['empty, in QA', { count: 0, isQa: true }],
    ['with an error', { proxyProblem: PROXY_PROBLEMS.down }],
    ['with a wrong option', { problem: 'The option environment is wrong.' }],
  ])('has no problem that axe finds, %s', async (_, props) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    await show(300, props)
    const { violations } = await axe.run('[data-slot=field]')
    expect(violations).toEqual([])
  })
})
