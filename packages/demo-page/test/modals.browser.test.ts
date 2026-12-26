import { describe, expect, test } from 'vitest'
import { openPage } from './open-page.ts'

const PLUGINS = [
  { id: 'centra-bundles', button: /custom orders/ },
  { id: 'centra-picker', button: /^4 products/ },
  { id: 'centra-hotspots', button: 'Edit look' },
]

test('the modal of centra-bundles is open from the start', async () => {
  const { openModal } = await openPage()
  await expect.poll(openModal).toBe('centra-bundles')
})

describe.each([
  { name: 'beside the form', width: 1280, height: 800 },
  { name: 'in one column', width: 390, height: 844 },
])('$name', (size) => {
  test.each(PLUGINS)(
    'a press on the field of $id opens its modal and closes the other one',
    async ({ id, button }) => {
      const { fieldOf, modalOf, openModal, focused } = await openPage(size)
      const field = fieldOf(id).getByRole('button', { name: button })
      if (id === 'centra-bundles') {
        await modalOf(id).getByRole('button', { name: 'Done' }).click()
        await expect.poll(openModal).toBe('')
      }

      await field.click()
      await expect.poll(openModal).toBe(id)
      await expect.poll(focused).toBe(`${id}, modal`)
      // As in a story, something of the modal has it, and not only its page.
      const inside = modalOf(id).locator(':focus')
      await expect.poll(() => inside.count()).toBe(1)
    },
  )

  test.each(PLUGINS)(
    '"Done", Escape and a second press close the modal of $id',
    async ({ id, button }) => {
      const { page, fieldOf, modalOf, openModal, focused } =
        await openPage(size)
      const field = fieldOf(id).getByRole('button', { name: button })
      if (id !== 'centra-bundles') await field.click()

      const closings = [
        () => modalOf(id).getByRole('button', { name: 'Done' }).click(),
        () => page.keyboard.press('Escape'),
        () => field.click(),
      ]
      for (const close of closings) {
        await expect.poll(openModal).toBe(id)
        await close()
        await expect.poll(openModal).toBe('')
        await expect.poll(focused).toBe(`${id}, field`)
        const isFocused = () =>
          field.evaluate((one) => one === document.activeElement)
        await expect.poll(isFocused).toBe(true)
        await field.press('Enter')
      }
    },
  )
})

test('in a computer’s window the modal of centra-bundles has its two panes', async () => {
  const { page } = await openPage({ width: 1280 })
  const modal = page.locator('iframe[title="centra-bundles, modal"]')
  const { width = 0 } = (await modal.boundingBox()) ?? {}
  expect(width).toBeGreaterThanOrEqual(768)
})

test('Escape outside the plugins closes the modal too', async () => {
  const { page, openModal } = await openPage()
  await expect.poll(openModal).toBe('centra-bundles')
  await page.getByRole('link', { name: /GitHub/ }).focus()
  await page.keyboard.press('Escape')
  await expect.poll(openModal).toBe('')
})

test('Escape in a field leaves the modal of another plugin open', async () => {
  const { page, fieldOf, openModal, focused } = await openPage()
  await expect.poll(openModal).toBe('centra-bundles')
  await fieldOf('string-list').getByRole('textbox').first().focus()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  expect(await openModal()).toBe('centra-bundles')
  expect(await focused()).toBe('string-list, field')
})

test('on a phone, the field that is pressed stays in view with its modal', async () => {
  const { page, fieldOf, openModal } = await openPage({
    width: 390,
    height: 844,
    hasTouch: true,
    isMobile: true,
  })
  await fieldOf('centra-picker')
    .getByRole('button', { name: /^4 products/ })
    .tap()
  await expect.poll(openModal).toBe('centra-picker')
  const place = (name: string) =>
    page.locator(`iframe[title="centra-picker, ${name}"]`).boundingBox()
  const bottomOf = async () => {
    const { y = 0, height = 0 } = (await place('modal')) ?? {}
    return y + height
  }
  await expect.poll(bottomOf).toBeLessThanOrEqual(844)
  const { y = 0, height = 0 } = (await place('field')) ?? {}
  expect(y + height).toBeGreaterThan(0)
})
