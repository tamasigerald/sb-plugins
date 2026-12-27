import axe from 'axe-core'
import { toast } from 'ui/lib/toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Field } from '../src/field'
import { Plugin, PluginFrame } from '../src/plugin'
import type { Limits } from '../src/problems'
import type { SavedList } from '../src/saved-texts'
import '../src/style.css'

const TEXTS = [
  'Free returns',
  // It takes several lines, so the rows have different heights.
  'Made in Porto, by hand, from wool that was a jumper once before',
  'Gift wrap',
]
const UNSAVED = 'Not saved until you fix the errors'
/** Storyblok, before it answers. */
const noAnswer = () => new Promise<never>(() => {})
const save = vi.fn<(list: SavedList) => Promise<unknown>>(noAnswer)
const show = (
  texts: string[],
  limits: Limits = {},
  width = 300,
  unsaved: string[] = [],
) =>
  render(
    <div style={{ width }}>
      <Field
        saved={{ texts, unsaved }}
        limits={limits}
        blockSaving
        onSave={save}
      />
    </div>,
  )
const showPlugin = (texts: string[], options = {}) =>
  render(
    <Plugin
      data={{
        content: { format: 1, texts },
        options: { updates: 'off', ...options },
        storyId: 1,
        storyLang: 'default',
      }}
      actions={{
        setContent: noAnswer,
        requestUserContext: vi.fn(),
      }}
    />,
  )
const rows = () => [...document.querySelectorAll('textarea')]
const shown = () => rows().map(({ value }) => value)
const handle = (name: string) =>
  page.getByRole('button', { name: new RegExp(`^Move ${name}`) })

beforeEach(async () => {
  save.mockClear()
  document.documentElement.lang = 'en'
  document.documentElement.classList.add('in-field')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  // The next notices would be shown with the ones of this test.
  toast.dismiss()
  await userEvent.keyboard('{Escape}')
})

describe('ordering', () => {
  const [first = '', second = '', third = ''] = TEXTS
  const send = (method: string, params: object) =>
    cdp().send(method as 'Input.dispatchMouseEvent', params as never)
  const mouse = (type: string, at: object) =>
    send('Input.dispatchMouseEvent', {
      type,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
      ...at,
    })
  const finger = (type: string, ...touchPoints: object[]) =>
    send('Input.dispatchTouchEvent', { type, touchPoints })
  const middleOf = (name: string) => {
    const box = handle(name).element().getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  beforeEach(async () => {
    await show(TEXTS)
    // The drag library adds this one frame after the list.
    await expect.element(handle('Gift')).toHaveAttribute('aria-describedby')
  })

  it.each([
    [
      'the pointer',
      (at: object) => mouse('mousePressed', at),
      (at: object) => mouse('mouseMoved', at),
      (at: object) => mouse('mouseReleased', at),
    ],
    [
      'a finger',
      (at: object) => finger('touchStart', at),
      (at: object) => finger('touchMove', at),
      () => finger('touchEnd'),
    ],
  ])('moves a text with %s', async (_, press, move, release) => {
    const { x, y } = middleOf('Gift')
    const to = middleOf('Free').y - 10
    await press({ x, y })
    for (let step = 1; step <= 10; step++) {
      await move({ x, y: y + ((to - y) * step) / 10 })
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    await expect
      .element(handle('Gift'))
      .toHaveAccessibleName('Move Gift wrap, position 1 of 3')
    expect(save).not.toHaveBeenCalled()
    await release({ x, y: to })
    await vi.waitFor(() => expect(shown()).toEqual([third, first, second]))
    expect(save).toHaveBeenCalledExactlyOnceWith({
      texts: [third, first, second],
      unsaved: [],
    })
  })

  it('moves a text with the keyboard, and keeps the focus on it', async () => {
    ;(handle('Free').element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await expect
      .element(page.getByText('Free returns picked up, position 1 of 3.'))
      .toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await expect
      .element(page.getByText('Now position 2 of 3.'))
      .toBeInTheDocument()
    await userEvent.keyboard(' ')
    await vi.waitFor(() => expect(shown()).toEqual([second, first, third]))
    expect(save).toHaveBeenCalledExactlyOnceWith({
      texts: [second, first, third],
      unsaved: [],
    })
    await expect.element(handle('Free')).toHaveFocus()
  })

  it('selects and edits with the arrows and space inside a text', async () => {
    const [text] = rows()
    text?.focus()
    await userEvent.keyboard('{End} {ArrowLeft}{ArrowDown}')
    expect(shown()[0]).toBe('Free returns ')
    expect(shown().slice(1)).toEqual([second, third])
  })
})

it('takes a new order as a change of a list that was already over a limit', async () => {
  const [first = '', second = '', third = ''] = TEXTS
  const { container } = await show(TEXTS, { maxRows: 2 })
  await expect.element(handle('Free')).toHaveAttribute('aria-describedby')
  ;(handle('Free').element() as HTMLElement).focus()
  await userEvent.keyboard(' ')
  await expect
    .element(page.getByText('Free returns picked up, position 1 of 3.'))
    .toBeInTheDocument()
  await userEvent.keyboard('{ArrowDown}')
  await expect
    .element(page.getByText('Now position 2 of 3.'))
    .toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
  await userEvent.keyboard(' ')
  await vi.waitFor(() => expect(shown()).toEqual([second, first, third]))
  expect(save).toHaveBeenCalledExactlyOnceWith({
    texts: [],
    unsaved: [second, first, third],
  })
  await vi.waitFor(() => expect(container.textContent).toContain(UNSAVED))
})

it('goes back to the new order when the text that was moved gets too long', async () => {
  await render(
    <Field
      saved={{ texts: ['Warranty', 'Gift wrap'], unsaved: [] }}
      limits={{ maxLength: 20 }}
      blockSaving={false}
      onSave={save}
    />,
  )
  rows()[0]?.focus()
  await userEvent.keyboard('{End} for two')
  await expect.element(handle('Warranty')).toHaveAttribute('aria-describedby')
  ;(handle('Warranty').element() as HTMLElement).focus()
  await userEvent.keyboard(' ')
  await expect
    .element(page.getByText('Warranty for two picked up, position 1 of 2.'))
    .toBeInTheDocument()
  await userEvent.keyboard('{ArrowDown}')
  await expect
    .element(page.getByText('Now position 2 of 2.'))
    .toBeInTheDocument()
  await userEvent.keyboard(' ')
  await vi.waitFor(() =>
    expect(shown()).toEqual(['Gift wrap', 'Warranty for two']),
  )
  rows()[1]?.focus()
  await userEvent.keyboard('{End} long years')
  expect(shown()).toEqual(['Gift wrap', 'Warranty for two long years'])
  expect(save).toHaveBeenLastCalledWith({
    texts: ['Gift wrap', 'Warranty for two'],
    unsaved: [],
  })
})

it('says the rows as they are after writing, adding and removing', async () => {
  await show(['Alder', 'Birch'])
  await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
  const move = async (name: string, key: string, from: number, to: number) => {
    await expect.element(handle(name)).toHaveAttribute('aria-describedby')
    ;(handle(name).element() as HTMLElement).focus()
    const total = rows().length
    for (const [pressed, said] of [
      [' ', `${name} picked up, position ${from} of ${total}.`],
      [key, `Now position ${to} of ${total}.`],
      [' ', `Dropped at position ${to} of ${total}.`],
    ] as const) {
      await userEvent.keyboard(pressed)
      await expect.element(page.getByText(said)).toBeInTheDocument()
    }
  }
  rows()[0]?.focus()
  await userEvent.keyboard('{End} wood{Enter}Elm')
  await move('Elm', '{ArrowDown}', 2, 3)
  await vi.waitFor(() =>
    expect(shown()).toEqual(['Alder wood', 'Birch', 'Elm']),
  )
  await page.getByRole('button', { name: 'Remove Birch' }).click()
  await move('Alder wood', '{ArrowDown}', 1, 2)
  await vi.waitFor(() => expect(shown()).toEqual(['Elm', 'Alder wood']))
})

// Storyblok's column is 300 to 450 px wide, with 20 px at each side.
describe.each([260, 300, 410])('in %i px', (width) => {
  const heights = () =>
    rows().map((row) => row.closest('li')?.getBoundingClientRect().height)

  it.each([
    ['too long', { maxLength: 7 }, '5 characters too long'],
    ['one too many', { maxRows: 1 }, 'Only 1 text is allowed'],
  ])('a text that is %s moves nothing', async (_, limits, error) => {
    const texts = ['Alder', 'Free returns', TEXTS[1] ?? '']
    const before = await show(texts, {}, width)
    const expected = heights()
    await before.unmount()
    await show(texts, limits, width)
    await expect.element(page.getByText(error).first()).toBeVisible()
    expect(heights()).toEqual(expected)
  })

  it.each([
    ['with a count', { maxLength: '12', maxRows: '3' }],
    ['without one', { maxLength: '12' }],
  ])(
    'says that it isn’t saved without moving anything, %s',
    async (_, options) => {
      await page.viewport(width, 600)
      const { container } = await showPlugin(['Free returns'], options)
      const add = page.getByRole('button', { name: 'Add a text' }).element()
      const places = () => [
        container.getBoundingClientRect().height,
        page.getByText(/^v\d/).element().getBoundingClientRect().top,
        ...Object.values(add.getBoundingClientRect().toJSON()),
      ]
      const before = places()
      await userEvent.click(rows()[0] as Element)
      await userEvent.keyboard('{End}!')
      const message = page.getByText(UNSAVED, { exact: true })
      await expect.element(message).toBeVisible()
      expect(places()).toEqual(before)
      const box = message.element().getBoundingClientRect()
      expect(box.left).toBeGreaterThan(add.getBoundingClientRect().right)
      expect(box.right).toBeLessThanOrEqual(width)
    },
  )

  it('has room for "Save the list" next to "Add a text"', async () => {
    await page.viewport(width, 600)
    const { container, unmount } = await showPlugin(['Alder'])
    const { height } = container.getBoundingClientRect()
    await unmount()
    const again = await show([], {}, width, ['Alder'])
    const top = (name: string) =>
      page.getByRole('button', { name }).element().getBoundingClientRect()
    expect(top('Save the list').top).toBe(top('Add a text').top)
    expect(top('Save the list').left).toBeGreaterThan(top('Add a text').right)
    expect(top('Save the list').right).toBeLessThanOrEqual(width)
    expect(again.container.getBoundingClientRect().height).toBeLessThan(height)
    const { violations } = await axe.run(again.container)
    expect(violations).toEqual([])
  })

  it('shows every line of a text', async () => {
    await show(TEXTS, {}, width)
    for (const row of rows()) {
      expect(row.scrollHeight).toBeLessThanOrEqual(row.clientHeight)
    }
    const [short = 0, long = 0] = heights()
    expect(long).toBeGreaterThan(short)
  })

  it('has everything in its place before Storyblok answers', async () => {
    await page.viewport(width, 600)
    const places = (container: Element) => ({
      height: container.getBoundingClientRect().height,
      version: page.getByText(/^v\d/).element().getBoundingClientRect().top,
    })
    const frame = await render(<PluginFrame />)
    const before = places(frame.container)
    const row = frame.container.querySelector('.border')
    const { height } = row?.getBoundingClientRect() ?? {}
    await frame.unmount()
    const { container } = await showPlugin([])
    expect(places(container)).toEqual(before)
    const list = document.querySelector('ol')
    expect(list?.getBoundingClientRect().height).toBe(height)
  })
})

it('shows the count in the colour of an error when there are too many', async () => {
  const colourOf = (text: string) =>
    getComputedStyle(page.getByText(text).element()).color
  const full = await show(TEXTS, { maxRows: 3 })
  const usual = colourOf('3 of 3 texts')
  await full.unmount()
  await show(TEXTS, { maxRows: 2 })
  expect(colourOf('3 of 2 texts')).toBe(colourOf('Only 2 texts are allowed'))
  expect(colourOf('3 of 2 texts')).not.toBe(usual)
})

describe('removing with the keyboard', () => {
  const press = async (name: string) => {
    const button = page.getByRole('button', { name })
    ;(button.element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
  }

  it('goes to the row that takes its place, and to the text of the only one', async () => {
    await show(TEXTS)
    await press('Remove Free returns')
    await expect.element(handle('Made')).toHaveFocus()
    await press('Remove Gift wrap')
    expect(document.activeElement).toBe(rows()[0])
  })
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each([
    ['with texts', TEXTS, {}],
    ['empty', [], {}],
    ['with errors', TEXTS, { maxRows: 2, maxLength: 5 }],
  ])('has no problem that axe finds, %s', async (_, texts, limits) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await show(texts, limits)
    const { violations } = await axe.run(container)
    expect(violations).toEqual([])
  })
})

it.each(['light', 'dark'])(
  'has no problem that axe finds while it isn’t saved, in the %s theme',
  async (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await show(['Alder'], { maxLength: 5 })
    await userEvent.click(rows()[0] as Element)
    await userEvent.keyboard('s')
    await expect.element(page.getByText(UNSAVED, { exact: true })).toBeVisible()
    const { violations } = await axe.run(container)
    expect(violations).toEqual([])
  },
)

it('shows the whole outline of the focus on "Add a text"', async () => {
  await showPlugin(TEXTS)
  const add = page.getByRole('button', { name: 'Add a text' }).element()
  await userEvent.click(rows().at(-1) as Element)
  await userEvent.keyboard('{Tab}{Tab}')
  expect(document.activeElement).toBe(add)
  const { outlineStyle, outlineOffset, outlineWidth } = getComputedStyle(add)
  expect(outlineStyle).toBe('solid')
  const outside =
    Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth)
  expect(outside).toBeLessThanOrEqual(0)
})

// The notices have another place from 600 px, as in Storyblok's Sandbox.
it.each([260, 410, 640])(
  'shows one notice at a time, under the button, in %i px',
  async (width) => {
    await page.viewport(width, 600)
    const { container } = await showPlugin([...TEXTS, 'Gift card'])
    // Storyblok makes the plugin's frame as high as its content.
    await page.viewport(width, Math.ceil(container.clientHeight))
    for (const name of [/^Remove Made/, /^Remove Free/, /^Remove Gift wrap/]) {
      await page.getByRole('button', { name }).click()
    }
    await expect.element(page.getByText('“Gift wrap” removed')).toBeVisible()
    expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(3)
    // The ones behind can't be seen or reached, so this finds only one.
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect.element(undo).toBeVisible()
    await page.viewport(width, Math.ceil(container.clientHeight))
    const add = page.getByRole('button', { name: 'Add a text' }).element()
    const notice = undo.element().closest('li')
    expect(notice?.textContent).toContain('“Gift wrap” removed')
    // It comes from below, so it is measured once it has stopped.
    await vi.waitFor(() => {
      expect(notice).toHaveAttribute('data-mounted', 'true')
      expect(notice?.getAnimations()).toEqual([])
    })
    expect(notice?.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      add.getBoundingClientRect().bottom,
    )
    const { x, y, width: w, height: h } = add.getBoundingClientRect()
    for (const at of [y + 1, y + h / 2, y + h - 1]) {
      expect(add.contains(document.elementFromPoint(x + w / 2, at))).toBe(true)
    }

    await undo.click()
    await expect.element(page.getByText('“Free returns” removed')).toBeVisible()
  },
)

describe('pasting', () => {
  /** Through the clipboard, as an editor does. */
  const paste = async (text: string, into: number, from: number, to = from) => {
    const source = document.createElement('textarea')
    source.value = text
    document.body.append(source)
    source.select()
    await userEvent.copy()
    source.remove()
    const row = rows()[into]
    row?.focus()
    row?.setSelectionRange(from, to)
    await userEvent.paste()
  }
  const undoKey = () => userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}')

  it.each([
    ['one line', ' new', 'Alder new'],
    ['one line and its line breaks', ' new\n\n', 'Alder new'],
    ['a space', ' ', 'Alder '],
  ])('leaves %s to the browser’s own undo', async (_, text, expected) => {
    await showPlugin(['Alder', 'Birch'])
    await paste(text, 0, 5)
    expect(shown()).toEqual([expected, 'Birch'])
    await undoKey()
    expect(shown()).toEqual(['Alder', 'Birch'])
    expect(page.getByText('Undo').query()).toBeNull()
  })

  it.each(['\r\n', '\r'])(
    'knows the line break %j of another system',
    async (lineBreak) => {
      await showPlugin(['Alder', 'Birch'])
      const row = rows()[0]
      row?.focus()
      row?.setSelectionRange(5, 5)
      // A textarea would copy it as \n.
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', ` new${lineBreak}`)
      const isLeft = row?.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      )
      expect(isLeft).toBe(false)
      expect(shown()).toEqual(['Alder new', 'Birch'])
      await undoKey()
      expect(shown()).toEqual(['Alder', 'Birch'])
    },
  )

  it('makes a row for one line after the text, and has a notice', async () => {
    await showPlugin(['Alder', 'Birch'])
    await paste('\nnew', 0, 5)
    expect(shown()).toEqual(['Alder', 'new', 'Birch'])
    await expect.element(page.getByText('1 text added')).toBeVisible()
  })

  it.each([
    ['nothing selected', 6, 'Alders'],
    ['a selection', 2, 'Al'],
  ])(
    'leaves line breaks alone to the browser’s own undo, with %s',
    async (_, from, expected) => {
      await showPlugin(['Alder', 'Birch'])
      rows()[0]?.focus()
      rows()[0]?.setSelectionRange(5, 5)
      await userEvent.keyboard('s')
      await paste('\n\n', 0, from, 6)
      expect(shown()).toEqual([expected, 'Birch'])
      await undoKey()
      expect(shown()[0]).toBe(from === 6 ? 'Alder' : 'Alders')
    },
  )

  it.each([
    [
      'keeps a new order of the other texts',
      { name: 'Elm', key: '{ArrowUp}', from: 4, to: 3 },
      ['AlX', 'Yder', 'Elm', 'Birch'],
      ['Alder', 'Elm', 'Birch'],
    ],
    [
      'takes a pasted text away from where it was moved',
      { name: 'Yder', key: '{ArrowDown}', from: 2, to: 3 },
      ['AlX', 'Birch', 'Yder', 'Elm'],
      ['Alder', 'Birch', 'Elm'],
    ],
  ])('%s', async (_, { name, key, from, to }, moved, undone) => {
    await showPlugin(['Alder', 'Birch', 'Elm'])
    await paste('X\nY', 0, 2)
    await expect.element(handle(name)).toHaveAttribute('aria-describedby')
    ;(handle(name).element() as HTMLElement).focus()
    for (const [pressed, said] of [
      [' ', `${name} picked up, position ${from} of 4.`],
      [key, `Now position ${to} of 4.`],
      [' ', `Dropped at position ${to} of 4.`],
    ] as const) {
      await userEvent.keyboard(pressed)
      await expect.element(page.getByText(said)).toBeInTheDocument()
    }
    await vi.waitFor(() => expect(shown()).toEqual(moved))
    await expect.element(handle(name)).toHaveFocus()
    await page.getByRole('button', { name: 'Undo' }).click()
    expect(shown()).toEqual(undone)
    // Where it was before the notice, or else the text that was pasted into.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        name === 'Elm' ? handle('Elm').element() : rows()[0],
      ),
    )
  })

  it.each([
    ['the pointer', () => page.getByRole('button', { name: 'Undo' }).click()],
    [
      'the keyboard',
      async () => {
        const undo = page.getByRole('button', { name: 'Undo' })
        ;(undo.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
      },
    ],
  ])('goes to the text that was pasted into, with %s', async (_, press) => {
    await showPlugin(['Alder', 'Birch'])
    await paste('X\nY', 0, 2)
    await expect.element(page.getByText('1 text added')).toBeVisible()
    expect(document.activeElement).toBe(rows()[1])
    await press()
    expect(shown()).toEqual(['Alder', 'Birch'])
    expect(document.activeElement).toBe(rows()[0])
    await expect.element(page.getByText('1 text added')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(rows()[0])
  })

  it.each([
    ['the handle of the only text', ['Alder'], 2, 'Move AlX'],
    ['the handle of an empty field', [], 0, 'Move X'],
    ['“Remove” of an empty field', [], 0, 'Remove X'],
  ])(
    'goes to the text that was pasted into from %s, which the undo disables',
    async (_, texts, at, name) => {
      await showPlugin(texts)
      await paste('X\nY', 0, at)
      await expect.element(page.getByText(/texts? added/)).toBeVisible()
      const button = page.getByRole('button', { name: new RegExp(`^${name}`) })
      const before = button.element() as HTMLButtonElement
      before.focus()
      expect(document.activeElement).toBe(before)
      await page.getByRole('button', { name: 'Undo' }).click()
      expect(shown()).toEqual(texts.length > 0 ? texts : [''])
      expect(before.isConnected && before.disabled).toBe(true)
      await expect
        .element(page.getByText(/texts? added/))
        .not.toBeInTheDocument()
      expect(document.activeElement).toBe(rows()[0])
    },
  )
})
