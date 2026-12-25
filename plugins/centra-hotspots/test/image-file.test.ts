import { describe, expect, it } from 'vitest'
import { nameOf, ratioOf, sourcesOf } from '../src/image-file'

const FILE = 'https://a.storyblok.com/f/1001/1200x800/abc/spring%20table.jpg'

describe('the proportions of an image', () => {
  it('come from its address', () => {
    expect(ratioOf(FILE)).toBe(1.5)
    expect(ratioOf('https://a-us.storyblok.com/g/12/600x1200/abc/a.png')).toBe(
      0.5,
    )
  })

  it.each([
    'https://a.storyblok.com/f/1001/x/abc/logo.svg',
    'https://a.storyblok.com/f/1001/0x0/abc/logo.svg',
    'https://a.storyblok.com/f/1001/600x0/abc/logo.svg',
    'https://a.storyblok.com/f/1001/0x600/abc/logo.svg',
    'https://a.storyblok.com/f/1001/abc/600x300.png',
    'https://plugin-sandbox.storyblok.com/icon.svg',
    'data:image/svg+xml,%3Csvg%3E',
  ])('are unknown without them: %s', (filename) => {
    expect(ratioOf(filename)).toBeUndefined()
  })
})

describe('what the field loads', () => {
  it('is a smaller copy from Storyblok first, and then the file itself', () => {
    expect(sourcesOf(FILE)).toEqual([
      `${FILE}/m/900x0/filters:no_upscale()`,
      FILE,
    ])
    const china = 'https://a.storyblokchina.cn/f/1/2x2/a/b.webp'
    expect(sourcesOf(china)).toHaveLength(2)
  })

  it.each([
    'https://a.storyblok.com/f/1001/x/abc/logo.svg',
    'https://a.storyblok.com/f/1001/20x20/abc/moving.gif',
    'https://a.storyblok.com/f/1001/20x20/abc/a.png?v=1',
    'https://a.storyblok.com/f/1001/20x20/abc/a.png#top',
    'https://a.storyblok.com.example.com/f/1001/20x20/abc/a.png',
    'https://example.com/f/1001/20x20/abc/a.png',
    'data:image/png,a.png',
    'not an address.png',
  ])('is only the file, when Storyblok can’t make a copy: %s', (filename) => {
    expect(sourcesOf(filename)).toEqual([filename])
  })
})

it('an image is told apart by the name of its file', () => {
  expect(nameOf(FILE)).toBe('spring table.jpg')
  expect(nameOf('https://example.com/100%.png')).toBe('100%.png')
  expect(nameOf('data:image/svg+xml,a/b')).toBeUndefined()
  expect(nameOf('nothing')).toBeUndefined()
})
