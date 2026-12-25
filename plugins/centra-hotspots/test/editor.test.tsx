// What an editor does in the modal, with the keyboard and the pointer. What needs
// real sizes, such as dragging, is in editor.browser.test.tsx.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { leavePlace } from 'ui/lib/previous-page'
import { STOPPED } from 'ui/lib/proxy'
import { describe, expect, it, vi } from 'vitest'
import type { Look } from '../src/look'
import { never, noAnswer, serve } from './network'
import { button, heard, LOOK, noButton, open, wait } from './open'
import type { Story } from './storyblok'

const [SHIRT, TROUSERS, OUTFIT, GIFT] = [101, 102, 501, 502]
/** What the proxy says of them. */
const NAMES = {
  shirt: 'Example shirt, Blue',
}

/** The image is 1000 px wide and 500 px high, from the corner of the window. */
const measureImage = (width = 1000, height = 500) =>
  vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, width, height))

/** As when the editor pressed "Edit look" in the field. */
const openModal = async (story: Story = {}) => {
  measureImage()
  const page = open({ content: LOOK, ...story })
  await page.user.click(button(/^(Edit look|Pick products)$/))
  await screen.findByRole('heading', { name: 'Edit look' })
  const last = () => page.saved.at(-1) as Look
  return {
    ...page,
    last,
    pointsNow: () => last().points,
    idsNow: () => last().products.map(({ id }) => id),
  }
}
const stage = () => document.querySelector('[data-slot=image-stage]') as Element
const press = (x: number, y: number) => {
  const at = {
    clientX: x,
    clientY: y,
    pointerId: 1,
    isPrimary: true,
    button: 0,
  }
  fireEvent.pointerDown(stage(), at)
  fireEvent.pointerUp(stage(), at)
}
const card = () => document.querySelector('[data-slot=point-card]')
const inCard = () => within(card() as HTMLElement)
const list = () => screen.getByRole('list', { name: 'Products' })
const row = (index: number) =>
  within(list()).getAllByRole('listitem')[index] as HTMLElement
const isLoaded = () =>
  waitFor(() => expect(within(list()).queryByText(/^Product \d+$/)).toBeNull())
const point = (number: number) =>
  screen.getByRole('button', { name: new RegExp(`^Point ${number}, `) })
const undo = (user: ReturnType<typeof open>['user']) =>
  user.click(screen.getByRole('button', { name: 'Undo' }))

const says = (text: string | RegExp) =>
  waitFor(() => expect(screen.getByText(text)).toBeVisible())
const boxes = () =>
  inCard()
    .getAllByRole('checkbox')
    .map((box) => Number(box.dataset.choice))
const tick = (id: number) =>
  fireEvent.click(
    document.querySelector(`[data-choice="${id}"]`) as HTMLElement,
  )
const PLACED = LOOK.points.map((one) => ({ ...one }))
const EMPTY = { ...LOOK, products: [], points: [] }
const UNPLACED = { ...LOOK, points: [] }

type User = ReturnType<typeof open>['user']

describe('the first render', () => {
  it('has the image, its points and the rows, before the proxy answers', async () => {
    serve().answer = never
    const { saved } = await openModal()
    expect(point(1)).toHaveAccessibleName(
      'Point 1, 25% across, 61% down: Product 102 and Product 101',
    )
    expect(point(2)).toBeVisible()
    expect(screen.getByText('3 products, 1 unplaced')).toBeVisible()
    expect(list()).toHaveAttribute('aria-busy', 'true')
    expect(
      within(row(0)).getByRole('button', { name: 'Point 1' }),
    ).toBeVisible()
    expect(
      within(row(0)).getByRole('button', { name: 'Point 2' }),
    ).toBeVisible()
    expect(within(row(2)).getByText('Unplaced')).toBeVisible()
    expect(saved).toEqual([])
  })

  it('gives the focus to the modal itself, since there is no search', async () => {
    serve()
    await openModal()
    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('making a point', () => {
  it('asks what is there with the unplaced products first, and saves nothing yet', async () => {
    serve()
    const { saved } = await openModal()
    await isLoaded()
    press(500, 100)
    expect(inCard().getByRole('heading')).toHaveTextContent('What is here?')
    expect(inCard().getByRole('heading')).toHaveFocus()
    expect(boxes()).toEqual([OUTFIT, SHIRT, TROUSERS])
    expect(inCard().getByText('Unplaced')).toBeVisible()
    expect(inCard().getByText('In points 1 and 2')).toBeVisible()
    expect(inCard().getByText('In point 1')).toBeVisible()
    expect(screen.getByRole('heading', { name: '3 points' })).toBeVisible()
    expect(saved).toEqual([])
  })

  it('is saved with its first product, where it was pressed', async () => {
    serve()
    const { pointsNow, idsNow } = await openModal()
    await isLoaded()
    press(505, 101)
    tick(OUTFIT)
    expect(pointsNow()).toEqual([
      ...PLACED,
      { x: 50.5, y: 20.2, products: [OUTFIT] },
    ])
    expect(idsNow()).toEqual([SHIRT, TROUSERS, OUTFIT])
    // Its card goes on, to add another one that is there too.
    expect(inCard().getByRole('heading', { name: 'Point 3' })).toBeVisible()
    expect(boxes()).toEqual([SHIRT, TROUSERS])
    tick(SHIRT)
    expect(pointsNow()[2]?.products).toEqual([OUTFIT, SHIRT])
    expect(point(3)).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(row(0)).getAllByRole('button', { name: /^Point/ }),
    ).toHaveLength(3)
  })

  it.each([
    [
      '×',
      (user: User) =>
        user.click(inCard().getByRole('button', { name: 'Close' })),
    ],
    [
      'its bin',
      (user: User) =>
        user.click(
          inCard().getByRole('button', { name: 'Discard this point' }),
        ),
    ],
    ['Escape', (user: User) => user.keyboard('{Escape}')],
    ['a press on the image', async () => press(900, 450)],
  ])(
    'goes away without a product with %s, and the modal stays',
    async (_, close) => {
      serve()
      const { user, saved, events } = await openModal()
      press(500, 100)
      const before = events.length
      await close(user)
      expect(card()).toBeNull()
      expect(screen.getByRole('heading', { name: '2 points' })).toBeVisible()
      expect(saved).toEqual([])
      expect(events).toHaveLength(before)
    },
  )

  // Safari scrolls the image with a finger and, unlike Chrome, never takes the
  // pointer away.
  it('is not what a finger does that scrolls there and back', async () => {
    serve()
    await openModal()
    const at = (x: number) => ({
      clientX: x,
      clientY: 100,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
    })
    fireEvent.pointerDown(stage(), at(500))
    fireEvent.pointerMove(stage(), at(600))
    fireEvent.pointerMove(stage(), at(502))
    fireEvent.pointerUp(stage(), at(502))
    expect(card()).toBeNull()
    expect(screen.getByRole('heading', { name: '2 points' })).toBeVisible()
  })

  it.each([
    [1200, 800],
    [800, 1200],
    [2400, 300],
  ])(
    'has the exact place of each corner of an image of %i × %i',
    async (width, height) => {
      serve()
      const { user, pointsNow } = await openModal({ content: UNPLACED })
      await isLoaded()
      measureImage(width, height)
      const corners = [
        [0, 0, 0, 0],
        [width, 0, 100, 0],
        [0, height, 0, 100],
        [width, height, 100, 100],
      ] as const
      for (const [x, y] of corners) {
        press(x, y)
        tick(OUTFIT)
        await user.keyboard('{Escape}')
      }
      expect(pointsNow().map(({ x, y }) => [x, y])).toEqual(
        corners.map(([, , x, y]) => [x, y]),
      )
    },
  )
})

describe('a point', () => {
  it('opens with its products in their own order, and a number in a row opens it', async () => {
    serve()
    const { user } = await openModal()
    await isLoaded()
    press(245, 305)
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toHaveFocus()
    expect(inCard().getByText('2 products')).toBeVisible()
    const names = within(
      inCard().getByRole('list', { name: 'Products of point 1' }),
    ).getAllByRole('button', { name: /^Take / })
    expect(names[0]).toHaveAccessibleName(
      /^Take Example trousers.* out of point 1$/,
    )
    expect(names[1]).toHaveAccessibleName(
      'Take Example shirt, Blue out of point 1',
    )
    await user.keyboard('{Escape}')
    expect(point(1)).toHaveFocus()

    await user.click(within(row(0)).getByRole('button', { name: 'Point 2' }))
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toHaveFocus()
    expect(
      within(row(0)).getByRole('button', { name: 'Point 2' }),
    ).toHaveAttribute('aria-expanded', 'true')
  })

  it('that is close to others can be selected by pressing again', async () => {
    serve()
    await openModal({
      content: {
        ...LOOK,
        points: [
          { x: 50, y: 50, products: [SHIRT] },
          { x: 50.5, y: 50, products: [TROUSERS] },
          { x: 51, y: 50, products: [OUTFIT] },
          { x: 90, y: 50, products: [OUTFIT] },
        ],
      },
    })
    const opened = () =>
      screen
        .getAllByRole('button', { name: /^Point \d, /, expanded: true })
        .map((one) => one.textContent)
    press(499, 250)
    expect(opened()).toEqual(['1'])
    press(499, 250)
    expect(opened()).toEqual(['2'])
    press(499, 250)
    expect(opened()).toEqual(['3'])
    press(499, 250)
    expect(opened()).toEqual(['1'])
  })

  it('at the corner of the image can be selected where it is drawn', async () => {
    serve()
    await openModal({
      content: { ...LOOK, points: [{ x: 100, y: 0, products: [SHIRT] }] },
    })
    press(984, 16)
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
  })

  it('is removed with its bin, and comes back in its place', async () => {
    serve()
    const { user, last, saved } = await openModal()
    press(245, 305)
    await user.click(inCard().getByRole('button', { name: 'Remove point 1' }))
    expect(last().points).toEqual([PLACED[1]])
    expect(last().products).toEqual(LOOK.products)
    expect(card()).toBeNull()
    expect(screen.getByText('3 products, 2 unplaced')).toBeVisible()
    await says('Point 1 removed')
    await undo(user)
    expect(saved.at(-1)).toEqual(LOOK)
    await heard('Point 1 is back')
  })
})

describe('the products of a point', () => {
  it('can be taken out, stay in the look and come back in their order', async () => {
    serve()
    const { user, last, saved } = await openModal()
    await isLoaded()
    press(245, 305)
    await user.click(
      inCard().getByRole('button', { name: /^Take Example trousers/ }),
    )
    expect(last().products).toEqual(LOOK.products)
    expect(last().points[0]?.products).toEqual([SHIRT])
    // Now it is one of those that can be added.
    expect(boxes()).toEqual([TROUSERS, OUTFIT])
    await says(/^Example trousers.* removed from point 1$/)
    await undo(user)
    expect(saved.at(-1)).toEqual(LOOK)
  })

  it('leave no point behind when the last one is taken out', async () => {
    serve()
    const { user, last, saved } = await openModal()
    await isLoaded()
    press(700, 200)
    await user.click(inCard().getByRole('button', { name: /^Take/ }))
    expect(last().points).toEqual([PLACED[0]])
    expect(card()).toBeNull()
    expect(screen.getByRole('application')).toHaveFocus()
    await undo(user)
    expect(saved.at(-1)).toEqual(LOOK)
  })

  it('have the order that the editor gives them, and the look keeps its own', async () => {
    serve()
    const { user, last } = await openModal()
    await isLoaded()
    const position = within(list()).getByRole('textbox', {
      name: `Position of ${NAMES.shirt}`,
    })
    await user.type(position, '3{Enter}')
    expect(last().products.map(({ id }) => id)).toEqual([
      TROUSERS,
      OUTFIT,
      SHIRT,
    ])
    expect(last().points).toEqual(LOOK.points)
  })
})

describe('a product of the look', () => {
  it('that is removed leaves its two points, and all of it can be undone', async () => {
    serve()
    const { user, last, saved } = await openModal()
    await isLoaded()
    await user.click(button(`Remove ${NAMES.shirt}`))
    expect(last().products).toEqual([{ id: TROUSERS }, { id: OUTFIT }])
    // The second point had nothing else.
    expect(last().points).toEqual([{ ...PLACED[0], products: [TROUSERS] }])
    await says(`${NAMES.shirt} removed`)
    await undo(user)
    expect(saved.at(-1)).toEqual(LOOK)
    expect(point(2)).toBeVisible()
  })

  it('closes the card of a point that goes with it', async () => {
    serve()
    const { user } = await openModal()
    await isLoaded()
    press(700, 200)
    await user.click(button(`Remove ${NAMES.shirt}`))
    expect(card()).toBeNull()
  })
})

describe('the view', () => {
  it('changes back and forth, and loses nothing', async () => {
    serve()
    const { user, saved } = await openModal()
    await isLoaded()
    press(245, 305)
    await user.click(button('List'))
    expect(saved.at(-1)).toEqual({ ...LOOK, view: 'list' })
    expect(card()).toBeNull()
    expect(
      screen.getByRole('heading', { name: 'Shown as a list' }),
    ).toBeVisible()
    expect(
      screen.getByText('The 2 points are kept, and shoppers don’t see them.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Point \d/ })).toBeNull()
    expect(screen.queryByText('Unplaced')).toBeNull()
    expect(screen.getByText('3 products')).toBeVisible()
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Image of the look, table.jpg',
    )
    press(500, 100)
    expect(card()).toBeNull()

    await user.click(button('Points'))
    expect(saved.at(-1)).toEqual(LOOK)
    expect(point(2)).toBeVisible()
    expect(screen.getByText('3 products, 1 unplaced')).toBeVisible()
  })

  it.each(['list', 'points'])(
    'has no switch when the installer fixed %s',
    async (view) => {
      serve()
      await openModal({ options: { view } })
      noButton('List')
      noButton('Points')
      expect(
        screen.getByRole('heading', {
          name: view === 'list' ? 'Shown as a list' : '2 points',
        }),
      ).toBeVisible()
    },
  )
})

/** The editor stays under the picker, where nothing can reach it. */
const results = async () => {
  const pane = await waitFor(() => {
    const found = document.querySelector(
      '[data-slot=list-pane] ul:not([aria-hidden])',
    )
    expect(found).not.toBeNull()
    return found
  })
  return pane as HTMLElement
}

describe('the picker', () => {
  const pick = async (user: User, name: RegExp) =>
    user.click(within(await results()).getByRole('checkbox', { name }))

  it('adds products to the look, which are unplaced', async () => {
    serve()
    const { user, last } = await openModal()
    await isLoaded()
    await user.click(button('Add products'))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add products')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    await pick(user, /^Example gift box/)
    expect(last().products).toEqual([...LOOK.products, { id: GIFT }])
    expect(last().points).toEqual(LOOK.points)
    await user.click(button('Done'))
    expect(screen.getByRole('main')).toHaveAccessibleName('Edit look')
    expect(button('Add products')).toHaveFocus()
    expect(within(row(3)).getByText('Unplaced')).toBeVisible()
  })

  it('adds to a point and to the look at once', async () => {
    serve()
    const { user, last } = await openModal()
    await isLoaded()
    press(700, 200)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 2')
    // What is picked is what the point has.
    expect(screen.getByRole('button', { name: /^1 picked/ })).toBeVisible()
    await pick(user, /^Example gift box/)
    expect(last().products.at(-1)).toEqual({ id: GIFT })
    expect(last().points[1]?.products).toEqual([SHIRT, GIFT])
    await user.keyboard('{Escape}')
    expect(screen.getByRole('main')).toHaveAccessibleName('Edit look')
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toBeVisible()
    expect(
      inCard().getByRole('button', { name: 'Add from Centra' }),
    ).toHaveFocus()
  })

  it('makes a new point with the first one, also after it is taken out again', async () => {
    serve()
    const { user, last } = await openModal({ content: EMPTY })
    press(500, 100)
    expect(inCard().getByText(/^The look has no products yet/)).toBeVisible()
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 1')
    await pick(user, /^Example shirt/)
    expect(last().points).toEqual([{ x: 50, y: 20, products: [SHIRT] }])
    await pick(user, /^Example shirt/)
    expect(last().points).toEqual([])
    expect(last().products).toEqual([{ id: SHIRT }])
    await pick(user, /^Example trousers/)
    expect(last().points).toEqual([{ x: 50, y: 20, products: [TROUSERS] }])
    await user.click(button('Done'))
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
  })
})

describe('the most products', () => {
  it('are explained in place, and the ones of the look can still be placed', async () => {
    serve()
    const { last } = await openModal({ options: { max: '3' } })
    await isLoaded()
    const why = '3 of 3 products. Remove one to add another.'
    expect(screen.getByText(why)).toBeVisible()
    expect(button('Add products')).toBeDisabled()
    expect(button('Add products')).toHaveAccessibleDescription(why)
    press(500, 100)
    expect(
      inCard().getByRole('button', { name: 'Add from Centra' }),
    ).toBeDisabled()
    expect(inCard().getByText(why)).toBeVisible()
    tick(OUTFIT)
    expect(last().points).toHaveLength(3)
  })

  it('say how many to remove when there are more', async () => {
    serve()
    await openModal({ options: { max: '1' } })
    expect(
      screen.getByText('Only 1 product is allowed. Remove 2.'),
    ).toHaveClass('text-destructive')
  })

  it('stop the picker of a point, but not for the ones of the look', async () => {
    serve()
    const { user, last } = await openModal({ options: { max: '4' } })
    await isLoaded()
    expect(screen.getByText('3 of 4 products, 1 unplaced')).toBeVisible()
    press(700, 200)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    const found = await results()
    const box = (name: RegExp) => within(found).getByRole('checkbox', { name })
    await user.click(box(/^Example gift box/))
    expect(last().products).toHaveLength(4)
    expect(
      screen.getAllByText('4 of 4 products. Remove one to add another.')[0],
    ).toBeVisible()
    const other = within(found)
      .getAllByRole('checkbox')
      .find((one) => one.ariaDisabled === 'true')
    if (other) {
      await user.click(other)
      expect(last().products).toHaveLength(4)
    }
    await user.click(box(/^Example outfit/))
    expect(last().points[1]?.products).toEqual([SHIRT, GIFT, OUTFIT])
  })
})

describe('a missing product', () => {
  const MISSING = 9999
  const content = {
    ...LOOK,
    products: [{ id: MISSING }, ...LOOK.products],
    points: [{ x: 10, y: 10, products: [MISSING, SHIRT] }],
  }

  it('is marked in the list, in its card and on its point, and can be removed', async () => {
    serve()
    const { user, last } = await openModal({ content })
    await says('4 products, 2 unplaced, 1 missing')
    expect(
      within(row(0)).getAllByText('Missing in Centra')[0],
    ).toBeInTheDocument()
    expect(point(1)).toHaveAccessibleName(/\. 1 missing$/)
    press(100, 50)
    expect(inCard().getAllByText('Missing in Centra')[0]).toBeInTheDocument()
    await user.click(button(`Remove Product ${MISSING}`))
    expect(last().products).toEqual(LOOK.products)
    expect(last().points[0]?.products).toEqual([SHIRT])
    expect(point(1)).not.toHaveAccessibleName(/missing/)
  })
})

describe('nothing yet', () => {
  it('says what to do without products, and picks the first ones', async () => {
    serve()
    const { user, last } = await openModal({ content: EMPTY })
    expect(screen.getByText('No products yet')).toBeVisible()
    expect(
      screen.getByText(
        'Pick the ones that appear in the image. Then press the image where each one is.',
      ),
    ).toBeVisible()
    expect(screen.getByText('0 products')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'No points yet' })).toBeVisible()
    noButton('Add products')
    await user.click(button('Pick products'))
    const found = await results()
    await user.click(
      within(found).getByRole('checkbox', { name: /^Example shirt/ }),
    )
    expect(last().products).toEqual([{ id: SHIRT }])
    await user.click(button('Done'))
    expect(screen.getByRole('heading', { name: 'Products' })).toHaveFocus()
  })

  it('says nothing of the image in the list view', async () => {
    serve()
    await openModal({ content: { ...EMPTY, view: 'list' } })
    expect(
      screen.getByText('Pick the ones that appear in the image.'),
    ).toBeVisible()
    expect(
      screen.getByText('Shoppers see the products in this order.'),
    ).toBeVisible()
  })

  it('says how to place the products when none is', async () => {
    serve()
    await openModal({ content: UNPLACED })
    expect(screen.getByRole('heading', { name: 'No points yet' })).toBeVisible()
    expect(
      screen.getByText(
        'Press the image where a product is, or drag one there.',
      ),
    ).toBeVisible()
    expect(screen.getByText('3 products, 3 unplaced')).toBeVisible()
  })
})

describe('an error', () => {
  it('leaves the rows and the points, which still change, and tries again', async () => {
    const network = serve()
    const { answer } = network
    const waiting: (() => void)[] = []
    network.answer = () =>
      new Promise((_, reject) => {
        waiting.push(() => reject(new TypeError('Failed to fetch')))
      })
    const { user, last } = await openModal()
    act(() => {
      for (const stop of waiting) stop()
    })
    await says(STOPPED.down)
    expect(point(2)).toBeVisible()
    expect(within(row(0)).getByText('Product 101')).toBeVisible()
    press(500, 100)
    tick(OUTFIT)
    expect(last().points).toHaveLength(3)
    await user.keyboard('{Escape}')

    network.answer = noAnswer
    await user.click(button('Try again'))
    // A second press does nothing until the first one is answered.
    await wait(600)
    expect(button('Try again')).toHaveFocus()
    network.answer = answer
    await user.click(button('Try again'))
    await isLoaded()
    await says('3 products')
    expect(screen.getByRole('heading', { name: 'Products' })).toHaveFocus()
  })

  it('of the image leaves its points, which can still be moved', async () => {
    serve()
    const { last } = await openModal({
      content: {
        ...LOOK,
        image: { id: 1, filename: 'https://example.com/gone.jpg' },
      },
    })
    fireEvent.error(
      document.querySelector('[data-slot=image-stage] img') as Element,
    )
    expect(screen.getByText(/^The image can’t be loaded/)).toHaveClass(
      'text-destructive',
    )
    fireEvent.keyDown(point(1), { key: 'ArrowLeft' })
    fireEvent.keyUp(point(1), { key: 'ArrowLeft' })
    expect(last().points[0]).toMatchObject({ x: 23.5, y: 61 })
  })
})

describe('with the keyboard', () => {
  it('makes a point where the cross is, and ticks one product after another', async () => {
    serve()
    const { user, last } = await openModal()
    await isLoaded()
    const image = screen.getByRole('application')
    expect(image).toHaveAccessibleName('Image of the look, table.jpg')
    expect(image).toHaveAccessibleDescription(/It is 50% across, 50% down\.$/)
    image.focus()
    await user.keyboard('{ArrowLeft}{Shift>}{ArrowUp}{ArrowUp}{/Shift}')
    await heard('49% across, 40% down')
    await user.keyboard('{Enter}')
    expect(inCard().getByRole('heading')).toHaveFocus()
    await user.tab()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toHaveAttribute(
      'data-choice',
      String(OUTFIT),
    )
    await user.keyboard('{Enter}')
    // The one that takes its place.
    expect(document.activeElement).toHaveAttribute('data-choice', String(SHIRT))
    await user.keyboard(' ')
    expect(last().points[2]).toEqual({
      x: 49,
      y: 40,
      products: [OUTFIT, SHIRT],
    })
    await user.keyboard('{Escape}')
    expect(point(3)).toHaveFocus()
    expect(screen.getByRole('main')).toHaveAccessibleName('Edit look')
  })

  it('moves a point with the arrows, and saves it once they stop', async () => {
    serve()
    const { user, last, saved } = await openModal()
    point(2).focus()
    await user.keyboard('{ArrowRight>3}')
    expect(saved).toEqual([])
    await heard('73% across, 40% down')
    await user.keyboard('{/ArrowRight}')
    expect(saved).toHaveLength(1)
    expect(last().points[1]).toEqual({ x: 73, y: 40, products: [SHIRT] })
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(last().points[1]).toMatchObject({ x: 73, y: 45 })
    expect(point(2)).toHaveFocus()
  })

  it('opens a point with Enter, and removes it with Delete', async () => {
    serve()
    const { user, last } = await openModal()
    point(1).focus()
    await user.keyboard('{Enter}')
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toHaveFocus()
    await user.keyboard('{Escape}{Delete}')
    expect(last().points).toEqual([PLACED[1]])
    expect(screen.getByRole('application')).toHaveFocus()
  })
})

it('the undo of a product goes on in the field when the modal closes', async () => {
  serve()
  const { user, saved } = await openModal()
  await isLoaded()
  await user.click(button(`Remove ${NAMES.shirt}`))
  await user.click(button('Done'))
  await says(`${NAMES.shirt} removed`)
  await undo(user)
  expect(saved.at(-1)).toEqual(LOOK)
})

it('without an image there is nothing to edit', async () => {
  serve()
  leavePlace('opening')
  const page = open({ content: LOOK })
  await page.user.click(button('Edit look'))
  await screen.findByRole('main')
  act(() => page.change({ content: null }))
  expect(await screen.findByText('There is no image yet')).toBeVisible()
})
