import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Alone } from '../src/app'
import { bundles, itemsOf, MISSING_PRODUCT, savedOrders } from '../src/data'
import { FIELD_ERRORS, FIELD_STATES } from '../src/states'

const start = () => {
  render(<Alone />)
  return userEvent.setup()
}
const field = () => screen.getByRole('button', { name: /custom orders/ })
const chairs = () =>
  within(screen.getByRole('region', { name: 'Chairs' }))
    .getAllByRole('button', { name: /^Move / })
    .map((button) => /^Move (.+), position/.exec(button.ariaLabel ?? '')?.[1])
const choose = async (
  user: ReturnType<typeof start>,
  label: string,
  option: string,
) => {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('the order of a section', () => {
  it('keeps saved products in place and puts new ones at the end', () => {
    const bundle = bundles[0]
    const section = bundle?.sections.find(({ name }) => name === 'Chairs')
    if (!bundle || !section) throw new Error('The demo has no chairs')
    const items = itemsOf(section, savedOrders[bundle.id]?.[section.id])

    expect(items[1]).toMatchObject({ id: MISSING_PRODUCT, state: 'missing' })
    expect(items.slice(-3).map(({ state }) => state)).toEqual([
      'new',
      'new',
      'new',
    ])
  })
})

describe('the modal', () => {
  it('opens on the search, and gives the focus back when Escape closes it', async () => {
    const user = start()
    await user.click(field())
    expect(screen.getByRole('searchbox')).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(field()).toHaveFocus()
  })

  it('takes the focus to the bundle that opens, and back to its row', async () => {
    const user = start()
    await user.click(field())
    const row = screen.getByRole('button', { name: /^Breakfast for two/ })
    // jsdom has no layout to tell what is visible.
    row.checkVisibility = () => true
    row.focus()
    await user.keyboard('{Enter}')
    const title = screen.getByRole('heading', { name: 'Breakfast for two' })
    await waitFor(() => expect(title).toHaveFocus())

    await user.tab({ shift: true })
    expect(row).toHaveFocus()
  })

  it('moves a product to the position that is typed', async () => {
    const user = start()
    await user.click(field())
    const [first] = chairs()
    const position = screen.getByRole('textbox', {
      name: `Position of ${first}`,
    })
    await user.clear(position)
    await user.type(position, '4{Enter}')

    expect(chairs()[3]).toBe(first)
    // What a screen reader says when a drag ends and the handle has the focus.
    expect(
      screen.getByRole('button', {
        name: `Move ${first}, position 4 of ${chairs().length}`,
      }),
    ).toBeVisible()
  })

  it('removes a missing product, and undoes it', async () => {
    const user = start()
    await user.click(field())
    const before = chairs()
    const name = `Product ${MISSING_PRODUCT}`
    await user.click(screen.getByRole('button', { name: `Remove ${name}` }))
    expect(chairs()).not.toContain(name)

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(chairs()).toEqual(before)
  })

  it('says when no bundle matches, clears the search and gives it the focus', async () => {
    const user = start()
    await user.click(field())
    await user.type(screen.getByRole('searchbox'), 'zzz')
    await user.click(
      await screen.findByRole('button', { name: 'Clear search and filters' }),
    )
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.queryByText('No bundle matches')).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })
})

describe('the field', () => {
  it('shows what went wrong, and tries again', async () => {
    const user = start()
    await choose(user, 'Field', FIELD_STATES.down)
    // Once in the button, and once where a screen reader hears it.
    expect(screen.getAllByText(FIELD_ERRORS.down)).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Try again$/ }))
    expect(screen.queryByText(FIELD_ERRORS.down)).toBeNull()
  })
})
