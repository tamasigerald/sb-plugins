import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { demoProxy } from '../src/demo/proxy'
import { openStory, type Size, setTouch } from './open-story'

// The first bundle of the demo: 5 tables, 9 chairs and 4 lamps.
const TABLES = [4200, 4201, 4202, 4203, 4204]
const CHAIRS = [4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108]
const LAMPS = [4300, 4301, 4302, 4303]
const ordered = (tables = TABLES, chairs = CHAIRS) => [
  {
    id: 501,
    sections: [
      { id: 5010, products: tables },
      { id: 5011, products: chairs },
      { id: 5012, products: LAMPS },
    ],
  },
]

const boxOf = (element: Element) => element.getBoundingClientRect()
const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
/** Where one pane fits, the list is there first. */
const openBundle = async (id = 501) => {
  await expect
    .poll(() => document.querySelector(`[data-bundle="${id}"]`))
    .not.toBeNull()
  get(`[data-bundle="${id}"]`).click()
}
const section = (number: number) =>
  page.getByRole('region', { name: `Section ${number}` })
const press = (name: string) =>
  page.getByRole('button', { name, exact: true }).click()

beforeEach(async () => {
  document.documentElement.lang = 'en'
  showTheme('modal')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(() => document.documentElement.classList.remove('dark'))

describe.each<[string, Size, boolean]>([
  ['a phone of 320 px', [270, 518], true],
  ['a phone of 402 px', [352, 612], true],
  ['a small window', [780, 612], false],
  ['a computer', [1230, 700], false],
])('on %s', (_, size, isTouch) => {
  beforeEach(() => setTouch(isTouch))
  afterEach(() => setTouch(false))

  it.each([
    ['Rows', 1],
    ['Rows', undefined],
    ['Pictures', 1],
    ['Pictures', undefined],
  ])(
    'nothing moves when the products arrive as %s, with the price list %s',
    async (view, priceList) => {
      const answer = Promise.withResolvers<void>()
      await openStory(size, {
        priceList,
        saved: ordered(),
        ask: async (path) => {
          if (path.startsWith('bundles/')) await answer.promise
          // With names of one line: others are higher, and nobody knows it before.
          return JSON.parse(
            JSON.stringify(await demoProxy(path))
              .replaceAll('Alder extendable table', 'Table')
              .replaceAll('"hiddenInMarkets"', '"_"'),
          )
        },
      })
      await openBundle()
      await press(view)
      const measure = (products: Element[]) =>
        [
          get('h2'),
          page.getByRole('button', { name: /^Reset/ }).element(),
          ...document.querySelectorAll('[data-slot=section-header]'),
          ...products,
        ]
          .slice(0, 9)
          .map((one) => {
            const { top, left, width, height } = boxOf(one)
            return [top, left, width, height].map(Math.round)
          })
      expect(
        document.querySelectorAll('[data-slot=section-header]'),
      ).toHaveLength(3)
      const shape = get('[data-slot=placeholder] > div')
      const before = measure([...shape.children])

      answer.resolve()
      await expect.element(section(1)).toBeVisible()
      const products = document.querySelectorAll('[data-slot=sortable-item]')
      // The second and the third headers are where they were too.
      expect(measure([...products].slice(0, 5))).toEqual(before)
    },
  )
})

it('scrolls the title and the buttons away on a phone on its side', async () => {
  await setTouch(true)
  await openStory([780, 276], { saved: ordered() })
  await openBundle()
  await expect.element(section(1)).toBeVisible()
  const title = get('h2')
  expect(title.checkVisibility()).toBe(true)
  const [, second, third] = document.querySelectorAll(
    '[data-slot=sortable-item]',
  )
  third?.scrollIntoView({ block: 'end' })
  const top = boxOf(get('header')).bottom
  expect(boxOf(title).bottom).toBeLessThan(top)
  // The name of the section stays, and two products fit under it.
  const header = boxOf(get('[data-slot=section-header]'))
  expect(header.top).toBe(top)
  expect(boxOf(second as Element).top).toBeGreaterThanOrEqual(header.bottom - 1)
  await setTouch(false)
})
