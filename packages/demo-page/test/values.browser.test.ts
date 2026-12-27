import { expect, test } from 'vitest'
import { openPage } from './open-page.ts'

test('a change in the modal of centra-bundles is seen in its field', async () => {
  const { fieldOf, modalOf } = await openPage()
  const field = fieldOf('centra-bundles').getByRole('button')
  await expect.poll(() => field.innerText()).toContain('3 custom orders')

  const modal = modalOf('centra-bundles')
  await modal.getByRole('button', { name: /^Breakfast for two/ }).click()
  await modal.getByRole('button', { name: 'Reset to Centra’s order' }).click()

  await expect.poll(() => field.innerText()).toContain('2 custom orders')
})

test('a change in the field of centra-bundles is seen in its modal', async () => {
  const { page, modalOf } = await openPage()
  const marks = modalOf('centra-bundles').getByText('Custom order', {
    exact: true,
  })
  await expect.poll(() => marks.count()).toBeGreaterThan(1)

  // Its field is only a button, so this is the message of one that changes it.
  await page
    .frame({ url: /plugin=centra-bundles&place=field/ })
    ?.evaluate(() => {
      window.parent.postMessage(
        {
          action: 'plugin-changed',
          event: 'update',
          uid: 'centra-bundles/field',
          model: { format: 1, bundles: [] },
        },
        'https://app.storyblok.com',
      )
    })

  await expect.poll(() => marks.count()).toBe(0)
})

test('centra-picker has one value in its field and in its modal', async () => {
  const { fieldOf, modalOf } = await openPage()
  const field = fieldOf('centra-picker')
  const modal = modalOf('centra-picker')
  const open = field.getByRole('button', { name: /^4 products/ })
  await open.click()

  await modal
    .getByRole('button', { name: /^Remove Tove stoneware mug/ })
    .click()
  await field.getByRole('button', { name: /^3 products/ }).waitFor()

  await field.getByRole('button', { name: /^Remove Lyra reading lamp/ }).click()
  await modal.getByText('2 products', { exact: true }).waitFor()
})

test('centra-picker shows its four types', async () => {
  const { fieldOf, modalOf } = await openPage()
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^4 products/ })
    .click()
  const tabs = modalOf('centra-picker').getByRole('tab')
  await expect
    .poll(() => tabs.allInnerTexts())
    .toEqual(['Products', 'Categories', 'Brands', 'Collections'])
})

test('centra-hotspots has one value in its field and in its modal', async () => {
  const { fieldOf, modalOf } = await openPage()
  const field = fieldOf('centra-hotspots')
  const modal = modalOf('centra-hotspots')
  await field.getByText('4 products, 1 unplaced').waitFor()
  await field.getByRole('button', { name: 'Edit look' }).click()

  await modal
    .getByRole('button', { name: /^Remove Alder dining chair/ })
    .click()
  await field.getByText('3 products', { exact: true }).waitFor()

  await field.getByRole('button', { name: 'Change image' }).click()
  await field.getByRole('button', { name: 'Remove points' }).click()
  await modal.getByText('No points yet').waitFor()
})

test('"Change image" gives the other image, and asks about the points', async () => {
  const { fieldOf } = await openPage()
  const field = fieldOf('centra-hotspots')
  const change = async (answer: string) => {
    await field.getByRole('button', { name: 'Change image' }).click()
    await field.getByText('Keep the 2 points?').waitFor()
    const name = await field.getByRole('img').getAttribute('alt')
    await field.getByRole('button', { name: answer }).click()
    return name
  }

  expect(await change('Cancel')).toBe('New image, evening.svg')
  expect(await change('Keep points')).toBe('New image, evening.svg')
  expect(await change('Keep points')).toBe('New image, morning.svg')
  expect(await change('Keep points')).toBe('New image, evening.svg')
})

test('a text of string-list can be removed', async () => {
  const { fieldOf } = await openPage()
  const field = fieldOf('string-list')
  await field
    .getByRole('button', { name: /^Remove/ })
    .first()
    .click()
  await expect.poll(() => field.getByRole('textbox').count()).toBe(3)
})

test('the values stay in another theme and in one column', async () => {
  const { page, fieldOf, modalOf, openModal, focused } = await openPage()
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^Remove Tove stoneware mug/ })
    .click()
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^3 products/ })
    .click()
  await expect.poll(focused).toBe('centra-picker, modal')

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await fieldOf('centra-picker').locator('html.dark').waitFor()
  // The open modal, and one that is closed.
  for (const plugin of ['centra-picker', 'centra-hotspots']) {
    const html = modalOf(plugin).locator('html.dark')
    await html.waitFor({ state: 'attached' })
  }
  await fieldOf('centra-picker').getByText('3 products').waitFor()

  await page.setViewportSize({ width: 390, height: 844 })
  await modalOf('centra-picker')
    .getByRole('button', { name: /3 picked/ })
    .waitFor()
  await expect.poll(focused).toBe('centra-picker, modal')
  await fieldOf('centra-picker').getByText('3 products').waitFor()
  expect(await openModal()).toBe('centra-picker')

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.beside iframe[title="centra-picker, modal"]').waitFor()
  await expect.poll(focused).toBe('centra-picker, modal')
})
