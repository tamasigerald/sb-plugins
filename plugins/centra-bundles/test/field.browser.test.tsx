import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { Field } from '../src/field'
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
describe.each([260, 280, 300, 335, 410])('in %i px', (width) => {
  it('has the same height with every error of the proxy', async () => {
    const height = async (props = {}) => {
      const { container, unmount } = await show(width, props)
      const { offsetHeight } = container
      await unmount()
      return offsetHeight
    }
    const expected = await height()
    expect(await height({ count: 0, isQa: true })).toBe(expected)
    for (const proxyProblem of Object.values(PROXY_PROBLEMS)) {
      expect(await height({ proxyProblem }), proxyProblem).toBe(expected)
      expect(await height({ proxyProblem, isTrying: true })).toBe(expected)
    }
  })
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
