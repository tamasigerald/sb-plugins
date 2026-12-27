import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { version } from '../package.json'
import { App } from '../src/app'
import { openStory, type Story } from './storyblok'

const TEXTS = ['Free returns', 'Made in Porto', 'Two-year warranty']
const saveOf = (...texts: string[]) => ({ format: 1, texts })

const open = ({ texts, ...story }: Story & { texts?: string[] } = {}) => {
  const storyblok = openStory({
    content: texts && saveOf(...texts),
    ...story,
  })
  render(<App />)
  return { ...storyblok, user: userEvent.setup() }
}
const rows = () => screen.getAllByRole<HTMLTextAreaElement>('textbox')
const shown = () => rows().map(({ value }) => value)
const row = (position: number) => {
  const found = rows()[position - 1]
  if (!found) throw new Error(`There is no row ${position}`)
  return found
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const heard = (text: string) =>
  waitFor(() =>
    expect(document.querySelector('#announcements')).toHaveTextContent(text),
  )

describe('when the field opens', () => {
  it('has the version before Storyblok answers', () => {
    const { hold, release } = openStory({ content: saveOf('A') })
    hold()
    render(<App />)
    expect(screen.getByText(`v${version}`)).toBeVisible()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    act(release)
    expect(shown()).toEqual(['A'])
  })

  it('has one empty row, ready to write in', async () => {
    const { user, saved } = open()
    expect(shown()).toEqual([''])
    expect(row(1)).toHaveAttribute('placeholder', 'Write a text')
    expect(row(1)).toHaveAccessibleName('Text 1 of 1')
    expect(button('Remove empty text')).toBeDisabled()
    expect(button(/^Move/)).toBeDisabled()
    expect(saved).toEqual([])

    await user.type(row(1), 'Hi')
    expect(saved).toEqual([saveOf('H'), saveOf('Hi')])
  })

  it('has the saved texts in their order, and saves nothing', () => {
    const { saved } = open({ texts: TEXTS })
    expect(shown()).toEqual(TEXTS)
    expect(saved).toEqual([])
  })

  it.each([
    [
      'can’t be read',
      { value: 'red' },
      'What is saved here can’t be read, and stays as it is. Ask your developer to check it.',
    ],
    [
      'is of a newer version',
      { format: 2, texts: TEXTS },
      'A newer version of this plugin saved these texts. Ask your developer to update it.',
    ],
  ])('never touches what %s, and explains it', async (_, content, text) => {
    const { saved } = open({ content })
    expect(screen.getByText(text)).toBeVisible()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    await heard(text)
    expect(saved).toEqual([])
  })
})

describe('editing', () => {
  it('saves what is written, without the spaces around', async () => {
    const { user, saved } = open({ texts: TEXTS })
    await user.type(row(2), ', by hand ')
    expect(row(2)).toHaveValue('Made in Porto, by hand ')
    expect(saved.at(-1)).toEqual(
      saveOf('Free returns', 'Made in Porto, by hand', 'Two-year warranty'),
    )
  })

  it('doesn’t save an empty text', async () => {
    const { user, saved } = open({ texts: TEXTS })
    await user.clear(row(2))
    expect(shown()).toEqual(['Free returns', '', 'Two-year warranty'])
    expect(saved.at(-1)).toEqual(saveOf('Free returns', 'Two-year warranty'))
  })
})

describe('adding', () => {
  it('adds a row below with Enter, and takes the focus there', async () => {
    const { user, saved } = open({ texts: TEXTS })
    await user.click(row(1))
    await user.keyboard('{Enter}')
    expect(shown()).toEqual(['Free returns', '', ...TEXTS.slice(1)])
    expect(row(2)).toHaveFocus()
    // Nothing that a store reads has changed.
    expect(saved).toEqual([])

    await user.keyboard('Gift wrap')
    expect(saved.at(-1)).toEqual(
      saveOf('Free returns', 'Gift wrap', ...TEXTS.slice(1)),
    )
  })

  it('adds one row while Enter is held', () => {
    open({ texts: ['A'] })
    fireEvent.keyDown(row(1), { key: 'Enter' })
    fireEvent.keyDown(row(2), { key: 'Enter', repeat: true })
    expect(shown()).toEqual(['A', ''])
  })

  it('leaves Enter to the keyboard that is still composing a letter', () => {
    open({ texts: ['A'] })
    fireEvent.keyDown(row(1), { key: 'Enter', isComposing: true })
    fireEvent.keyDown(row(1), { key: 'Enter', keyCode: 229 })
    expect(shown()).toEqual(['A'])
  })

  it('adds a row with a phone’s keyboard that sends no Enter key', () => {
    open({ texts: ['Free returns'] })
    fireEvent.input(row(1), {
      target: { value: 'Free\n returns' },
      inputType: 'insertLineBreak',
    })
    expect(shown()).toEqual(['Free returns', ''])
    expect(row(2)).toHaveFocus()
  })

  it('adds one at the end with the button', async () => {
    const { user } = open({ texts: TEXTS })
    await user.click(button('Add a text'))
    expect(shown()).toEqual([...TEXTS, ''])
    expect(row(4)).toHaveFocus()

    // The empty one at the end is the one to write in.
    await user.click(button('Add a text'))
    expect(shown()).toEqual([...TEXTS, ''])
    expect(row(4)).toHaveFocus()
  })
})

describe('removing', () => {
  it('removes an empty row with Backspace, and goes to the end of the one above', async () => {
    const { user, saved } = open({ texts: TEXTS })
    await user.clear(row(2))
    await user.keyboard('{Backspace}')
    expect(shown()).toEqual(['Free returns', 'Two-year warranty'])
    expect(row(1)).toHaveFocus()
    expect(saved.at(-1)).toEqual(saveOf('Free returns', 'Two-year warranty'))

    await user.keyboard('!')
    expect(row(1)).toHaveValue('Free returns!')
  })

  it('goes to the one below when the empty row was the first', async () => {
    const { user } = open({ texts: TEXTS })
    await user.clear(row(1))
    await user.keyboard('{Backspace}')
    expect(shown()).toEqual(TEXTS.slice(1))
    expect(row(1)).toHaveFocus()
    await user.keyboard('!')
    expect(row(1)).toHaveValue('!Made in Porto')
  })

  it('keeps the last row, and the row of a text that Backspace has just emptied', () => {
    open({ texts: ['A'] })
    fireEvent.keyDown(row(1), { key: 'Backspace' })
    expect(shown()).toEqual(['A'])
    fireEvent.change(row(1), { target: { value: '' } })
    fireEvent.keyDown(row(1), { key: 'Backspace' })
    expect(shown()).toEqual([''])
  })

  it('doesn’t go on to other rows while Backspace is held', () => {
    open({ texts: ['A', 'B'] })
    fireEvent.change(row(2), { target: { value: '' } })
    fireEvent.keyDown(row(2), { key: 'Backspace', repeat: true })
    expect(shown()).toEqual(['A', ''])
  })

  it('removes a text at once with its button, and can undo it', async () => {
    const { user, saved } = open({ texts: TEXTS })
    await user.click(button('Remove Made in Porto'))
    expect(shown()).toEqual(['Free returns', 'Two-year warranty'])
    expect(saved.at(-1)).toEqual(saveOf('Free returns', 'Two-year warranty'))
    expect(await screen.findByText('“Made in Porto” removed')).toBeVisible()

    await user.type(row(1), '!')
    await user.click(button('Undo'))
    expect(shown()).toEqual([
      'Free returns!',
      'Made in Porto',
      'Two-year warranty',
    ])
    expect(saved.at(-1)).toEqual(
      saveOf('Free returns!', 'Made in Porto', 'Two-year warranty'),
    )
    await heard('“Made in Porto” is back')
  })

  it('leaves an empty row, with the focus, when the only text is removed', async () => {
    const { user, saved } = open({ texts: ['A'] })
    await user.click(button('Remove A'))
    expect(shown()).toEqual([''])
    expect(row(1)).toHaveFocus()
    expect(saved.at(-1)).toEqual(saveOf())

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(shown()).toEqual(['A'])
  })

  it('keeps what was written since then when it undoes', async () => {
    const { user } = open({ texts: ['A'] })
    await user.click(button('Remove A'))
    await user.keyboard('B')
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(shown()).toEqual(['A', 'B'])
  })

  it('keeps several empty rows when it undoes', async () => {
    const { user } = open({ texts: ['A'] })
    await user.click(row(1))
    await user.keyboard('{Enter}')
    await user.click(row(1))
    await user.keyboard('{Enter}')
    await user.click(button('Remove A'))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(shown()).toEqual(['A', '', ''])
  })

  /** Removes a text, and gives the button that undoes it. */
  const remove = async (
    user: ReturnType<typeof open>['user'],
    text: string,
  ) => {
    await user.click(button(`Remove ${text}`))
    const notice = (await screen.findByText(`“${text}” removed`)).closest('li')
    if (!notice) throw new Error(`There is no notice for ${text}`)
    return within(notice).getByRole('button', { name: 'Undo' })
  }

  it('undoes several in any order, each in its place', async () => {
    const { user } = open({ texts: ['A', 'B', 'C'] })
    const undoA = await remove(user, 'A')
    const undoB = await remove(user, 'B')
    // The one that is behind another notice can't be pressed.
    fireEvent.click(undoA)
    expect(shown()).toEqual(['A', 'C'])
    await user.click(undoB)
    expect(shown()).toEqual(['A', 'B', 'C'])
  })

  it.each([
    ['above the text that was below it', 'B', ['x', 'A', 'B', 'C']],
    [
      'below the text that was above it, when it was the last',
      'C',
      ['x', 'A', 'B', 'C'],
    ],
  ])('puts a text back %s, when they have moved', async (_, text, expected) => {
    const { user } = open({ texts: ['A', 'B', 'C'] })
    const undo = await remove(user, text)
    await user.click(row(1))
    row(1).setSelectionRange(0, 0)
    await user.paste('x\n')
    // It is behind the notice of the paste.
    fireEvent.click(undo)
    expect(shown()).toEqual(expected)
  })

  it.each([
    ['another version', saveOf('Livraison')],
    ['data of a newer version', { format: 2, texts: ['A'] }],
  ])('can’t undo it over %s', async (_, content) => {
    const { user, change, saved } = open({ texts: ['A', 'Gift', 'C'] })
    const undo = await remove(user, 'Gift')
    const count = saved.length
    act(() => change(content))
    // Also in the moment that the notice takes to go away.
    fireEvent.click(undo)
    expect(saved).toHaveLength(count)
    await waitFor(() =>
      expect(screen.queryByText('“Gift” removed')).not.toBeInTheDocument(),
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(screen.queryByText('“Gift” is back')).not.toBeInTheDocument()
  })

  it.each([
    ['another version', saveOf('Livraison')],
    ['data of a newer version', { format: 2, texts: ['A'] }],
  ])('takes the notice away when Storyblok sends %s', async (_, content) => {
    const { user, change } = open({ texts: ['A', 'B', 'C'] })
    await remove(user, 'B')
    act(() => change(content))
    await waitFor(() =>
      expect(screen.queryByText('“B” removed')).not.toBeInTheDocument(),
    )
  })

  it('doesn’t open a phone’s keyboard on the text that stays', async () => {
    const { user } = open({ texts: ['A', 'B'] })
    await user.click(button('Remove A'))
    expect(shown()).toEqual(['B'])
    expect(row(1)).not.toHaveFocus()
  })

  it('has nothing to undo when the row was empty', async () => {
    const { user } = open({ texts: ['A'] })
    await user.click(button('Add a text'))
    await user.click(button('Remove empty text'))
    expect(shown()).toEqual(['A'])
    expect(screen.queryByText('Undo')).not.toBeInTheDocument()
  })
})

describe('pasting', () => {
  const paste = async (
    into: number,
    text: string,
    caret?: number,
    story: Parameters<typeof open>[0] = { texts: TEXTS },
  ) => {
    const opened = open(story)
    await opened.user.click(row(into))
    if (caret !== undefined) row(into).setSelectionRange(caret, caret)
    await opened.user.paste(text)
    return opened
  }

  it('makes one row for each line, without the empty ones', async () => {
    const { saved, user } = await paste(
      1,
      'Free returns\r\n\n  Made in Porto  \nGift wrap\n',
      undefined,
      {},
    )
    expect(shown()).toEqual(['Free returns', 'Made in Porto', 'Gift wrap'])
    expect(saved).toEqual([
      saveOf('Free returns', 'Made in Porto', 'Gift wrap'),
    ])
    expect(row(3)).toHaveFocus()
    await user.keyboard('!')
    expect(row(3)).toHaveValue('Gift wrap!')
  })

  it('knows the line breaks that some documents have', async () => {
    await paste(1, 'A\u2028B\u2029C', undefined, {})
    expect(shown()).toEqual(['A', 'B', 'C'])
  })

  it('splits the text around the caret, which stays after what was pasted', async () => {
    const { user } = await paste(1, 'shipping\nEasy', 5)
    expect(shown()).toEqual(['Free shipping', 'Easyreturns', ...TEXTS.slice(1)])
    expect(row(2)).toHaveFocus()
    await user.keyboard(' ')
    expect(row(2)).toHaveValue('Easy returns')
  })

  it('keeps one line in its row', async () => {
    const { user } = await paste(2, ', Portugal')
    expect(shown()).toEqual([
      'Free returns',
      'Made in Porto, Portugal',
      'Two-year warranty',
    ])
    await user.clear(row(2))
    await user.paste('\nBy hand\n')
    expect(shown()).toEqual(['Free returns', 'By hand', 'Two-year warranty'])
  })

  describe('can be undone', () => {
    const undo = async (user: ReturnType<typeof open>['user']) =>
      user.click(await screen.findByRole('button', { name: 'Undo' }))

    it.each([
      ['an empty row', [], 1, undefined, 'A\nB\nC', '3 texts added'],
      ['the middle of a text', TEXTS, 1, 5, 'shipping\nEasy', '1 text added'],
      ['the start of a text', TEXTS, 2, 0, 'A\nB\n', '2 texts added'],
    ])(
      'in %s, with the number of texts',
      async (_, texts, into, caret, pasted, notice) => {
        const { user, saved } = await paste(into, pasted, caret, { texts })
        expect(await screen.findByText(notice)).toBeVisible()
        await undo(user)
        expect(shown()).toEqual(texts.length > 0 ? texts : [''])
        expect(saved.at(-1)).toEqual(saveOf(...texts))
        expect(row(into)).toHaveFocus()
        await heard(notice.replace('added', 'removed'))
      },
    )

    it('keeps what was written in the other texts, and takes away what was written in the pasted ones', async () => {
      const { user, saved } = await paste(1, 'shipping\nEasy ', 5)
      await user.type(row(1), '!')
      await user.type(row(2), '?')
      await user.type(row(3), ', by hand')
      await undo(user)
      const expected = [
        'Free returns',
        'Made in Porto, by hand',
        TEXTS[2] ?? '',
      ]
      expect(shown()).toEqual(expected)
      expect(saved.at(-1)).toEqual(saveOf(...expected))
      // The row that had the focus is still there.
      expect(row(2)).toHaveFocus()
    })

    it.each([
      ['off', []],
      ['on', [{ format: 1, texts: [], unsaved: [...TEXTS, 'D', 'E'] }]],
    ])(
      'over the most rows, and saves the list, with blockSaving "%s"',
      async (blockSaving, blocked) => {
        const { user, saved } = await paste(3, '\nD\nE', undefined, {
          texts: TEXTS,
          options: { maxRows: '3', blockSaving },
        } as Story)
        expect(row(5)).toBeInvalid()
        expect(saved).toEqual(blocked)
        expect(await screen.findByText('2 texts added')).toBeVisible()
        await undo(user)
        expect(shown()).toEqual(TEXTS)
        for (const text of rows()) expect(text).toBeValid()
        expect(screen.getByText('3 of 3 texts')).toBeVisible()
        expect(saved.at(-1)).toEqual(saveOf(...TEXTS))
        await heard('2 texts removed. The errors are fixed')
      },
    )

    it('gives back a cut text whose row was removed since', async () => {
      const { user } = await paste(2, 'x\ny', 5)
      const notice = (await screen.findByText('1 text added')).closest('li')
      await user.click(button('Remove Made x'))
      // It is behind the notice of the removal.
      fireEvent.click(within(notice as HTMLElement).getByText('Undo'))
      expect(shown()).toEqual(TEXTS)
      // Nothing is there twice.
      const removal = screen.getByText('“Made x” removed').closest('li')
      fireEvent.click(within(removal as HTMLElement).getByText('Undo'))
      expect(shown()).toEqual(TEXTS)
    })

    it.each([
      [
        'where its lines are now',
        { into: 2, caret: 5, removed: ['Free returns', 'Made x'] },
        TEXTS.slice(1),
      ],
      [
        'where it was, when its lines were removed too',
        { into: 1, caret: 4, removed: ['Freex', 'y returns'] },
        TEXTS,
      ],
    ])(
      'gives back a cut text %s',
      async (_, { into, caret, removed }, expected) => {
        const { user } = await paste(into, 'x\ny', caret)
        const notice = (await screen.findByText('1 text added')).closest('li')
        for (const text of removed) await user.click(button(`Remove ${text}`))
        fireEvent.click(within(notice as HTMLElement).getByText('Undo'))
        expect(shown()).toEqual(expected)
      },
    )

    it('gives back no empty row that was removed since', async () => {
      const { user } = open({ texts: TEXTS })
      await user.clear(row(2))
      await user.paste('A\nB')
      const notice = (await screen.findByText('2 texts added')).closest('li')
      await user.click(button('Remove A'))
      await user.click(row(2))
      fireEvent.click(within(notice as HTMLElement).getByText('Undo'))
      expect(shown()).toEqual(['Free returns', 'Two-year warranty'])
      // The row with the focus is gone, and so is the one that was pasted into.
      expect(row(1)).toHaveFocus()
    })

    it('gives the focus to nothing when nothing had it', async () => {
      await paste(1, 'A\nB')
      const button = await screen.findByRole('button', { name: 'Undo' })
      act(() => row(2).blur())
      fireEvent.click(button)
      expect(shown()).toEqual(TEXTS)
      expect(document.body).toHaveFocus()
    })

    it('gives the focus back after a visit to another window', async () => {
      await paste(1, 'A\nB')
      const button = await screen.findByRole('button', { name: 'Undo' })
      act(() => button.focus())
      const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
      act(() => button.blur())
      hasFocus.mockRestore()
      act(() => button.focus())
      fireEvent.click(button)
      expect(row(1)).toHaveFocus()
    })

    it('leaves an empty row when every row of the paste was removed', async () => {
      const { user } = await paste(1, 'A\nB', undefined, {})
      const notice = (await screen.findByText('2 texts added')).closest('li')
      await user.click(button('Remove A'))
      fireEvent.click(within(notice as HTMLElement).getByText('Undo'))
      expect(shown()).toEqual([''])
    })

    it('does nothing over what Storyblok has sent since then', async () => {
      const { change, saved } = await paste(1, 'A\nB')
      const button = await screen.findByRole('button', { name: 'Undo' })
      const count = saved.length
      act(() => change(saveOf('Livraison')))
      // Also in the moment that the notice takes to go away.
      fireEvent.click(button)
      expect(shown()).toEqual(['Livraison'])
      expect(saved).toHaveLength(count)
      await waitFor(() =>
        expect(screen.queryByText('Undo')).not.toBeInTheDocument(),
      )
    })

    it.each([
      ['one line', ', Portugal'],
      ['one line and its line break', ', Portugal\n'],
    ])('but has no notice for %s', async (_, pasted) => {
      await paste(2, pasted)
      expect(row(2)).toHaveValue('Made in Porto, Portugal')
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(screen.queryByText('Undo')).not.toBeInTheDocument()
    })
  })
})

describe('the most rows', () => {
  const options = { maxRows: '3' }

  it('counts the texts', async () => {
    const { user } = open({ texts: TEXTS.slice(0, 1), options })
    expect(screen.getByText('1 of 3 texts')).toBeVisible()
    await user.click(row(1))
    await user.keyboard('{Enter}')
    expect(screen.getByText('1 of 3 texts')).toBeVisible()
    await user.keyboard('B')
    expect(screen.getByText('2 of 3 texts')).toBeVisible()
  })

  it('shows no count without a limit', () => {
    open({ texts: TEXTS })
    expect(screen.queryByText(/ of \d+ texts/)).not.toBeInTheDocument()
  })

  it('refuses another row, and says so next to the one with the focus', async () => {
    const { user } = open({ texts: TEXTS, options })
    expect(button('Add a text')).toBeDisabled()
    await user.click(row(2))
    await user.keyboard('{Enter}')
    expect(shown()).toEqual(TEXTS)
    expect(row(2)).toHaveFocus()
    expect(row(2)).toHaveAccessibleDescription('Only 3 texts are allowed')
    expect(row(2)).toBeValid()
    await heard('Only 3 texts are allowed')

    await user.keyboard('!')
    expect(row(2)).not.toHaveAccessibleDescription()

    await user.keyboard('{Enter}')
    expect(row(2)).toHaveAccessibleDescription('Only 3 texts are allowed')
    await user.click(row(1))
    expect(row(2)).not.toHaveAccessibleDescription()
  })

  it('goes to the empty row there is, when there is no room for another', async () => {
    const { user } = open({ texts: TEXTS.slice(0, 2), options })
    await user.click(row(1))
    await user.keyboard('{Enter}')
    expect(shown()).toEqual(['Free returns', '', 'Made in Porto'])
    await user.click(row(3))
    await user.keyboard('{Enter}')
    expect(shown()).toEqual(['Free returns', '', 'Made in Porto'])
    expect(row(2)).toHaveFocus()
    await user.click(row(1))
    await user.click(button('Add a text'))
    expect(row(2)).toHaveFocus()
  })

  it('keeps every line that was pasted, and marks the ones that are too many', async () => {
    const { user, saved } = open({ options: { maxRows: '1' } })
    await user.click(row(1))
    await user.paste('A\nB\nC')
    expect(shown()).toEqual(['A', 'B', 'C'])
    expect(row(1)).toBeValid()
    for (const position of [2, 3]) {
      expect(row(position)).toBeInvalid()
      expect(row(position)).toHaveAccessibleDescription(
        'Only 1 text is allowed',
      )
    }
    await heard('Only 1 text is allowed')
    expect(saved).toEqual([])

    await user.click(button('Remove A'))
    expect(row(1)).toBeValid()
    expect(row(2)).toBeInvalid()
  })

  it('counts no empty row as one too many', async () => {
    const { user } = open({ texts: TEXTS, options })
    await user.clear(row(1))
    await user.click(row(3))
    await user.paste('\nGift wrap')
    expect(shown()).toEqual(['', ...TEXTS.slice(1), 'Gift wrap'])
    expect(row(4)).toBeValid()
  })
})

describe('the longest text', () => {
  const options = { maxLength: '5' }

  it('says next to the row how much is too long, and keeps what is written', async () => {
    const { user, saved } = open({ texts: ['Alder', 'Birch'], options })
    expect(row(1)).toBeValid()
    await user.type(row(1), 's')
    expect(row(1)).toBeInvalid()
    expect(row(1)).toHaveAccessibleDescription('1 character too long')
    expect(row(2)).toBeValid()
    await heard('1 character too long')
    await user.type(row(1), ' x')
    expect(row(1)).toHaveAccessibleDescription('3 characters too long')
    expect(saved).toEqual([])

    await user.keyboard('{Backspace>3/}')
    expect(row(1)).toBeValid()
    expect(row(1)).not.toHaveAccessibleDescription()
  })

  it('counts characters as a person does, without the spaces around', () => {
    open({ texts: ['👩‍👩‍👧ñ🇪🇸ab', ' Alder '], options })
    expect(row(1)).toBeValid()
    expect(row(2)).toBeValid()
  })

  it('is announced once, and not again with each letter', async () => {
    const { user } = open({ texts: ['Alder'], options })
    await user.type(row(1), 's')
    await heard('1 character too long')
    await user.type(row(1), 's')
    expect(row(1)).toHaveAccessibleDescription('2 characters too long')
    await new Promise((resolve) => setTimeout(resolve, 200))
    await heard('1 character too long')
  })

  it('keeps its error when Enter finds no room for another row', async () => {
    const { user } = open({
      texts: ['Alders'],
      options: { ...options, maxRows: '1' },
    })
    await user.click(row(1))
    await user.keyboard('{Enter}')
    expect(row(1)).toHaveAccessibleDescription('1 character too long')
  })

  it('says first that a text is one too many', () => {
    open({ texts: ['A', 'Daphne'], options: { ...options, maxRows: '1' } })
    expect(row(2)).toHaveAccessibleDescription('Only 1 text is allowed')
  })

  it('marks a text that was saved before the limit', () => {
    open({ texts: ['Alder', 'Daphne'], options })
    expect(row(2)).toBeInvalid()
  })
})

const UNSAVED = 'Not saved until you fix the errors'

const keptOf = (...unsaved: string[]) => ({ format: 1, texts: [], unsaved })

// Without blockSaving nothing is saved while a row has an error. With it, no
// texts are, and the ones on the screen go next to them.
describe.each(['off', 'on'])(
  'while a row has an error, with blockSaving "%s"',
  (blockSaving) => {
    const isOn = blockSaving === 'on'
    const blocked = (...texts: string[]) => (isOn ? [keptOf(...texts)] : [])
    const long = { blockSaving, maxLength: '5' }
    const many = { blockSaving, maxRows: '2' }
    const isUnsaved = () => screen.queryByText(UNSAVED, { selector: 'div p' })

    it('keeps a text that is too long on the screen, and saves it once it is fixed', async () => {
      const { user, saved } = open({ texts: ['Alder', 'Birch'], options: long })
      expect(isUnsaved()).not.toBeInTheDocument()
      await user.type(row(1), 's')
      expect(shown()).toEqual(['Alders', 'Birch'])
      expect(row(1)).toHaveFocus()
      expect(saved).toEqual(blocked('Alders', 'Birch'))
      expect(isUnsaved()).toBeVisible()
      await heard(`1 character too long. ${UNSAVED}`)

      // A row without an error isn't saved alone.
      await user.type(row(2), '{Backspace}')
      expect(saved).toEqual([
        ...blocked('Alders', 'Birch'),
        ...blocked('Alders', 'Birc'),
      ])

      await user.type(row(1), '{Backspace}')
      expect(saved.at(-1)).toEqual(saveOf('Alder', 'Birc'))
      expect(isUnsaved()).not.toBeInTheDocument()
      await heard('The errors are fixed')
    })

    it('keeps the lines that were pasted, and saves them once the ones too many are removed', async () => {
      const { user, saved } = open({ options: many })
      await user.click(row(1))
      await user.paste('A\nB\nC')
      expect(shown()).toEqual(['A', 'B', 'C'])
      expect(row(3)).toHaveFocus()
      expect(saved).toEqual(blocked('A', 'B', 'C'))
      expect(isUnsaved()).toBeVisible()
      expect(screen.queryByText('3 of 2 texts')).not.toBeInTheDocument()

      await user.click(button('Remove A'))
      expect(saved.at(-1)).toEqual(saveOf('B', 'C'))
      expect(isUnsaved()).not.toBeInTheDocument()
      expect(screen.getByText('2 of 2 texts')).toBeVisible()

      // Undoing it brings the error back.
      const count = saved.length
      const notice = (await screen.findByText('“A” removed')).closest('li')
      await user.click(within(notice as HTMLElement).getByText('Undo'))
      expect(shown()).toEqual(['A', 'B', 'C'])
      expect(saved.slice(count)).toEqual(blocked('A', 'B', 'C'))
      expect(isUnsaved()).toBeVisible()
      await heard(`“A” is back. Only 2 texts are allowed. ${UNSAVED}`)
    })

    it('keeps a pasted text that is too long', async () => {
      const { user, saved } = open({ texts: ['Alder'], options: long })
      await user.click(row(1))
      await user.paste('\nDaphne')
      expect(shown()).toEqual(['Alder', 'Daphne'])
      expect(saved).toEqual(blocked('Alder', 'Daphne'))
      await user.click(button('Remove Daphne'))
      expect(saved.at(-1)).toEqual(saveOf('Alder'))
    })

    it('marks a text that is one too many while it is written', async () => {
      const { user, saved } = open({ texts: ['A', 'B'], options: many })
      await user.clear(row(2))
      await user.keyboard('{Enter}')
      await user.click(row(1))
      await user.paste('\nX')
      const count = saved.length
      await user.type(row(3), 'Y')
      expect(shown()).toEqual(['A', 'X', 'Y'])
      expect(saved.slice(count)).toEqual(blocked('A', 'X', 'Y'))
      await user.keyboard('{Backspace}')
      expect(saved.at(-1)).toEqual(saveOf('A', 'X'))
    })

    it.each([
      ['too many', many, ['Ab', 'B', 'C'], ['A', 'B', 'C']],
      [
        'too long',
        long,
        ['Alder', 'Daphne', 'Birch'],
        ['Alde', 'Daphne', 'Birch'],
      ],
    ])(
      'doesn’t touch a list that was already %s until its texts change',
      async (_, options, texts, changed) => {
        const { user, saved } = open({ texts, options })
        // An empty row or a space isn't a change for a store.
        await user.type(row(1), ' {Enter}')
        expect(saved).toEqual([])
        expect(isUnsaved()).not.toBeInTheDocument()

        await user.type(row(1), '{Backspace}{Backspace}')
        expect(saved).toEqual(blocked(...changed))
        expect(isUnsaved()).toBeVisible()
        await heard(UNSAVED)
      },
    )

    it('says it to a screen reader once, and not with each key', async () => {
      const { user } = open({ texts: ['Alder'], options: long })
      await user.type(row(1), 's')
      await heard(UNSAVED)
      const announced = vi.fn()
      const observer = new MutationObserver(announced)
      observer.observe(document.querySelector('#announcements') as Element, {
        childList: true,
      })
      await user.type(row(1), 'xyz')
      await new Promise((resolve) => setTimeout(resolve, 100))
      observer.disconnect()
      expect(announced).not.toHaveBeenCalled()
    })

    it('keeps the rows, the focus and "Undo" when Storyblok answers and repeats what it has', async () => {
      const { user, change, hold, release, saved } = open({
        texts: ['Alder', 'B', 'C'],
        options: long,
      })
      hold()
      await user.click(button('Remove B'))
      await user.type(row(1), 's{Enter}')
      const has = saved.at(-1)
      expect(has).toEqual(isOn ? keptOf('Alders', 'C') : saveOf('Alder', 'C'))
      await act(async () => release())
      act(() => change(structuredClone(has)))
      act(() => change(structuredClone(has)))
      expect(shown()).toEqual(['Alders', '', 'C'])
      expect(row(2)).toHaveFocus()
      expect(isUnsaved()).toBeVisible()
      await user.click(button('Undo'))
      expect(shown()).toEqual(['Alders', '', 'B', 'C'])
      await user.type(row(1), '{Backspace}')
      expect(saved.at(-1)).toEqual(saveOf('Alder', 'B', 'C'))
    })

    it('shows another version that comes from outside', async () => {
      const { user, change, saved } = open({ texts: ['Alder'], options: long })
      await user.type(row(1), 's')
      const count = saved.length
      act(() => change(saveOf('Elm')))
      expect(shown()).toEqual(['Elm'])
      expect(isUnsaved()).not.toBeInTheDocument()
      act(() => change(saveOf('Alder')))
      expect(shown()).toEqual(['Alder'])
      expect(saved).toHaveLength(count)
      await user.type(row(1), '{Backspace}')
      expect(saved.at(-1)).toEqual(saveOf('Alde'))
    })

    it('doesn’t carry the rows to another language, also when it has the same', async () => {
      const { user, change, saved } = open({
        texts: ['Alder'],
        options: long,
      })
      await user.type(row(1), 's')
      const count = saved.length
      act(() => change(saveOf('Alder'), 'de'))
      expect(shown()).toEqual(['Alder'])
      expect(isUnsaved()).not.toBeInTheDocument()
      expect(saved).toHaveLength(count)
    })

    it.each([
      ['can’t be read', { value: 'red' }],
      ['is of a newer version', { format: 2, texts: ['A'] }],
      ['has broken kept texts', { format: 1, texts: [], unsaved: 'Daphne' }],
    ])('never touches what %s', async (_, content) => {
      const opened = open({ content, options: long })
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      expect(opened.saved).toEqual([])
      // Also when it comes while a row has an error.
      act(() => opened.change(saveOf('Alder')))
      await opened.user.type(row(1), 's')
      const count = opened.saved.length
      act(() => opened.change(content))
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(opened.saved).toHaveLength(count)
    })

    it('shows the texts that were kept when the plugin is loaded again, and touches nothing', async () => {
      const content = keptOf('Alders', 'Birch')
      const { user, change, saved } = open({ content, options: long })
      expect(shown()).toEqual(['Alders', 'Birch'])
      expect(row(1)).toHaveAccessibleDescription('1 character too long')
      expect(isUnsaved()).toBeVisible()
      await heard(UNSAVED)
      await user.type(row(2), ' {Enter}')
      act(() => change(structuredClone(content)))
      expect(shown()).toEqual(['Alders', 'Birch ', ''])
      expect(row(3)).toHaveFocus()
      expect(isUnsaved()).toBeVisible()
      expect(saved).toEqual([])

      // With blockSaving off, what was kept before stays.
      await user.type(row(2), '{Backspace}{Backspace}')
      expect(saved).toEqual(blocked('Alders', 'Birc'))

      await user.type(row(1), '{Backspace}')
      expect(saved.at(-1)).toEqual(saveOf('Alder', 'Birc'))
      expect(isUnsaved()).not.toBeInTheDocument()
      await heard('The errors are fixed')
    })

    it('offers to save the kept texts when the limits now allow them', async () => {
      const { user, saved } = open({
        content: keptOf('Alders', 'Birch'),
        options: { blockSaving, maxLength: '6', maxRows: '5' },
      })
      expect(shown()).toEqual(['Alders', 'Birch'])
      expect(row(1)).toBeValid()
      expect(isUnsaved()).not.toBeInTheDocument()
      expect(screen.queryByText('2 of 5 texts')).not.toBeInTheDocument()
      await heard('These texts aren’t saved')
      expect(saved).toEqual([])

      button('Save the list').focus()
      await user.keyboard('{Enter}')
      expect(saved).toEqual([saveOf('Alders', 'Birch')])
      expect(shown()).toEqual(['Alders', 'Birch'])
      expect(screen.queryByText('Save the list')).not.toBeInTheDocument()
      expect(screen.getByText('2 of 5 texts')).toBeVisible()
      expect(row(2)).toHaveFocus()
      await heard('The list is saved')
    })

    it('saves the kept texts that are allowed now with the next change', async () => {
      const { user, saved } = open({
        content: keptOf('Alders'),
        options: { blockSaving },
      })
      await user.type(row(1), '!')
      expect(saved).toEqual([saveOf('Alders!')])
      expect(screen.queryByText('Save the list')).not.toBeInTheDocument()
    })

    it('offers to save the rows when the limits change while they have errors', async () => {
      const { user, changeOptions, saved } = open({
        texts: ['Alder'],
        options: long,
      })
      await user.type(row(1), 's')
      const count = saved.length
      act(() => changeOptions({ blockSaving, maxLength: '6' }))
      expect(isUnsaved()).not.toBeInTheDocument()
      expect(shown()).toEqual(['Alders'])
      expect(saved).toHaveLength(count)
      await user.click(button('Save the list'))
      expect(saved.at(-1)).toEqual(saveOf('Alders'))
      // A finger would open the keyboard for nothing.
      expect(row(1)).not.toHaveFocus()

      act(() => changeOptions({ blockSaving, maxLength: '3' }))
      expect(row(1)).toBeInvalid()
      expect(isUnsaved()).not.toBeInTheDocument()
    })

    it('undoes with the options of now, and not with those of the removal', async () => {
      const { user, changeOptions, saved } = open({
        texts: ['A', 'B', 'C'],
        options: { blockSaving: isOn ? 'off' : 'on', maxRows: '3' },
      })
      await user.click(button('Remove B'))
      expect(saved).toEqual([saveOf('A', 'C')])
      act(() => changeOptions({ blockSaving, maxRows: '2' }))
      await user.click(await screen.findByRole('button', { name: 'Undo' }))
      expect(shown()).toEqual(['A', 'B', 'C'])
      expect(row(3)).toBeInvalid()
      expect(saved.slice(1)).toEqual(blocked('A', 'B', 'C'))
      expect(isUnsaved()).toBeVisible()
      await heard(`“B” is back. Only 2 texts are allowed. ${UNSAVED}`)
    })

    it('shows an empty version that comes from outside', async () => {
      const { user, change } = open({ texts: ['Alder'], options: long })
      await user.type(row(1), 's')
      act(() => change(''))
      expect(shown()).toEqual([''])
      expect(isUnsaved()).not.toBeInTheDocument()
    })

    it('shows texts with errors that come from outside', async () => {
      const { user, change, saved } = open({ texts: ['Alder'], options: long })
      act(() => change(keptOf('Daphne')))
      expect(shown()).toEqual(['Daphne'])
      expect(isUnsaved()).toBeVisible()
      expect(saved).toEqual([])
      await user.type(row(1), '{Backspace}')
      expect(saved).toEqual([saveOf('Daphn')])
    })
  },
)

// Each key is saved while the list is valid, so the start of a text that ends too
// long was in the story.
describe('typing past a limit, with blockSaving "off"', () => {
  const options = { maxLength: '20' }
  const LONG = 'A fifth text that is far too long'
  const four = ['First', 'Second', 'Third', 'Fourth']

  it('leaves no cut text in the story, and saves the whole one once it is fixed', async () => {
    const { user, saved } = open({ texts: four, options })
    await user.type(row(4), '{Enter}')
    await user.keyboard(LONG)
    expect(row(5)).toHaveAccessibleDescription('13 characters too long')
    expect(saved).toContainEqual(saveOf(...four, 'A fifth text that is'))
    expect(saved.at(-1)).toEqual(saveOf(...four))
    expect(shown()).toEqual([...four, LONG])
    expect(screen.getByText(UNSAVED, { selector: 'div p' })).toBeVisible()
    await heard(`2 characters too long. ${UNSAVED}`)

    // It goes back once, and not with each key.
    const count = saved.length
    await user.keyboard('er')
    expect(saved).toHaveLength(count)

    await user.keyboard('{Backspace>15/}')
    expect(saved.slice(count)).toEqual([
      saveOf(...four, 'A fifth text that is'),
    ])
    await heard('The errors are fixed')

    // It is still the same edit.
    await user.keyboard(' far')
    expect(saved.at(-1)).toEqual(saveOf(...four))
  })

  it('goes back to the text that the row had', async () => {
    const { user, saved } = open({ texts: ['Warranty', 'B'], options })
    await user.type(row(1), ' for two years')
    expect(saved.at(-1)).toEqual(saveOf('Warranty', 'B'))
  })

  it('goes back after a line that was pasted into the row, too', async () => {
    const { user, saved } = open({ texts: ['Warranty'], options })
    await user.type(row(1), ' for')
    await user.paste(' two years')
    expect(saved.at(-1)).toEqual(saveOf('Warranty'))
  })

  it.each([
    ['a line break at its end', { maxLength: '20' }, ' every order\n', 1],
    ['a line that is too long', { maxLength: '20' }, `\n${LONG}\nC`, 3],
    ['too many lines', { maxRows: '3' }, ' every order\nC\nD', 3],
  ])(
    'goes back after a paste with %s, too',
    async (_, limits, pasted, count) => {
      const { user, saved } = open({
        texts: ['Gift wrap', 'B'],
        options: limits,
      })
      await user.type(row(1), ' for')
      expect(saved.at(-1)).toEqual(saveOf('Gift wrap for', 'B'))
      await user.paste(pasted)
      expect(shown()).toHaveLength(count + 1)
      expect(screen.getByText(UNSAVED, { selector: 'div p' })).toBeVisible()
      expect(saved.at(-1)).toEqual(saveOf('Gift wrap', 'B'))
    },
  )

  it('goes back no further than the lines that were pasted without an error', async () => {
    const { user, saved } = open({ texts: ['Gift wrap'], options })
    await user.type(row(1), ' for')
    await user.paste(' all\nWarranty')
    await user.keyboard(' for two years')
    expect(saved.at(-1)).toEqual(saveOf('Gift wrap for all', 'Warranty'))
  })

  it('goes back when a text that is dragged to another row gets too long there', async () => {
    const { saved } = open({ texts: ['every order', 'Gift wrap for'], options })
    // What Chrome does: both rows change, and the focus moves in between.
    act(() => row(1).focus())
    fireEvent.input(row(1), {
      target: { value: '' },
      inputType: 'deleteByDrag',
    })
    expect(saved).toEqual([saveOf('Gift wrap for')])
    act(() => row(2).focus())
    fireEvent.input(row(2), {
      target: { value: 'Gift wrap for every order' },
      inputType: 'insertFromDrop',
    })
    expect(shown()).toEqual(['', 'Gift wrap for every order'])
    expect(saved.at(-1)).toEqual(saveOf('every order', 'Gift wrap for'))
  })

  it('keeps what was written in a row before a text was dragged out of it', async () => {
    const { user, saved } = open({ texts: ['Free', 'Gift wrap for'], options })
    await user.type(row(1), ' returns order')
    fireEvent.input(row(1), {
      target: { value: 'Free returns' },
      inputType: 'deleteByDrag',
    })
    act(() => row(2).focus())
    fireEvent.input(row(2), {
      target: { value: 'Gift wrap for order' },
      inputType: 'insertFromDrop',
    })
    expect(saved.at(-1)).toEqual(saveOf('Free returns', 'Gift wrap for order'))
    await user.keyboard(' always')
    expect(saved.at(-1)).toEqual(saveOf('Free returns order', 'Gift wrap for'))
  })

  it('goes on with the same edit when a text is dragged inside its row', async () => {
    const { user, saved } = open({ texts: ['Gift wrap'], options })
    await user.type(row(1), ' for')
    fireEvent.input(row(1), {
      target: { value: 'wrap for' },
      inputType: 'deleteByDrag',
    })
    fireEvent.input(row(1), {
      target: { value: 'wrap for Gift' },
      inputType: 'insertFromDrop',
    })
    await user.keyboard(' every order')
    expect(saved.at(-1)).toEqual(saveOf('Gift wrap'))
  })

  it('keeps what was written in another row when a text from outside gets too long', async () => {
    const { user, saved } = open({ texts: ['Gift wrap', 'B'], options })
    await user.type(row(1), ' for')
    fireEvent.input(row(2), {
      target: { value: LONG },
      inputType: 'insertFromDrop',
    })
    expect(saved.at(-1)).toEqual(saveOf('Gift wrap for', 'B'))
  })

  it('goes back no further than a text that was dragged out of the list', async () => {
    const { user, saved } = open({
      texts: ['every order', 'Gift wrap'],
      options,
    })
    act(() => row(1).focus())
    fireEvent.input(row(1), {
      target: { value: '' },
      inputType: 'deleteByDrag',
    })
    await user.type(row(2), ' for')
    act(() => row(2).blur())
    fireEvent.input(row(2), {
      target: { value: 'Gift wrap for something else' },
      inputType: 'insertFromDrop',
    })
    expect(saved.at(-1)).toEqual(saveOf('Gift wrap for'))
  })

  it('goes back when the browser’s own undo began the edit from another row', async () => {
    const { user, saved } = open({ texts: ['Gift wrap for', 'B'], options })
    act(() => row(2).focus())
    // What Chrome does: the text changes first, and then the focus goes there.
    fireEvent.input(row(1), {
      target: { value: 'Gift wrap fo' },
      inputType: 'historyUndo',
    })
    await user.type(row(1), 'r every order')
    expect(saved.at(-1)).toEqual(saveOf('Gift wrap for', 'B'))
  })

  it('goes back no further than "Save the list"', async () => {
    const { user, saved } = open({ content: keptOf('Warranty'), options })
    await user.type(row(1), ' ')
    // Without leaving the row, as a finger does in some browsers.
    fireEvent.click(button('Save the list'))
    expect(saved).toEqual([saveOf('Warranty')])
    await user.keyboard('for two years')
    expect(saved.at(-1)).toEqual(saveOf('Warranty'))
  })

  it('sends nothing when nothing of the edit was saved', async () => {
    const { user, saved } = open({ texts: ['Warranty'], options })
    await user.click(row(1))
    await user.paste(' for two years')
    await user.keyboard('!')
    expect(saved).toEqual([])
  })

  it('goes back to an empty list in a field that was never saved', async () => {
    const { user, saved } = open({ content: '', options })
    await user.type(row(1), LONG)
    expect(saved.at(-1)).toEqual(saveOf())
    expect(shown()).toEqual([LONG])
  })

  it('goes back no further than when the editor left the field', async () => {
    const { user, saved } = open({ texts: ['Warranty'], options })
    await user.type(row(1), ' for two')
    act(() => row(1).blur())
    await user.type(row(1), ' long years')
    expect(saved.at(-1)).toEqual(saveOf('Warranty for two'))
  })

  it('goes back no further than when another row was written', async () => {
    const { user, saved } = open({ texts: ['Warranty', 'B'], options })
    await user.type(row(1), ' for two')
    // Without leaving the row, as a tool that writes for the editor may do.
    fireEvent.change(row(2), { target: { value: 'Bo' } })
    fireEvent.change(row(2), { target: { value: LONG } })
    expect(saved.at(-1)).toEqual(saveOf('Warranty for two', 'B'))
  })

  it('goes back no further than a removal and its undo', async () => {
    const { user, saved } = open({ texts: ['Warranty', 'B'], options })
    await user.type(row(1), ' for')
    // Without leaving the row, as a finger does in some browsers.
    fireEvent.click(button('Remove B'))
    await user.keyboard(' two long years')
    expect(saved.at(-1)).toEqual(saveOf('Warranty for'))
    await user.keyboard('{Backspace>12/}')
    expect(saved.at(-1)).toEqual(saveOf('Warranty for tw'))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    const undone = saved.at(-1)
    await user.keyboard(' long years')
    expect(saved.at(-1)).toEqual(undone)
  })

  it('goes back to another version that came from outside', async () => {
    const { user, change, saved } = open({ texts: ['Warranty'], options })
    await user.type(row(1), ' for')
    act(() => change(saveOf('Guarantee')))
    await user.type(row(1), ' for two years')
    expect(saved.at(-1)).toEqual(saveOf('Guarantee'))
  })

  it.each([
    ['in the list', saveOf(`${LONG}!`, 'B')],
    ['kept apart', keptOf(`${LONG}!`, 'B')],
  ])(
    'never goes back to a list with errors, %s, but to the first one without them',
    async (_, content) => {
      const { user, saved } = open({ content, options })
      await user.type(row(1), '{Backspace>14/}')
      expect(saved).toEqual([saveOf('A fifth text that is', 'B')])
      await user.keyboard('{Backspace>3/} was so long')
      expect(saved.at(-1)).toEqual(saveOf('A fifth text that is', 'B'))
    },
  )

  it('goes back to kept texts that are allowed now', async () => {
    const { user, saved } = open({ content: keptOf('Warranty'), options })
    await user.type(row(1), ' for two years')
    expect(saved.at(-1)).toEqual(keptOf('Warranty'))
  })

  it('keeps the rows and the focus while Storyblok is slow to answer', async () => {
    const { user, change, hold, release, saved } = open({
      texts: ['Warranty', 'B'],
      options,
    })
    hold()
    await user.type(row(1), ' for two years')
    const typed = ['Warranty for two years', 'B']
    const count = saved.length
    expect(saved.at(-1)).toEqual(saveOf('Warranty', 'B'))
    for (let answered = 0; answered < count; answered += 1) {
      await act(async () => release(1))
      expect(shown()).toEqual(typed)
      expect(row(1)).toHaveFocus()
    }
    await act(async () => release())
    act(() => change(saveOf('Warranty', 'B')))
    expect(shown()).toEqual(typed)
    expect(saved).toHaveLength(count)
    act(() => change(saveOf('Elm')))
    expect(shown()).toEqual(['Elm'])
  })

  it('goes back too when the limit gets lower in the middle of the edit', async () => {
    const { user, changeOptions, saved } = open({
      texts: ['Warranty'],
      options,
    })
    await user.type(row(1), ' for two')
    act(() => changeOptions({ maxLength: '10' }))
    await user.keyboard('!')
    expect(saved.at(-1)).toEqual(saveOf('Warranty'))
  })
})

it('says nothing to a screen reader while there is no error', async () => {
  const { user } = open({ texts: ['A'], options: { maxLength: '5' } })
  await user.type(row(1), 'bc')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(document.querySelector('#announcements')?.textContent ?? '').toBe('')
})

it('saves nothing while a row has an error when blockSaving is wrong, and explains it', async () => {
  const { user, saved } = open({
    texts: ['Alder'],
    options: { blockSaving: 'yes', maxLength: '5' },
  })
  expect(
    screen.getByText(/^The option blockSaving is wrong, so it is off\./),
  ).toBeVisible()
  await user.type(row(1), 's')
  expect(saved).toEqual([])
})

describe('a wrong option', () => {
  const problem = /^The option maxRows is wrong, so there is no limit\./

  it('is explained, and the editor can go on writing', async () => {
    const { user, saved } = open({ options: { maxRows: 'five' } })
    expect(screen.getByText(problem)).toBeVisible()
    await waitFor(() =>
      expect(document.querySelector('#announcements')?.textContent).toMatch(
        problem,
      ),
    )
    await user.type(row(1), 'A')
    expect(saved).toEqual([saveOf('A')])
  })

  const kept = { format: 1, texts: [], unsaved: ['Alders'] }
  const wrongSaving =
    'The option blockSaving is wrong, so it is off. Ask your developer to set it to on, or to leave it empty.'
  const wrongLength =
    'The option maxLength is wrong, so there is no limit. Ask your developer to set it to a whole number from 1 to 10000, or to leave it empty.'
  const said = () => document.querySelector('#announcements')?.textContent

  it.each([
    [
      'has errors',
      { blockSaving: 'yes', maxLength: '5' },
      `${wrongSaving} Not saved until you fix the errors`,
    ],
    [
      'is allowed now',
      { maxLength: 'x' },
      `${wrongLength} These texts aren’t saved`,
    ],
  ])(
    'is said to a screen reader together with a list that isn’t saved and %s',
    async (_, options, text) => {
      open({ content: kept, options })
      await waitFor(() => expect(said()).toBe(text))
    },
  )

  it('is said together with what it leaves unsaved when it comes later, and only once', async () => {
    const { change, changeOptions } = open({
      content: kept,
      options: { maxLength: '5' },
    })
    await waitFor(() =>
      expect(said()).toBe('Not saved until you fix the errors'),
    )
    act(() => changeOptions({ maxLength: 'x' }))
    await waitFor(() =>
      expect(said()).toBe(`${wrongLength} These texts aren’t saved`),
    )
    // Only what is new is said.
    act(() => changeOptions({ maxLength: '5' }))
    act(() => changeOptions({}))
    await waitFor(() => expect(said()).toBe('These texts aren’t saved'))
    act(() => changeOptions({ maxLength: 'x' }))
    await waitFor(() => expect(said()).toBe(wrongLength))
    act(() => change(saveOf('Elm')))
    act(() => change(kept))
    await waitFor(() => expect(said()).toBe('These texts aren’t saved'))
  })

  it('is not said before saved data that can’t be read', async () => {
    open({ content: 'red', options: { maxLength: 'x' } })
    expect(screen.getByText(/^What is saved here can’t be read/)).toBeVisible()
    await waitFor(() =>
      expect(said()).toMatch(/^What is saved here can’t be read/),
    )
  })
})

describe('what Storyblok sends', () => {
  it('shows another version of the story', () => {
    const { change, saved } = open({ texts: TEXTS })
    act(() => change(saveOf('Livraison gratuite')))
    expect(shown()).toEqual(['Livraison gratuite'])
    act(() => change(undefined))
    expect(shown()).toEqual([''])
    act(() => change('something else'))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    act(() => change(saveOf('A')))
    expect(shown()).toEqual(['A'])
    expect(saved).toEqual([])
  })

  it('goes on from another version of the story', async () => {
    const { change, user, saved } = open({ texts: TEXTS })
    act(() => change(saveOf('A', 'B')))
    await user.type(row(1), '!')
    expect(shown()).toEqual(['A!', 'B'])
    expect(saved).toEqual([saveOf('A!', 'B')])
  })

  it('shows an older version that it saved itself', async () => {
    const { change, user } = open({ texts: ['A'] })
    await user.type(row(1), 'bc')
    act(() => change(saveOf('Ab')))
    expect(shown()).toEqual(['Ab'])
  })

  it('keeps what was just written when another version comes before the answer', async () => {
    const { change, hold, release, user } = open({ texts: ['A'] })
    hold()
    await user.type(row(1), 'b')
    act(() => change(saveOf('Z')))
    expect(shown()).toEqual(['Ab'])
    await act(async () => release())
    expect(shown()).toEqual(['Ab'])
    act(() => change(saveOf('Z')))
    expect(shown()).toEqual(['Z'])
  })

  it('shows another version that comes at once with the answer', async () => {
    const { change, hold, release, user } = open({ texts: ['A'] })
    hold()
    await user.type(row(1), 'b')
    await act(async () => {
      release()
      change(saveOf('Z'))
    })
    expect(shown()).toEqual(['Z'])
  })

  it('doesn’t bring back what was there before the last letters', async () => {
    const { user, hold, release, saved } = open({ texts: ['A'] })
    hold()
    await user.type(row(1), 'bc')
    await user.keyboard('{Enter}')
    expect(saved).toHaveLength(2)
    await act(async () => release())
    expect(shown()).toEqual(['Abc', ''])
    expect(row(2)).toHaveFocus()
  })

  it.each([
    ['b{Backspace}', 'A', 'Ab'],
    ['bc{Backspace}', 'Ab', 'Abc'],
  ])(
    'after its answers to "%s" came at once, shows an older version',
    async (keys, written, older) => {
      const { change, user, hold, release } = open({ texts: ['A'] })
      hold()
      await user.type(row(1), keys)
      await act(async () => release())
      expect(shown()).toEqual([written])
      act(() => change(saveOf(older)))
      expect(shown()).toEqual([older])
    },
  )

  // How many answers come at once, each time. The empty row and the focus show
  // that the rows were not replaced.
  it.each([
    ['b', [1]],
    ['b{Backspace}', [1, 1]],
    ['bc{Backspace}', [1, 1, 1]],
    ['b{Backspace}b{Backspace}', [2, 1, 1]],
  ])(
    'keeps the rows while "%s" is answered, also when Storyblok first repeats what was there',
    async (keys, answers) => {
      const { change, user, hold, release } = open({ texts: ['A'] })
      hold()
      await user.type(row(1), `${keys}{Enter}`)
      const before = shown()
      act(() => change(saveOf('A')))
      expect(shown()).toEqual(before)
      for (const count of answers) {
        await act(async () => release(count))
        expect(shown()).toEqual(before)
        expect(row(2)).toHaveFocus()
      }
    },
  )

  it('keeps an empty row and a space at the end when it answers', async () => {
    const { user } = open({ texts: ['A'] })
    await user.click(row(1))
    await user.keyboard(' {Enter}')
    await user.type(row(1), ' ')
    expect(shown()).toEqual(['A  ', ''])
  })
})

describe('the version line', () => {
  const answer = vi.fn<typeof fetch>()
  const release = () => {
    vi.stubGlobal('fetch', answer)
    answer.mockReset()
    answer.mockImplementation(
      async () =>
        new Response(JSON.stringify({ 'plugins/string-list': '9.0.0' })),
    )
  }

  it('has the version, and tells a space admin about a new one', async () => {
    open()
    release()
    expect(screen.getByText(`v${version}`)).toBeVisible()
    expect(
      await screen.findByRole('link', { name: 'New version: v9.0.0' }),
    ).toHaveAttribute(
      'href',
      'https://github.com/tamasigerald/sb-plugins/releases/tag/string-list-v9.0.0',
    )
  })

  it.each(['off', 'no'])('asks nobody with updates "%s"', async (updates) => {
    open({ options: { updates } })
    release()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(answer).not.toHaveBeenCalled()
  })
})

it('names each part for a screen reader', () => {
  open({ texts: TEXTS })
  const list = within(screen.getByRole('list', { name: 'Texts' }))
  expect(list.getAllByRole('listitem')).toHaveLength(3)
  expect(button('Move Made in Porto, position 2 of 3')).toBeEnabled()
  expect(row(2)).toHaveAccessibleName('Text 2 of 3')
})

it('doesn’t cut an emoji in half when it shortens a text', () => {
  open({
    texts: ['A', `Free returns today, in the shops too, ${'👩‍👩‍👧'.repeat(9)}`],
  })
  expect(
    button('Remove Free returns today, in the shops too, 👩‍👩‍👧…'),
  ).toBeVisible()
})

it('doesn’t shorten a text that just fits', () => {
  const text = 'Free returns today, in our shops as of 5'
  open({ texts: ['A', text] })
  expect(button(`Remove ${text}`)).toBeVisible()
})

it('leaves no space where it shortens a text', () => {
  open({ texts: ['A', 'Free returns today, in our shops as of now, in Porto'] })
  expect(button('Remove Free returns today, in our shops as of…')).toBeVisible()
})

it('shortens a long text in the names and in the notice', async () => {
  const { user } = open({
    texts: ['A', 'Free returns within 30 days, also in the shops of Porto'],
  })
  await user.click(button('Remove Free returns within 30 days, also in th…'))
  expect(
    await screen.findByText('“Free returns within…” removed'),
  ).toBeVisible()
})
