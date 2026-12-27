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

test('Escape outside the plugins closes the modal too, and no other key does', async () => {
  const { page, openModal } = await openPage()
  await expect.poll(openModal).toBe('centra-bundles')
  await page.getByRole('link', { name: /GitHub/ }).focus()
  await page.keyboard.press('a')
  expect(await openModal()).toBe('centra-bundles')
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

test('closing gives the focus to what opened the modal, not to what was pressed later', async () => {
  const { page, fieldOf, openModal } = await openPage()
  const field = fieldOf('centra-picker')
  const opener = field.getByRole('button', { name: /^4 products/ })
  await opener.click()
  await expect.poll(openModal).toBe('centra-picker')
  // The buttons that the plugins have there go away when they are pressed.
  await field.locator('body').evaluate((body) => {
    const button = document.createElement('button')
    button.textContent = 'Another'
    button.style.cssText = 'position: fixed; inset: 0 auto auto 0'
    body.append(button)
  })
  await field.getByRole('button', { name: 'Another' }).click()
  await page.keyboard.press('Escape')
  await expect.poll(openModal).toBe('')
  const isFocused = () =>
    opener.evaluate((one) => one === document.activeElement)
  await expect.poll(isFocused).toBe(true)
})

test('a press beside the form doesn’t scroll the page, also in a low window', async () => {
  const { page, fieldOf, openModal, settled } = await openPage({ height: 450 })
  await settled()
  const button = fieldOf('centra-picker').getByRole('button', {
    name: /^4 products/,
  })
  await button.evaluate((one) => (one as HTMLElement).click())
  await expect.poll(openModal).toBe('centra-picker')
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

describe('in one column', () => {
  const openPicker = async (height: number) => {
    const opened = await openPage({ width: 390, height })
    const { page, fieldOf, openModal, settled } = opened
    await settled()
    // Safari doesn't keep in place what is under something that closes.
    await page.addStyleTag({ content: 'html { overflow-anchor: none }' })
    const field = page.locator('.field[data-plugin="centra-picker"]')
    const top = () => field.evaluate((one) => one.getBoundingClientRect().top)
    await field.evaluate((one) =>
      scrollBy(0, one.getBoundingClientRect().top - 100),
    )
    expect(await top()).toBeCloseTo(100, 0)
    await fieldOf('centra-picker')
      .getByRole('button', { name: /^4 products/ })
      .click()
    await expect.poll(openModal).toBe('centra-picker')
    return { ...opened, top }
  }

  test('the field that is pressed doesn’t move when the modal over it closes', async () => {
    // High enough for the field and its modal.
    const { top } = await openPicker(1200)
    expect(await top()).toBeCloseTo(100, 0)
  })

  test('closing the modal shows its field again', async () => {
    const { page, openModal, top } = await openPicker(844)
    await page
      .locator('.modal[data-plugin="centra-picker"]')
      .evaluate((one) => scrollBy(0, one.getBoundingClientRect().top))
    expect(await top()).toBeLessThan(0)
    await page.keyboard.press('Escape')
    await expect.poll(openModal).toBe('')
    await expect.poll(top).toBeGreaterThanOrEqual(0)
  })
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
