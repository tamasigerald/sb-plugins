import { describe, expect, it } from 'vitest'
import { readOptions } from '../src/options'

const PROXY = 'https://proxy.example.com'
const read = (written: Record<string, string>) =>
  readOptions({ proxyUrl: PROXY, ...written })

describe('the options', () => {
  it('needs only the proxy, and reads production without prices', () => {
    expect(readOptions({ proxyUrl: PROXY })).toEqual({
      options: {
        proxyUrl: PROXY,
        environment: 'production',
        show: [],
        priceList: undefined,
        updates: true,
      },
      problem: undefined,
    })
  })

  it('reads all of them, also with spaces and capital letters', () => {
    expect(
      readOptions({
        proxyUrl: ` ${PROXY}/api/centra/ `,
        environment: 'QA',
        show: 'Brand, material, category,material',
        pricelist: ' 12 ',
        updates: 'Off',
      }),
    ).toEqual({
      options: {
        proxyUrl: `${PROXY}/api/centra`,
        environment: 'qa',
        show: ['brand', 'material', 'category'],
        priceList: 12,
        updates: false,
      },
      problem: undefined,
    })
  })

  it('takes an option without text as one that is missing', () => {
    const empty = { environment: '', show: ' ', pricelist: '', updates: '' }
    expect(read(empty)).toEqual(read({}))
  })

  it('takes 20 attributes, as the proxy, and the rest apart from them', () => {
    const attributes = Array.from({ length: 20 }, (_, i) => `a${i}`)
    const show = [...attributes, 'brand']
    expect(read({ show: show.join() })).toMatchObject({
      options: { show },
      problem: undefined,
    })
  })

  it.each([
    [{ proxyUrl: '' }, /proxyUrl is missing.*URL, or to demo/],
    [{ environment: 'staging' }, /environment is wrong.*production or qa/],
    [{ show: 'brand,,' }, /show is wrong.*brand, collection, category/],
    [{ show: 'the material' }, /show is wrong/],
    [{ show: 'a'.repeat(101) }, /show is wrong/],
    [
      { show: Array.from({ length: 21 }, (_, i) => `a${i}`).join() },
      /show is wrong.*up to 20 names/,
    ],
    [{ pricelist: 'EUR' }, /pricelist is wrong.*ID of a price list/],
    [{ pricelist: '0' }, /pricelist is wrong/],
    [{ pricelist: '2147483648' }, /pricelist is wrong/],
    [{ updates: 'no' }, /updates is wrong.*off, or leave it empty/],
  ])('says what is wrong in %j, and what to write', (written, message) => {
    expect(read(written).problem).toMatch(message)
  })

  it('doesn’t ask GitHub when nobody can tell what "updates" means', () => {
    expect(read({ updates: 'no' }).options.updates).toBe(false)
  })
})

// The editor's token is sent to this address.
describe('the proxy’s URL', () => {
  it.each([
    'http://localhost:3010',
    'http://127.0.0.1:3010',
    'http://[::1]:3010',
    'demo',
  ])('can be %s', (proxyUrl) => {
    expect(readOptions({ proxyUrl })).toMatchObject({
      options: { proxyUrl },
      problem: undefined,
    })
  })

  it('can be demo with a capital letter', () => {
    expect(readOptions({ proxyUrl: 'Demo' }).options.proxyUrl).toBe('demo')
  })

  it.each([
    ['/qa', 'production'],
    ['/api/centra/qa/', 'production'],
    ['/qa', 'qa'],
  ])('can’t be the one of QA, %s, in %s', (path, environment) => {
    const { options, problem } = readOptions({
      proxyUrl: `${PROXY}${path}`,
      environment,
    })
    expect(options.proxyUrl).toBeUndefined()
    expect(problem).toMatch(
      /proxyUrl is wrong.*without \/qa.*environment to qa/,
    )
  })

  it.each(['https://qa', 'https://proxy.example.com/centra-qa'])(
    'can have qa in another place: %s',
    (proxyUrl) => {
      expect(readOptions({ proxyUrl })).toMatchObject({
        options: { proxyUrl },
        problem: undefined,
      })
    },
  )

  it.each([
    'proxy.example.com',
    'http://proxy.example.com',
    'http://localhost.example.com',
    'ftp://proxy.example.com',
    'ftp://localhost',
    'javascript:alert(1)',
    'https://user@proxy.example.com',
    'https://:password@proxy.example.com',
    'https://proxy.example.com?token=1',
    'https://proxy.example.com/#',
    'https://',
  ])('can’t be %s', (proxyUrl) => {
    const { options, problem } = readOptions({ proxyUrl })
    expect(options.proxyUrl).toBeUndefined()
    expect(problem).toMatch(/proxyUrl is wrong.*https:\/\//)
  })
})
