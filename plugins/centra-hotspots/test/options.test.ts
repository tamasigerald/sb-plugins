import { describe, expect, it } from 'vitest'
import { readOptions } from '../src/options'

const PROXY = 'https://proxy.example.com'
const read = (written: Record<string, string>) =>
  readOptions({ proxyUrl: PROXY, ...written })

describe('the options', () => {
  it('needs only the proxy, and leaves the view to the editor', () => {
    expect(read({})).toEqual({
      options: {
        proxyUrl: PROXY,
        environment: 'production',
        show: [],
        save: [],
        max: undefined,
        view: undefined,
        priceList: undefined,
        updates: true,
      },
      problem: undefined,
    })
  })

  it('reads all of them, also with spaces and capital letters', () => {
    expect(
      read({
        environment: 'QA',
        show: 'Brand, material',
        save: 'URI, name , productnumber',
        max: ' 12 ',
        view: ' Points',
        pricelist: '12',
        updates: 'off',
      }),
    ).toEqual({
      options: {
        proxyUrl: PROXY,
        environment: 'qa',
        show: ['brand', 'material'],
        save: ['uri', 'name', 'productNumber'],
        max: 12,
        view: 'points',
        priceList: 12,
        updates: false,
      },
      problem: undefined,
    })
  })

  it.each([
    [{ proxyUrl: '' }, /proxyUrl is missing.*URL, or to demo/],
    [{ proxyUrl: 'http://proxy.example.com' }, /proxyUrl is wrong.*https/],
    [{ environment: 'staging' }, /environment is wrong.*production or qa/],
    [{ show: 'brand,,' }, /show is wrong.*brand, collection, category/],
    [{ pricelist: 'EUR' }, /pricelist is wrong/],
    [{ updates: 'on' }, /updates is wrong.*off/],
    [{ save: 'price' }, /save is wrong.*uri, name and productNumber/],
    [{ max: '0' }, /max is wrong.*from 1 to 10000/],
    [{ view: 'grid' }, /view is wrong.*list or points.*empty/],
  ])('explains %j with the values it accepts', (written, says) => {
    expect(read(written).problem).toMatch(says)
  })

  it('explains what every plugin has first', () => {
    expect(read({ proxyUrl: '', view: 'grid' }).problem).toMatch(/proxyUrl/)
  })

  it('changes nothing because of a wrong save, max or view', () => {
    const { options } = read({ save: 'price', max: 'two', view: 'grid' })
    expect(options).toMatchObject({
      save: undefined,
      max: undefined,
      view: undefined,
    })
  })

  it('has no address when nobody knows of which environment', () => {
    expect(read({ environment: 'staging' }).options.proxyUrl).toBeUndefined()
    expect(read({ view: 'grid' }).options.proxyUrl).toBe(PROXY)
  })
})
