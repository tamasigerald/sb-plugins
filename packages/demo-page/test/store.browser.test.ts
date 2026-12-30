import { describe, expect, test } from 'vitest'
import { openStore, SIZES } from './open-store.ts'

describe.each(SIZES)('$name', ({ size }) => {
  test('a new order in centra-bundles changes the products and the picture', async () => {
    const { page, showStore, edit, variants, chosen } = await openStore(size)
    await showStore()
    await expect.poll(variants).toEqual(['Ink', 'Clay', 'Oat', 'Moss', 'Sand'])
    const picture = page.locator('.set .picture').first()
    const before = await picture.getAttribute('src')

    const modal = await edit('centra-bundles')
    // Where only one pane fits, it is the list of bundles.
    await modal.getByRole('button', { name: /^Dining room for six/ }).click()
    const position = modal.getByRole('textbox', { name: /^Position/ }).first()
    await position.fill('3')
    await position.press('Enter')
    await showStore()
    await expect.poll(variants).toEqual(['Clay', 'Oat', 'Ink', 'Moss', 'Sand'])
    expect(await chosen()).toBe('Alder extendable table Clay')
    expect(await picture.getAttribute('src')).not.toBe(before)
  })

  test('what is picked in centra-picker is in the store, in its order', async () => {
    const { page, showStore, edit, partOf } = await openStore(size)
    await showStore()
    const names = () =>
      partOf('centra-picker').getByRole('link').allInnerTexts()
    const start = [
      'Tove stoneware mug',
      'Lyra reading lamp',
      'Linn cushion cover',
      'Alder dining chair',
    ]
    await expect.poll(names).toEqual(start)

    const modal = await edit('centra-picker')
    await modal.getByRole('checkbox', { name: /^Dining room for six/ }).click()
    await showStore()
    await expect.poll(names).toEqual([...start, 'Dining room for six'])

    await edit('centra-picker')
    await modal.getByRole('tab', { name: 'Brands' }).click()
    // The first of the list, because what the picker says is over the last ones.
    await modal.getByRole('searchbox').fill('Tove Ceramics')
    await modal.getByRole('checkbox', { name: /^Tove Ceramics/ }).click()
    await showStore()
    await page.getByRole('heading', { name: 'Shop by brand' }).waitFor()
    expect(await names()).toEqual(['Tove Ceramics'])
  })

  test('what is placed in centra-hotspots is a point of the store', async () => {
    const { showStore, edit, partOf } = await openStore(size)
    await showStore()
    const look = partOf('centra-hotspots')
    const points = look.getByRole('button', { name: /^\d: / })
    await expect.poll(() => points.count()).toBe(2)

    const modal = await edit('centra-hotspots')
    // Where only one part of the look fits, the image is in a tab.
    if (size.width < 1041) {
      await modal.getByRole('tab', { name: 'Image' }).click()
    }
    await modal.getByRole('application').click({ position: { x: 20, y: 20 } })
    await modal.getByRole('checkbox', { name: /Alder dining chair/ }).click()
    await showStore()
    await expect.poll(() => points.count()).toBe(3)
    await points.nth(2).click()
    const products = look.getByRole('list', { name: '3: Alder dining chair' })
    expect(await products.getByRole('link').allInnerTexts()).toEqual([
      'Alder dining chair',
    ])
  })
})

test('the bundle that changed last is shown, and the menu shows another one', async () => {
  const { page, modalOf, showStore, titleOfBundle, variants, partOf } =
    await openStore()
  await showStore()
  await expect.poll(titleOfBundle).toBe('Dining room for six')
  const menu = partOf('centra-bundles').getByRole('combobox', {
    name: 'Bundle in the store',
  })
  const group = () =>
    menu.evaluate(
      (one) =>
        (
          (one as HTMLSelectElement).selectedOptions[0]?.parentElement as
            | HTMLOptGroupElement
            | undefined
        )?.label,
    )
  expect(await group()).toBe('Custom order')

  const modal = modalOf('centra-bundles')
  await modal.getByRole('button', { name: /^Breakfast for two/ }).click()
  await modal.getByRole('button', { name: 'Reset to Centra’s order' }).click()
  await expect.poll(titleOfBundle).toBe('Breakfast for two')
  expect(await group()).toBe('Centra’s order')
  expect(await variants()).toEqual([
    'Ink',
    'Sand',
    'Chalk',
    'Rust',
    'Sky',
    'Plum',
  ])

  await menu.selectOption('Weekend outfit')
  await expect.poll(titleOfBundle).toBe('Weekend outfit')
  expect(await page.locator('.bundle > p').innerText()).toBe('€144.00')
})

test('the store starts with what changed before it was there', async () => {
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve
  })
  const { modalOf, showStore, titleOfBundle } = await openStore({
    prepare: (page) =>
      page.route('**/assets/start-*.js', async (route) => {
        await waiting
        await route.continue()
      }),
  })
  const modal = modalOf('centra-bundles')
  await modal.getByRole('button', { name: /^Breakfast for two/ }).click()
  await modal.getByRole('button', { name: 'Reset to Centra’s order' }).click()
  await showStore()
  arrive()
  await expect.poll(titleOfBundle).toBe('Breakfast for two')
})

test('what a shopper chooses stays until the order changes', async () => {
  const {
    page,
    modalOf,
    showStore,
    showStory,
    chosen,
    edit,
    settled,
    openModal,
  } = await openStore()
  await showStore()
  await page
    .getByRole('radio', { name: 'Alder extendable table, Moss' })
    .check()
  const isMoss = () => expect.poll(chosen).toBe('Alder extendable table Moss')
  await isMoss()

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await settled()
  await modalOf('centra-bundles').getByRole('button', { name: 'Done' }).click()
  await expect.poll(openModal).toBe('')
  await page.setViewportSize({ width: 390, height: 844 })
  await showStory()
  await showStore()
  await isMoss()

  await page.setViewportSize({ width: 1280, height: 800 })
  const modal = await edit('centra-bundles')
  await modal.getByRole('button', { name: 'Reset to Centra’s order' }).click()
  await expect.poll(chosen).toBe('Alder extendable table Oat')
})

describe('what changes its place', () => {
  /** What moved, and from where, since the page opened. */
  const openWithMotion = async (reducedMotion: 'reduce' | 'no-preference') => {
    const opened = await openStore({
      reducedMotion,
      prepare: (page) =>
        page.addInitScript(() => {
          const moved: string[] = []
          Object.assign(window, { moved })
          const { animate } = Element.prototype
          Element.prototype.animate = function (frames, options) {
            if (Array.isArray(frames)) {
              const name = this.querySelector('a')?.textContent
              moved.push(`${name}: ${Object.keys(frames[0] ?? {}).join()}`)
            }
            return animate.call(this, frames, options)
          }
        }),
    })
    const { showStore, edit, partOf, page } = opened
    await showStore()
    const modal = await edit('centra-picker')
    const links = partOf('centra-picker').getByRole('link')
    await modal.getByRole('checkbox', { name: /^Dining room for six/ }).click()
    await expect.poll(() => links.count()).toBe(5)
    await modal
      .getByRole('button', { name: /^Remove Tove stoneware mug/ })
      .click()
    await expect.poll(() => links.count()).toBe(4)
    return page.evaluate(() => (window as unknown as { moved: string[] }).moved)
  }

  test('slides there, and what is new fades in', async () => {
    expect(await openWithMotion('no-preference')).toEqual([
      'Dining room for six: opacity',
      'Lyra reading lamp: transform',
      'Linn cushion cover: transform',
      'Alder dining chair: transform',
      'Dining room for six: transform',
    ])
  })

  test('is there at once with reduced motion', async () => {
    expect(await openWithMotion('reduce')).toEqual([])
  })
})

test('with nothing picked, the store says so and has a button for it', async () => {
  const { fieldOf, showStore, partOf, openModal, focused } = await openStore()
  const remove = fieldOf('centra-picker').getByRole('button', {
    name: /^Remove/,
  })
  for (let left = 4; left > 0; left--) {
    await expect.poll(() => remove.count()).toBe(left)
    await remove.first().click()
  }
  await showStore()
  const part = partOf('centra-picker')
  await part
    .getByText('Nothing is picked, so the store shows nothing here.')
    .waitFor()
  expect(await part.getByRole('heading').count()).toBe(0)
  await part.getByRole('button', { name: 'Pick products' }).click()
  await expect.poll(openModal).toBe('centra-picker')
  await expect.poll(focused).toBe('centra-picker, modal')
})

test('a look without products is only its image', async () => {
  const { edit, showStore, partOf } = await openStore()
  await showStore()
  const modal = await edit('centra-hotspots')
  const remove = modal.getByRole('button', { name: /^Remove / })
  const look = partOf('centra-hotspots')
  for (let left = 4; left > 0; left--) {
    await expect.poll(() => remove.count()).toBe(left)
    await remove.first().click()
  }
  await expect.poll(() => look.getByRole('button').count()).toBe(1)
  expect(await look.getByRole('img').isVisible()).toBe(true)
})

test('a product without a picture has an icon', async () => {
  const { showStore, page } = await openStore()
  await showStore()
  const sand = page.locator('label', {
    has: page.getByRole('radio', { name: 'Alder extendable table, Sand' }),
  })
  expect(await sand.locator('svg').isVisible()).toBe(true)
  expect(await sand.locator('img').count()).toBe(0)
})

test('what a link says is seen from the last item', async () => {
  const { page, showStore, partOf } = await openStore({
    width: 390,
    height: 500,
    hasTouch: true,
    isMobile: true,
  })
  await showStore()
  const picked = partOf('centra-picker')
  const last = picked.getByRole('link').last()
  await last.evaluate((one) => one.scrollIntoView({ block: 'end' }))
  const before = await last.boundingBox()
  await last.tap()
  const said = picked.getByText('In a store, this opens the product.')
  await said.waitFor()
  expect((await said.boundingBox())?.y).toBeGreaterThanOrEqual(0)
  expect(await last.boundingBox()).toEqual(before)
  expect(await page.evaluate(() => scrollX)).toBe(0)
})

test('a link says what it opens in a store, and the page stays', async () => {
  const { page, showStore, partOf, modalOf, edit } = await openStore()
  await showStore()
  const address = page.url()
  const picked = partOf('centra-picker')
  const said = picked.getByRole('status')
  for (const button of ['left', 'middle'] as const) {
    await picked.getByRole('link').first().click({ button })
    await expect
      .poll(() => said.innerText())
      .toBe('In a store, this opens the product.')
    await expect.poll(() => said.innerText()).toBe('')
  }

  await edit('centra-picker')
  const modal = modalOf('centra-picker')
  await modal.getByRole('tab', { name: 'Categories' }).click()
  await modal.getByRole('checkbox').first().click()
  await picked.getByRole('heading', { name: 'Shop by category' }).waitFor()
  await picked.getByRole('link').first().click()
  await expect
    .poll(() => said.innerText())
    .toBe('In a store, this opens the category.')
  expect(page.url()).toBe(address)
  expect(page.context().pages()).toHaveLength(1)
})
