import type { Page } from 'playwright'
import { describe, expect, test } from 'vitest'
import { COMPUTER, openStore, PHONE, SIZES } from './open-store.ts'

type Options = NonNullable<Parameters<typeof openStore>[0]>

/** The page as a visitor finds it, with what the card and its tasks need. */
const openTasks = async (options: Options = {}) => {
  const opened = await openStore({ isAsOpened: true, ...options })
  const { page, modalOf } = opened
  const card = page.getByRole('region', { name: 'What each plugin solves' })
  const bundles = modalOf('centra-bundles')
  const picker = modalOf('centra-picker')
  const hotspots = modalOf('centra-hotspots')
  const clay = bundles.getByRole('textbox', {
    name: 'Position of Alder extendable table, Clay',
  })
  const lamp = picker.getByRole('button', { name: /^Remove Lyra reading lamp/ })
  const breakfast = picker.getByRole('checkbox', { name: /^Breakfast for two/ })
  const image = hotspots.getByRole('application')
  return {
    ...opened,
    card,
    clay,
    lamp,
    breakfast,
    image,
    press: (name: string | RegExp) =>
      card.getByRole('button', { name }).click(),
    /** What the page says, also while the sheet is over the card. */
    says: (text: string) =>
      expect
        .poll(() => page.locator('.heard').textContent(), { timeout: 5000 })
        .toBe(text),
    /** The row or the button that is marked in a modal. */
    marked: (id: string) =>
      expect.poll(() =>
        modalOf(id)
          .locator('[style*="outline-offset"]')
          .evaluateAll((all) => all.map((one) => one.ariaLabel)),
      ),
    markOf: (id: string) =>
      expect.poll(() =>
        page
          .locator(`#part-${id} [data-mark]`)
          .evaluateAll((all) =>
            all.map((one) => (one as HTMLElement).dataset.mark),
          ),
      ),
    order: async (place: string) => {
      await clay.fill(place)
      await clay.press('Enter')
    },
    pick: async () => {
      await lamp.click()
      await breakfast.click()
    },
    place: async (x = 0.24, y = 0.6, product = /^Alder dining chair/) => {
      const { width = 0, height = 0 } = (await image.boundingBox()) ?? {}
      await image.click({ position: { x: width * x, y: height * y } })
      await hotspots.getByRole('checkbox', { name: product }).click()
    },
  }
}

const isWide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > innerWidth)

describe.each(SIZES)('$name', ({ size }) => {
  test('the three tasks go from "Try it" to the end', async () => {
    const opened = await openTasks(size)
    const { page, card, press, says, marked, markOf, clay, openModal } = opened
    const seen = card.locator('.says')
    expect(await seen.innerText()).toMatch(
      /^Shoppers see the Ink table first\./,
    )
    // Nothing is said before a visitor starts.
    expect(await page.locator('.heard').textContent()).toBe('')

    await press('Try it')
    await says('Shoppers see the Ink table first. Drag Clay to first place.')
    await marked('centra-bundles').toEqual([
      expect.stringMatching(/^Move Alder extendable table, Clay/),
    ])
    await opened.order('1')
    await says('Shoppers now see Clay first. Nothing changed in Centra.')
    await markOf('centra-bundles').toEqual(['Now first'])
    expect(await opened.variants()).toEqual([
      'Clay',
      'Ink',
      'Oat',
      'Moss',
      'Sand',
    ])
    // The modal is over the store only on a phone, where it goes away.
    if (size.width < 1041) await expect.poll(openModal).toBe('')
    else expect(await clay.isVisible()).toBe(true)
    expect(await isWide(page)).toBe(false)

    await press('Next')
    await says('Shoppers can’t buy the lamp. It is sold out. Take it out.')
    await marked('centra-picker').toEqual([
      expect.stringMatching(/^Remove Lyra reading lamp/),
    ])
    await opened.lamp.click()
    await says('The favourites are one short. Now tick “Breakfast for two”.')
    await marked('centra-picker').toHaveLength(1)
    await opened.breakfast.click()
    await says('Shoppers can buy every favourite. None of them is sold out.')
    await markOf('centra-picker').toEqual(['Just added'])
    expect(await isWide(page)).toBe(false)

    await press('Next')
    await says(
      'The photo doesn’t sell the chair. Press the chair, and choose it.',
    )
    await marked('centra-hotspots').toHaveLength(1)
    await opened.place()
    await says(
      'The photo now sells the chair. Shoppers press its point to buy it.',
    )
    await markOf('centra-hotspots').toEqual(['Just added'])
    expect(await isWide(page)).toBe(false)

    await press('Finish')
    await says(
      'An editor did all of it alone. In your space, the story keeps it and your store reads it.',
    )
    expect(await openModal()).toBe('')
    expect(await card.getByRole('listitem').allInnerTexts()).toHaveLength(3)
    await card.getByText('Data in the story').last().click()
    const data = card.getByRole('group', {
      name: 'Data of centra-hotspots in the story',
    })
    expect(await data.innerText()).toContain('4107')
    expect(await isWide(page)).toBe(false)
  })

  test('without the store, the tasks can be done', async () => {
    const opened = await openTasks({
      ...size,
      prepare: (page) =>
        page.route('**/assets/start-*.js', (route) => route.abort()),
    })
    const { press, says } = opened
    await press('Try it')
    await opened.order('1')
    await says('Shoppers now see Clay first. Nothing changed in Centra.')
    await press('Next')
    await opened.pick()
    await says('Shoppers can buy every favourite. None of them is sold out.')
    await press('Next')
    await opened.place()
    await says(
      'The photo now sells the chair. Shoppers press its point to buy it.',
    )
  })

  test('"Before" shows the old store, and the story stays', async () => {
    const { page, press, order, says, variants, markOf, modalOf } =
      await openTasks(size)
    await press('Try it')
    await order('1')
    await press('Before')
    await says(
      'Shoppers saw the Ink table first. This is the store before the change.',
    )
    await expect.poll(variants).toEqual(['Ink', 'Clay', 'Oat', 'Moss', 'Sand'])
    await markOf('centra-bundles').toEqual(['Before'])
    const data = page.locator('.data').first()
    expect(await data.locator('pre').textContent()).toMatch(/4201[\s\S]*4203/)
    expect(
      await modalOf('centra-bundles')
        .locator('[aria-label^="Position of Alder extendable table, Clay"]')
        .inputValue(),
    ).toBe('1')
    await press('After')
    await expect.poll(async () => (await variants())[0]).toBe('Clay')
  })
})

describe('when the visitor does something else', () => {
  test('Clay in another place is said, and "Open the editor" goes on', async () => {
    for (const { size } of SIZES) {
      const { press, order, says, card, modalOf, openModal } =
        await openTasks(size)
      await press('Try it')
      await order('3')
      await says(
        'Shoppers see the Ink table first. Clay is third. Drag it to first.',
      )
      await modalOf('centra-bundles')
        .getByRole('button', { name: 'Done' })
        .click()
      await expect.poll(openModal).toBe('')
      await card.getByRole('button', { name: 'Open the editor' }).click()
      await expect.poll(openModal).toBe('centra-bundles')
      await order('1')
      await says('Shoppers now see Clay first. Nothing changed in Centra.')
    }
  })

  test('the lamp and the bundle can be in any order, and "Undo" goes back', async () => {
    const { press, breakfast, lamp, says, modalOf } = await openTasks()
    await press(/Pick/)
    await breakfast.click()
    await says('Shoppers can’t buy the lamp. Now take out the lamp.')
    await lamp.click()
    await says('Shoppers can buy every favourite. None of them is sold out.')
    await modalOf('centra-picker').getByRole('button', { name: 'Undo' }).click()
    await says('Shoppers can’t buy the lamp. Now take out the lamp.')
  })

  test('another type of selection is said, and so is an empty one', async () => {
    const { press, lamp, says, marked, modalOf, page } = await openTasks()
    const modal = modalOf('centra-picker')
    await press(/Pick/)
    await lamp.waitFor()
    await modal.getByRole('tab', { name: 'Brands' }).click()
    await says(
      'The favourites are empty. In “Products”, tick “Breakfast for two”.',
    )
    await marked('centra-picker').toHaveLength(1)
    await modal.getByRole('tab', { name: 'Products' }).click()
    await marked('centra-picker').toEqual([null])
    await page
      .getByText('Nothing is picked, so the store shows nothing here.')
      .waitFor()
  })

  test('another product on the image is said', async () => {
    const { press, place, says } = await openTasks()
    await press(/Place/)
    await place(0.5, 0.2, /^Kupol table lamp/)
    await says('The photo doesn’t sell the chair. Now press the chair.')
  })

  test('a bundle without an order has another problem', async () => {
    const { card, modalOf } = await openTasks()
    await modalOf('centra-bundles')
      .getByRole('button', { name: 'Reset to Centra’s order' })
      .click()
    await card.getByText('Shoppers don’t see Clay first.').waitFor()
  })
})

test('what is done without the card counts, and "Next" and "Finish" follow the order', async () => {
  const opened = await openTasks()
  const { card, press, says, edit } = opened
  await opened.order('1')
  await says('Shoppers now see Clay first. Nothing changed in Centra.')
  await edit('centra-hotspots')
  await opened.place()
  await card.getByRole('button', { name: /Place ?, done/ }).waitFor()
  // The second is the only one left.
  await press('Next')
  await says('Shoppers can’t buy the lamp. It is sold out. Take it out.')
  await opened.pick()
  await press('Finish')
  await says(
    'An editor did all of it alone. In your space, the story keeps it and your store reads it.',
  )
})

test('a change while "Before" is pressed goes back to "After"', async () => {
  const { press, order, says, card, variants, modalOf } = await openTasks()
  await press('Try it')
  await order('1')
  await press('Before')
  await modalOf('centra-bundles')
    .getByRole('textbox', { name: /^Position of Alder extendable table, Oat/ })
    .fill('2')
  await modalOf('centra-bundles')
    .getByRole('textbox', { name: /^Position of Alder extendable table, Oat/ })
    .press('Enter')
  await says('Shoppers now see Clay first. Nothing changed in Centra.')
  const after = card.getByRole('button', { name: 'After' })
  expect(await after.getAttribute('aria-pressed')).toBe('true')
  await expect
    .poll(async () => (await variants()).slice(0, 2))
    .toEqual(['Clay', 'Oat'])
})

test('a plugin that doesn’t load leaves the other tasks', async () => {
  const { page, press, says, pick } = await openTasksWithout()
  await press('Try it')
  await page.locator('.beside').getByText('This plugin didn’t load.').waitFor()
  await press(/Pick/)
  await pick()
  await says('Shoppers can buy every favourite. None of them is sold out.')
})

// One plugin is missing, so not all of them can be waited for.
const openTasksWithout = () =>
  openTasks({
    prepare: (page) =>
      page.route('**/plugins/centra-bundles.js', (route) => route.abort()),
    isWhole: false,
  })

test('the task goes on in another theme and with other columns', async () => {
  const { page, press, order, says, marked, settled, openModal } =
    await openTasks()
  await press('Try it')
  await order('3')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await settled()
  await marked('centra-bundles').toHaveLength(1)
  await page.setViewportSize({ width: PHONE.width, height: PHONE.height })
  await settled()
  await expect.poll(openModal).toBe('centra-bundles')
  await marked('centra-bundles').toHaveLength(1)
  await order('1')
  await says('Shoppers now see Clay first. Nothing changed in Centra.')
  await page.setViewportSize(COMPUTER)
  await says('Shoppers now see Clay first. Nothing changed in Centra.')
})
