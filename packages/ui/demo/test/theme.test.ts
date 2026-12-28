import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { showTheme } from '#lib/theme'

const html = document.documentElement
const css = readFileSync('src/styles/storyblok.css', 'utf8')
const valuesOf = (selector: string) => {
  const block = css.split(`\n${selector} {`)[1]?.split('\n}')[0] ?? ''
  return Object.fromEntries(
    [...block.matchAll(/--sb-([\w-]+): ([^;]+);/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  )
}

const light = valuesOf(':root')
const THEMES = {
  'light modal': light,
  'light field': { ...light, ...valuesOf('.in-field') },
  'dark modal': { ...light, ...valuesOf('.dark') },
  'dark field': {
    ...light,
    ...valuesOf('.dark'),
    ...valuesOf('.dark.in-field,\n.dark .in-field'),
  },
}

type Theme = Record<string, string | undefined>

const luminance = (theme: Theme, name: string): number => {
  const value = theme[name] ?? ''
  const other = value.match(/^var\(--sb-(.+)\)$/)?.[1]
  if (other) return luminance(theme, other)
  const hex = value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

const contrast = (theme: Theme, one: string, other: string) => {
  const [low = 0, high = 0] = [
    luminance(theme, one),
    luminance(theme, other),
  ].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

const TEXT = [
  ...['page', 'white', 'grey-50', 'grey-100'].flatMap((under) => [
    ['ink', under],
    ['grey-700', under],
  ]),
  ...['page', 'white'].flatMap((under) => [
    ['primary-ink', under],
    ['red', under],
    ['green', under],
    ['blue-ink', under],
  ]),
  // The notice of a field, and "2 to update" in the button of the selection, which
  // is grey under the pointer.
  ['alert-warning-ink', 'white'],
  ['alert-warning-ink', 'grey-50'],
  // The marks of a row, also while it is open or under the pointer.
  ...['grey-50', 'grey-100'].flatMap((under) => [
    ['green', under],
    ['blue-ink', under],
  ]),
  ['on-colour', 'primary'],
  ['on-colour', 'primary-dark'],
  ['on-colour', 'red-fill'],
  ['on-yellow', 'yellow'],
  ['blue-ink', 'blue-soft'],
  ...['error', 'warning', 'info', 'success'].map((kind) => [
    `alert-${kind}-ink`,
    `alert-${kind}`,
  ]),
] as [string, string][]

describe.each(Object.entries(THEMES))('the colours of the %s', (_, theme) => {
  it.each(TEXT)('%s can be read on %s', (text, under) => {
    expect(contrast(theme, text, under)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['page', 'white'])('the focus can be seen on %s', (under) => {
    expect(contrast(theme, 'focus', under)).toBeGreaterThanOrEqual(3)
  })
})

describe('the theme', () => {
  afterEach(() => history.replaceState(null, '', '/'))

  it.each([
    ['dark', true],
    ['dark-high-contrast', true],
    ['default', false],
    ['', false],
  ])(
    'of the editor "%s" makes the field and the modal dark: %s',
    (theme, isDark) => {
      history.replaceState(null, '', `/?theme=${theme}`)
      for (const place of ['field', 'modal'] as const) {
        showTheme(place)
        expect(html.classList.contains('dark')).toBe(isDark)
        expect(html.classList.contains('in-field')).toBe(place === 'field')
      }
    },
  )

  it('gives the modal the colour of Storyblok’s dialog, so that no edge is seen', () => {
    // Its dialog was #fff and #242429 in December 2026.
    const { 'dark modal': dark } = THEMES
    expect([light.page, light.white]).toEqual(['#fff', '#fff'])
    expect([dark.page, dark.white]).toEqual(['#242429', '#242429'])
  })
})
