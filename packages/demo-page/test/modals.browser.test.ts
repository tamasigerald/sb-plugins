import { describe, expect, test } from 'vitest'
import { openPage } from './open-page.ts'

const PLUGINS = [
  { id: 'centra-bundles', button: /custom orders/ },
  { id: 'centra-picker', button: /^4 products/ },
  { id: 'centra-hotspots', button: 'Edit look' },
]

const EMPTY_PLACE = 'Press a field to open it here.'

test('beside the form, the modal of centra-bundles is open from the start', async () => {
  const { page, modalOf, openModal } = await openPage()
  await expect.poll(openModal).toBe('centra-bundles')
  expect(await page.getByText(EMPTY_PLACE).isVisible()).toBe(false)
  // Its first bundle shows what the plugin does.
  const reset = modalOf('centra-bundles').getByRole('button', {
    name: 'Reset to Centra’s order',
  })
  await expect.poll(() => reset.isEnabled()).toBe(true)
})

test.each([
  { name: 'with the page’s script', isBlocked: false },
  { name: 'before the page’s script', isBlocked: true },
])(
  'in one column, no modal is open at the start, $name',
  async ({ isBlocked }) => {
    const { page, openModal, settled } = await openPage({
      width: 390,
      height: 844,
      prepare: async (page) => {
        if (isBlocked)
          await page.route('**/assets/*.js', (route) => route.abort())
      },
    })
    if (!isBlocked) await settled()
    expect(await page.locator('[data-open]').count()).toBe(0)
    expect(await openModal()).toBe('')
    expect(await page.getByText(EMPTY_PLACE).isVisible()).toBe(false)
  },
)

test('the place of the modal keeps its size when nothing is open, and says what to do', async () => {
  const { page, modalOf, openModal, settled } = await openPage()
  await settled()
  const place = page.locator('.beside')
  const before = await place.boundingBox()
  await modalOf('centra-bundles').getByRole('button', { name: 'Done' }).click()
  await expect.poll(openModal).toBe('')
  expect(await page.getByText(EMPTY_PLACE).isVisible()).toBe(true)
  expect(await place.boundingBox()).toEqual(before)
})

test('after closing, only the keyboard sees where the focus is', async () => {
  const { fieldOf, modalOf, openModal, settled } = await openPage()
  await settled()
  const field = fieldOf('centra-bundles').getByRole('button')
  const done = modalOf('centra-bundles').getByRole('button', { name: 'Done' })
  const focus = () =>
    field.evaluate((one) => ({
      isThere: one === document.activeElement,
      isSeen: one.matches(':focus-visible'),
    }))

  await done.click()
  await expect.poll(openModal).toBe('')
  await expect.poll(focus).toEqual({ isThere: true, isSeen: false })
  await field.press('Enter')
  await expect.poll(openModal).toBe('centra-bundles')
  await done.press('Enter')
  await expect.poll(openModal).toBe('')
  await expect.poll(focus).toEqual({ isThere: true, isSeen: true })
})

test('the place of the modal says nothing before the first one arrives', async () => {
  const { page } = await openPage({
    prepare: (page) => page.route('**/assets/*.js', (route) => route.abort()),
  })
  await page.locator('.beside').waitFor()
  expect(await page.getByText(EMPTY_PLACE).isVisible()).toBe(false)
})

test('with nothing open, the page says so when it gets wide enough', async () => {
  const { page, settled } = await openPage({ width: 390 })
  await settled()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByText(EMPTY_PLACE).waitFor()
})

describe.each([
  { name: 'beside the form', width: 1280, height: 800 },
  { name: 'in one column', width: 390, height: 844 },
])('$name', (size) => {
  test.each(PLUGINS)(
    'a press on the field of $id opens its modal and closes the other one',
    async ({ id, button }) => {
      const { fieldOf, modalOf, openModal, focused, settled } =
        await openPage(size)
      await settled()
      const field = fieldOf(id).getByRole('button', { name: button })
      if ((await openModal()) === id) {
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
      const { page, fieldOf, modalOf, openModal, focused, settled } =
        await openPage(size)
      await settled()
      const field = fieldOf(id).getByRole('button', { name: button })
      if ((await openModal()) !== id) await field.click()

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

// The second is a window of 1280 px whose scrollbar takes 17 px, as on Windows.
// Chrome hides it here.
test.each([1280, 1263])(
  'the modal of centra-bundles has its two panes in a page of %i px',
  async (width) => {
    const { page } = await openPage({ width })
    const modal = page.locator('iframe[title="centra-bundles, modal"]')
    const box = await modal.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(768)
  },
)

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

test.each(PLUGINS)(
  'closing the modal of $id gives the focus to what opens it, also after the theme changes',
  async ({ id, button }) => {
    const { page, fieldOf, modalOf, openModal, settled } = await openPage()
    await settled()
    const opener = fieldOf(id).getByRole('button', { name: button })
    if (id !== 'centra-bundles') await opener.click()
    await expect.poll(openModal).toBe(id)
    await page.emulateMedia({ colorScheme: 'dark' })
    await fieldOf(id).locator('html.dark').waitFor()
    await settled()

    await modalOf(id).getByRole('button', { name: 'Done' }).click()
    await expect.poll(openModal).toBe('')
    const isFocused = () =>
      opener.evaluate((one) => one === document.activeElement)
    await expect.poll(isFocused).toBe(true)
  },
)

test('closing the modal of centra-hotspots gives the focus to what its field asks, or to "Edit look" after the answer', async () => {
  const { page, fieldOf, openModal } = await openPage()
  const field = fieldOf('centra-hotspots')
  const opener = field.getByRole('button', { name: 'Edit look' })
  const cancel = field.getByRole('button', { name: 'Cancel' })
  for (const { answer, focused } of [
    { answer: undefined, focused: cancel },
    { answer: 'Keep points', focused: opener },
  ]) {
    await opener.click()
    await expect.poll(openModal).toBe('centra-hotspots')
    await field.getByRole('button', { name: 'Change image' }).click()
    await cancel.waitFor()
    if (answer) await field.getByRole('button', { name: answer }).click()
    // Escape in the question only cancels it.
    await page.getByRole('link', { name: /GitHub/ }).focus()
    await page.keyboard.press('Escape')
    await expect.poll(openModal).toBe('')
    const isFocused = () =>
      focused.evaluate((one) => one === document.activeElement)
    await expect.poll(isFocused).toBe(true)
    if (!answer) await cancel.click()
  }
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
    // The one over it, which closes.
    await fieldOf('centra-bundles').getByRole('button').click()
    await expect.poll(openModal).toBe('centra-bundles')
    // Safari doesn't keep in place what is under something that closes.
    await page.addStyleTag({ content: 'html { overflow-anchor: none }' })
    const field = page.locator('.field[data-plugin="centra-picker"]')
    const top = () => field.evaluate((one) => one.getBoundingClientRect().top)
    const heightOfField = () =>
      field.evaluate((one) => one.getBoundingClientRect().height)
    const showField = async () => {
      await field.evaluate((one) =>
        scrollBy(0, one.getBoundingClientRect().top - 100),
      )
      expect(await top()).toBeCloseTo(100, 0)
    }
    await showField()
    await fieldOf('centra-picker')
      .getByRole('button', { name: /^4 products/ })
      .click()
    await expect.poll(openModal).toBe('centra-picker')
    return { ...opened, top, heightOfField, showField }
  }

  test('the field that is pressed doesn’t move when the modal over it closes', async () => {
    // High enough for the field and its modal.
    const { top } = await openPicker(1200)
    expect(await top()).toBeCloseTo(100, 0)
  })

  const pickOneMore = async ({
    fieldOf,
    modalOf,
  }: Awaited<ReturnType<typeof openPicker>>) => {
    await modalOf('centra-picker')
      .getByRole('checkbox', { name: /^Dining room for six/ })
      .click()
    await fieldOf('centra-picker').getByText('5 products').waitFor()
  }

  test.each([844, 1200])(
    'the modal doesn’t move when what is picked in it makes its field higher or lower, in a window %i px high',
    async (height) => {
      const opened = await openPicker(height)
      const { page, modalOf, heightOfField } = opened
      const topOfModal = () =>
        page
          .locator('.modal[data-plugin="centra-picker"]')
          .evaluate((one) => one.getBoundingClientRect().top)
      const top = await topOfModal()
      const high = await heightOfField()

      await pickOneMore(opened)
      await expect.poll(heightOfField).toBeGreaterThan(high)
      expect(await topOfModal()).toBeCloseTo(top, 0)

      // A selection has one type, so this one is empty.
      await modalOf('centra-picker')
        .getByRole('tab', { name: 'Categories' })
        .click()
      await expect.poll(heightOfField).toBeLessThan(high)
      expect(await topOfModal()).toBeCloseTo(top, 0)
    },
  )

  test('the field doesn’t move when a row is removed in it', async () => {
    const opened = await openPicker(844)
    const { fieldOf, top, heightOfField, showField } = opened
    await pickOneMore(opened)
    await showField()
    const high = await heightOfField()
    await fieldOf('centra-picker')
      .getByRole('button', { name: /^Remove/ })
      .first()
      .click()
    await expect.poll(heightOfField).toBeLessThan(high)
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
