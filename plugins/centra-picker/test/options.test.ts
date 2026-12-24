import { describe, expect, it } from 'vitest'
import { readOptions } from '../src/options'

const PROXY = 'https://proxy.example.com'
const read = (written: Record<string, string>) =>
  readOptions({ proxyUrl: PROXY, ...written })

describe('the options', () => {
  it('needs only the proxy, and picks products without limits', () => {
    expect(readOptions({ proxyUrl: PROXY })).toEqual({
      options: {
        proxyUrl: PROXY,
        environment: 'production',
        types: ['product'],
        show: [],
        save: [],
        min: undefined,
        max: undefined,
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
        types: 'Product, category,BRAND, collection,product',
        show: 'Brand, material',
        save: 'URI, name , productnumber',
        min: ' 2 ',
        max: '10000',
        pricelist: '12',
        updates: 'off',
      }),
    ).toEqual({
      options: {
        proxyUrl: PROXY,
        environment: 'qa',
        types: ['product', 'category', 'brand', 'collection'],
        show: ['brand', 'material'],
        save: ['uri', 'name', 'productNumber'],
        min: 2,
        max: 10_000,
        priceList: 12,
        updates: false,
      },
      problem: undefined,
    })
  })

  it('takes an option without text as one that is missing', () => {
    const empty = { types: '', show: '', save: ' ', min: '', max: '' }
    expect(read(empty)).toEqual(read({}))
  })

  it('takes data that only one of the types has', () => {
    const { options, problem } = read({
      types: 'category,product',
      show: 'brand',
      save: 'productNumber',
    })
    expect(problem).toBeUndefined()
    expect(options).toMatchObject({ show: ['brand'], save: ['productNumber'] })
  })

  it.each([
    [{ proxyUrl: '' }, /proxyUrl is missing.*URL, or to demo/],
    [{ environment: 'staging' }, /environment is wrong.*production or qa/],
    [{ pricelist: 'EUR' }, /pricelist is wrong/],
    [{ updates: 'on' }, /updates is wrong.*off/],
    [
      { types: 'product,campaign' },
      /types is wrong.*product, category, brand and collection/,
    ],
    [{ types: 'product,' }, /types is wrong/],
    [{ show: 'brand,,' }, /show is wrong.*brand, collection, category/],
    [{ save: 'price' }, /save is wrong.*uri, name and productNumber/],
    [{ save: 'uri,,name' }, /save is wrong/],
    // No type of the field has them.
    [
      { types: 'brand', show: 'category' },
      /show is wrong.*Only products.*leave it empty/,
    ],
    [
      { types: 'category,brand', save: 'uri,productNumber' },
      /save is wrong.*one or more of uri and name,/,
    ],
    [{ min: '0' }, /min is wrong.*from 1 to 10000/],
    [{ min: '2.5' }, /min is wrong/],
    [{ max: '-1' }, /max is wrong.*from 1 to 10000/],
    [{ max: '10001' }, /max is wrong/],
    [{ min: '5', max: '4' }, /min is higher than max/],
  ])('explains %j with the values it accepts', (written, says) => {
    expect(read(written).problem).toMatch(says)
  })

  it('sets no limit when one of them can’t be right', () => {
    expect(read({ min: '5', max: '4' }).options).toMatchObject({
      min: undefined,
      max: undefined,
    })
  })

  it('takes the same number as both limits', () => {
    const { options, problem } = read({ min: '3', max: '3' })
    expect(problem).toBeUndefined()
    expect(options).toMatchObject({ min: 3, max: 3 })
  })

  it('has nothing to show of what isn’t a product', () => {
    expect(read({ types: 'brand', show: 'category' }).options.show).toEqual([])
  })

  it('has no address only when nobody knows which one it is', () => {
    expect(read({ pricelist: 'EUR' }).options.proxyUrl).toBe(PROXY)
    expect(read({ environment: 'staging' }).options.proxyUrl).toBeUndefined()
  })

  it('says first what every plugin needs', () => {
    const { problem } = read({ environment: 'staging', types: 'campaign' })
    expect(problem).toMatch(/environment is wrong/)
  })

  it('doesn’t take a wrong save as one that saves only IDs', () => {
    expect(read({ save: 'price' }).options.save).toBeUndefined()
  })

  it('says only what is wrong when the types are', () => {
    const { problem } = read({ types: 'campaign', save: 'productNumber' })
    expect(problem).toMatch(/types is wrong/)
  })
})
