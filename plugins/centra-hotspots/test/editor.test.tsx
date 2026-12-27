// What an editor does in the modal, with the keyboard and the pointer. What needs
// real sizes, such as dragging, is in editor.browser.test.tsx.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { leavePlace } from 'ui/lib/previous-page'
import { STOPPED } from 'ui/lib/proxy'
import { describe, expect, it, vi } from 'vitest'
import type { Look } from '../src/look'
import { never, noAnswer, PROXY, passMinute, serve } from './network'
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

/** Where only one pane fits. Nothing has a size here, which is a wide modal. */
const onPhone = () =>
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(352)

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
/** One step of a pointer, with what a test changes of it. */
const point1 = { x: 245, y: 305 }
const pointer = (
  type: 'pointerDown' | 'pointerMove' | 'pointerUp',
  x: number,
  y: number,
  changes: object = {},
) =>
  fireEvent[type](stage(), {
    clientX: x,
    clientY: y,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    ...changes,
  })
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

  it('is another point, also with the same products as one that is there', async () => {
    serve()
    await openModal()
    await isLoaded()
    press(500, 100)
    tick(SHIRT)
    expect(point(3)).toHaveAttribute('aria-expanded', 'true')
    expect(point(2)).toHaveAttribute('aria-expanded', 'false')
    expect(inCard().getByRole('heading', { name: 'Point 3' })).toBeVisible()
  })

  it.each([
    ['another button of the mouse', { button: 2 }],
    ['a second finger', { isPrimary: false }],
  ])('is not made by %s', async (_, changes) => {
    serve()
    await openModal()
    pointer('pointerDown', 500, 100, changes)
    pointer('pointerUp', 500, 100, changes)
    expect(card()).toBeNull()
  })

  it('is not made by what ends far away, or by another finger', async () => {
    serve()
    await openModal()
    pointer('pointerDown', 500, 100)
    pointer('pointerUp', 500, 100, { pointerId: 2 })
    expect(card()).toBeNull()
    pointer('pointerUp', 540, 100)
    expect(card()).toBeNull()
  })

  it('can be made by a screen reader, which clicks without a press', async () => {
    serve()
    await openModal()
    fireEvent.click(screen.getByRole('application'), { detail: 1 })
    expect(inCard().getByRole('heading')).toHaveTextContent('What is here?')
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

describe('a point that is pressed or dragged', () => {
  it('opens after a move that is too short for a drag', async () => {
    serve()
    const { saved } = await openModal()
    const { x, y } = point1
    pointer('pointerDown', x, y)
    pointer('pointerMove', x + 2, y)
    pointer('pointerUp', x + 2, y)
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
    expect(saved).toEqual([])
  })

  it('needs a longer move with a finger, and hears a press from farther', async () => {
    serve()
    const { saved } = await openModal()
    const [x, y] = [point1.x + 24, point1.y]
    const finger = { pointerType: 'touch' }
    pointer('pointerDown', x, y, finger)
    pointer('pointerMove', x + 5, y, finger)
    pointer('pointerUp', x + 5, y, finger)
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
    expect(saved).toEqual([])
  })

  it('is not under a press of the mouse 24 px away', async () => {
    serve()
    await openModal()
    press(point1.x + 24, point1.y)
    expect(inCard().getByRole('heading')).toHaveTextContent('What is here?')
  })

  it('is the nearest one, and not the first', async () => {
    serve()
    await openModal({
      content: {
        ...LOOK,
        points: [
          { x: 50, y: 50, products: [SHIRT] },
          { x: 51.5, y: 50, products: [TROUSERS] },
        ],
      },
    })
    press(513, 250)
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toBeVisible()
  })

  it('only follows its own pointer', async () => {
    serve()
    const { saved } = await openModal()
    const { x, y } = point1
    pointer('pointerDown', x, y)
    pointer('pointerMove', x + 200, y, { pointerId: 2 })
    pointer('pointerUp', x, y)
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
    expect(saved).toEqual([])
  })

  it('saves nothing when it is left where it was', async () => {
    serve()
    const { saved } = await openModal()
    const { x, y } = point1
    pointer('pointerDown', x, y)
    pointer('pointerMove', x + 100, y)
    pointer('pointerMove', x, y)
    pointer('pointerUp', x, y)
    expect(card()).toBeNull()
    expect(saved).toEqual([])
  })

  it('goes on being dragged when a key other than Escape is pressed', async () => {
    serve()
    const { pointsNow } = await openModal()
    const { x, y } = point1
    pointer('pointerDown', x, y)
    pointer('pointerMove', x + 100, y)
    fireEvent.keyDown(document.body, { key: 'Shift' })
    pointer('pointerUp', x + 100, y)
    expect(pointsNow()[0]).toMatchObject({ x: 34.5, y: 61 })
  })

  it('closes its card with a press on the image, and makes no other', async () => {
    serve()
    const { saved } = await openModal()
    press(point1.x, point1.y)
    press(900, 450)
    expect(card()).toBeNull()
    expect(screen.getByRole('heading', { name: '2 points' })).toBeVisible()
    expect(saved).toEqual([])
  })

  it('opens with the click of a screen reader', async () => {
    serve()
    await openModal()
    fireEvent.click(point(2), { detail: 1 })
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toBeVisible()
  })

  it('opens with the keyboard right after a press', async () => {
    serve()
    const { user } = await openModal()
    press(point1.x, point1.y)
    await user.keyboard('{Escape}{Enter}')
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
  })

  it('stays open when the other one in its place goes away', async () => {
    serve()
    const { user, last } = await openModal({
      content: {
        ...LOOK,
        points: [
          { x: 50, y: 50, products: [SHIRT] },
          { x: 50, y: 50, products: [TROUSERS] },
        ],
      },
    })
    await isLoaded()
    press(500, 250)
    press(500, 250)
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toBeVisible()
    await user.click(button(`Remove ${NAMES.shirt}`))
    expect(last().points).toEqual([{ x: 50, y: 50, products: [TROUSERS] }])
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toBeVisible()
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
      screen.getByText('The 2 points are kept, but not shown.'),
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
    // Neither the card that was open nor what was pressed meanwhile.
    expect(card()).toBeNull()
    // The image has its name once, and its pictures none.
    expect(within(stage() as HTMLElement).queryByRole('img')).toBeNull()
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

it('the view that an installer fixes meanwhile closes the card', async () => {
  serve()
  const { change } = await openModal()
  press(point1.x, point1.y)
  act(() => change({ options: { proxyUrl: PROXY, view: 'list' } }))
  expect(card()).toBeNull()
})

it('a point that is alone is kept in the list view too', async () => {
  serve()
  await openModal({
    content: { ...LOOK, view: 'list', points: LOOK.points.slice(0, 1) },
  })
  expect(screen.getByText('The point is kept, but not shown.')).toBeVisible()
})

it('the place of the image has its shape before the file is there', async () => {
  serve()
  await openModal()
  expect(stage()).toHaveStyle({ aspectRatio: '1.5' })
})

it('the points can’t be moved in the list view, where nobody sees them', async () => {
  serve()
  const { saved } = await openModal({ content: { ...LOOK, view: 'list' } })
  const { x, y } = point1
  pointer('pointerDown', x, y)
  pointer('pointerMove', x + 100, y)
  pointer('pointerUp', x + 100, y)
  expect(saved).toEqual([])
})

describe('the handle of the only product', () => {
  const content = { ...LOOK, products: [{ id: SHIRT }], points: [] }
  const handle = () => button(/^Move Example shirt/)

  it('drags it to the image, when the image is next to it', async () => {
    serve()
    await openModal({ content })
    await isLoaded()
    expect(handle()).toBeEnabled()
  })

  it('does nothing in the list view', async () => {
    serve()
    await openModal({ content: { ...content, view: 'list' } })
    await isLoaded()
    expect(handle()).toBeDisabled()
  })

  it('does nothing where only one pane fits', async () => {
    serve()
    onPhone()
    await openModal({ content })
    await isLoaded()
    expect(handle()).toBeDisabled()
  })
})

describe('on a phone', () => {
  const tab = (name: string) => screen.getByRole('tab', { name })

  it('has the products and the image in tabs, and a number opens its point', async () => {
    serve()
    onPhone()
    const { user } = await openModal()
    await isLoaded()
    expect(tab('Products')).toHaveAttribute('aria-selected', 'true')
    await user.click(within(row(0)).getByRole('button', { name: 'Point 2' }))
    expect(tab('Image')).toHaveAttribute('aria-selected', 'true')
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toHaveFocus()
    expect(
      screen.getByText('1 unplaced. Press the image to add a point.'),
    ).toBeVisible()

    await user.click(tab('Products'))
    await user.click(tab('Image'))
    expect(card()).toBeNull()
  })

  it('says only how to add a point when every product has one', async () => {
    serve()
    onPhone()
    const { user } = await openModal({
      content: { ...LOOK, products: LOOK.products.slice(0, 2) },
    })
    await user.click(tab('Image'))
    expect(screen.getByText('Press the image to add a point.')).toBeVisible()
  })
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

describe('the picker of a point', () => {
  const pick = async (user: User, name: RegExp) =>
    user.click(within(await results()).getByRole('checkbox', { name }))

  it('says the number that a new point will have, and its new one', async () => {
    serve()
    const { user, last } = await openModal()
    await isLoaded()
    press(500, 100)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 3')
    await user.click(button('Done'))
    await user.keyboard('{Escape}')

    // The first point goes away with its products, and is then made as the last.
    press(point1.x, point1.y)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 1')
    await pick(user, /^Example shirt/)
    await pick(user, /^Example trousers/)
    expect(last().points).toEqual([PLACED[1]])
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 2')
    await pick(user, /^Example gift box/)
    expect(last().points[1]).toEqual({ x: 24.5, y: 61, products: [GIFT] })
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 2')
    await user.click(button('Done'))
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toBeVisible()
  })

  it.each([
    ['the look', () => button('Add products')],
    [
      'a point',
      () => {
        press(point1.x, point1.y)
        return inCard().getByRole('button', { name: 'Add from Centra' })
      },
    ],
  ])(
    'or of the look orders and removes what is picked: %s',
    async (what, opener) => {
      serve()
      const { user, last } = await openModal()
      await isLoaded()
      await user.click(opener())
      await results()
      const ofPoint = what === 'a point'
      const now = () =>
        ofPoint
          ? last().points[0]?.products
          : last().products.map(({ id }) => id)
      const picked = within(screen.getByRole('region', { name: 'Selection' }))
      await user.type(
        picked.getByRole('textbox', { name: `Position of ${NAMES.shirt}` }),
        '{Control>}a{/Control}1{Enter}',
      )
      if (ofPoint) expect(now()).toEqual([SHIRT, TROUSERS])
      const trousers = picked.getByRole('textbox', {
        name: /^Position of Example trousers/,
      })
      await user.type(trousers, '{Control>}a{/Control}1{Enter}')
      expect(now()?.[0]).toBe(TROUSERS)
      await user.click(
        picked.getByRole('button', { name: `Remove ${NAMES.shirt}` }),
      )
      expect(now()).not.toContain(SHIRT)
      expect(last().products.some(({ id }) => id === SHIRT)).toBe(ofPoint)
    },
  )

  it('gives the names of what is picked, without asking for them again', async () => {
    const network = serve()
    const { user } = await openModal()
    await isLoaded()
    await user.click(button('Add products'))
    await results()
    network.answer = never
    await pick(user, /^Example gift box/)
    await user.click(button('Done'))
    expect(within(row(3)).getByText('Example gift box')).toBeVisible()
  })

  it('doesn’t open the keyboard of a touch screen', async () => {
    serve()
    const { user } = await openModal()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('coarse'),
      addEventListener() {},
      removeEventListener() {},
    }))
    await user.click(button('Add products'))
    expect(screen.getByRole('searchbox')).not.toHaveFocus()
    expect(screen.getByRole('main')).toContainElement(
      document.activeElement as HTMLElement,
    )
  })
})

describe('the most products', () => {
  it('stop the picker of the look too', async () => {
    serve()
    const { user, last } = await openModal({
      content: { ...LOOK, products: LOOK.products.slice(0, 2) },
      options: { max: '3' },
    })
    await isLoaded()
    await user.click(button('Add products'))
    const found = await results()
    const box = (name: RegExp) => within(found).getByRole('checkbox', { name })
    await user.click(box(/^Example gift box/))
    expect(box(/^Example outfit/)).toHaveAttribute('aria-disabled', 'true')
    await user.click(box(/^Example outfit/))
    expect(last().products).toHaveLength(3)

    // An undo can bring back one too many.
    await user.click(box(/^Example gift box/))
    await user.click(box(/^Example outfit/))
    await undo(user)
    expect(last().products).toHaveLength(4)
    expect(screen.getByText('. Remove 1.')).toBeVisible()
  })

  it('leave the focus in the list or the card, whose buttons are disabled', async () => {
    serve()
    const { user } = await openModal({
      content: { ...LOOK, products: LOOK.products.slice(0, 2) },
      options: { max: '3' },
    })
    await isLoaded()
    const pickLast = async (opener: HTMLElement) => {
      await user.click(opener)
      const found = await results()
      await user.click(
        within(found).getByRole('checkbox', { name: /^Example gift box/ }),
      )
      await user.keyboard('{Escape}')
      expect(opener).toBeDisabled()
    }
    await pickLast(button('Add products'))
    expect(screen.getByRole('heading', { name: 'Products' })).toHaveFocus()

    await user.click(button(/^Remove Example gift box/))
    press(point1.x, point1.y)
    await pickLast(inCard().getByRole('button', { name: 'Add from Centra' }))
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toHaveFocus()
  })

  it('leave the focus in the card after the last product is ticked', async () => {
    serve()
    await openModal({ options: { max: '3' } })
    await isLoaded()
    press(point1.x, point1.y)
    inCard().getByRole('checkbox').focus()
    tick(OUTFIT)
    expect(inCard().queryAllByRole('checkbox')).toEqual([])
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toHaveFocus()
  })

  it('are explained in place, and the ones of the look can still be placed', async () => {
    serve()
    const { last } = await openModal({ options: { max: '3' } })
    await isLoaded()
    const why = '3 of 3 products. Remove 1 to add more.'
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
    const { user, last } = await openModal({
      content: { ...LOOK, products: LOOK.products.slice(0, 2) },
      options: { max: '3' },
    })
    await isLoaded()
    expect(screen.getByText('2 of 3 products')).toBeVisible()
    press(700, 200)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    // The limit is of the look, and not of the point.
    expect(
      within(screen.getByRole('region', { name: 'Selection' })).getByText(
        '1 product',
      ),
    ).toBeVisible()
    const found = await results()
    const box = (name: RegExp) => within(found).getByRole('checkbox', { name })
    await user.click(box(/^Example gift box/))
    expect(last().products).toHaveLength(3)
    expect(
      screen.getAllByText('3 of 3 products. Remove 1 to add more.')[0],
    ).toBeVisible()
    expect(box(/^Example outfit/)).toHaveAttribute('aria-disabled', 'true')
    await user.click(box(/^Example outfit/))
    expect(last().products).toHaveLength(3)
    await user.click(box(/^Example trousers/))
    expect(last().points[1]?.products).toEqual([SHIRT, GIFT, TROUSERS])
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
  /** The proxy stops after the modal opened, which an error in the field prevents. */
  const openAndStop = async (story: Story = {}) => {
    const network = serve()
    const { answer } = network
    const waiting: (() => void)[] = []
    network.answer = () =>
      new Promise((_, reject) => {
        waiting.push(() => reject(new TypeError('Failed to fetch')))
      })
    const page = await openModal(story)
    act(() => {
      for (const stop of waiting) stop()
    })
    await says(STOPPED.down)
    return { ...page, network, answer }
  }

  it('leaves the rows and the points, which still change, and tries again', async () => {
    const { user, last, network, answer } = await openAndStop()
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

  it('of too many requests says so, until the minute ends', async () => {
    const network = serve()
    await network.reachLimit()
    // With an error in the field, the modal wouldn't open.
    const { answer } = network
    const { promise, resolve } = Promise.withResolvers<void>()
    network.answer = async (request) => {
      await promise
      return answer(request)
    }
    const { user } = await openModal()
    resolve()
    await says('Too many requests.')
    passMinute()
    await user.click(button('Try again'))
    await isLoaded()
    await says('3 products, 1 unplaced')

    await network.reachLimit()
    await user.click(button('Add products'))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Too many requests. Try again in a minute.')
    passMinute()
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('254 products')).toBeVisible()
  })

  it('has the limit under the list, which it takes the place of', async () => {
    const why = '3 of 3 products. Remove 1 to add more.'
    await openAndStop({ options: { max: '3' } })
    expect(screen.getByText(why)).toBeVisible()
    expect(button('Add products')).toBeDisabled()
    expect(button('Add products')).toHaveAccessibleDescription(why)
  })

  it('says in red under the list how many to remove', async () => {
    await openAndStop({ options: { max: '2' } })
    expect(
      screen.getByText('Only 2 products are allowed. Remove 1.'),
    ).toHaveClass('text-destructive')
  })

  it('has no limit under the list before it is reached', async () => {
    await openAndStop({ options: { max: '4' } })
    expect(screen.queryByText(/of 4 products/)).toBeNull()
    expect(button('Add products')).toBeEnabled()
  })

  it('that trying again can’t correct has no "Try again"', async () => {
    const { user, network } = await openAndStop()
    network.answer = async () =>
      Response.json({ error: { code: 'misconfigured' } }, { status: 500 })
    await user.click(button('Try again'))
    await says(STOPPED.settings)
    noButton('Try again')
    // The button is gone, and the focus isn't lost with it.
    expect(screen.getByRole('heading', { name: 'Products' })).toHaveFocus()
  })

  it('that goes away leaves the focus where the editor took it', async () => {
    const { user, network, answer } = await openAndStop()
    let go = () => {}
    const waiting = new Promise<void>((resolve) => {
      go = resolve
    })
    network.answer = async (request) => {
      await waiting
      return answer(request)
    }
    await user.click(button('Try again'))
    act(() => point(2).focus())
    act(go)
    await isLoaded()
    expect(point(2)).toHaveFocus()
  })

  it('of an option takes the place of the editor', async () => {
    serve()
    const { change } = await openModal()
    act(() => change({ options: { proxyUrl: PROXY, view: 'grid' } }))
    expect(await screen.findByText('The look can’t be shown')).toBeVisible()
    expect(document.querySelector('[data-slot=image-stage]')).toBeNull()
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

  it('saves a point that the arrows moved when the focus leaves it', async () => {
    serve()
    const { last, saved } = await openModal()
    fireEvent.keyDown(point(1), { key: 'ArrowRight' })
    fireEvent.keyUp(point(2), { key: 'ArrowRight' })
    expect(saved).toEqual([])
    fireEvent.blur(point(1))
    expect(last().points[0]).toMatchObject({ x: 25.5, y: 61 })
  })

  it('makes a point with the space bar, and removes one with Backspace', async () => {
    serve()
    const { user, last } = await openModal()
    screen.getByRole('application').focus()
    await user.keyboard(' ')
    expect(inCard().getByRole('heading')).toHaveTextContent('What is here?')
    await user.keyboard('{Escape}')
    point(1).focus()
    await user.keyboard('{Backspace}')
    expect(last().points).toEqual([PLACED[1]])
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

it('a point that is removed while an arrow moves it comes back where it was', async () => {
  serve()
  const { user, last } = await openModal()
  fireEvent.keyDown(point(2), { key: 'ArrowRight', shiftKey: true })
  expect(point(2)).toHaveAccessibleName(/^Point 2, 75% across/)
  fireEvent.keyDown(point(2), { key: 'Delete' })
  await says('Point 2 removed')
  await undo(user)
  expect(last().points).toEqual(PLACED)
  expect(point(2)).toHaveAccessibleName(/^Point 2, 70% across/)
})

describe('when the look changes from outside', () => {
  /** The same points, or some of them, with another product in the look. */
  const outside = (points: Look['points'] = PLACED) => ({
    content: {
      ...LOOK,
      products: [...LOOK.products, { id: GIFT }],
      points,
    },
  })

  it('an open card stays, with the focus', async () => {
    serve()
    const { change } = await openModal()
    press(700, 200)
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toHaveFocus()
    act(() => change(outside()))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(4)
    expect(inCard().getByRole('heading', { name: 'Point 2' })).toHaveFocus()
    // The one before it is gone.
    act(() => change(outside(PLACED.slice(1))))
    expect(inCard().getByRole('heading', { name: 'Point 1' })).toHaveFocus()
  })

  it('a point keeps the focus, also when another one is put before it', async () => {
    serve()
    const { change } = await openModal()
    point(1).focus()
    act(() => change(outside([{ x: 5, y: 5, products: [GIFT] }, ...PLACED])))
    expect(point(2)).toHaveFocus()
  })

  it('an open picker still picks for its point', async () => {
    serve()
    const { user, change, pointsNow } = await openModal()
    press(700, 200)
    await user.click(inCard().getByRole('button', { name: 'Add from Centra' }))
    act(() => change(outside()))
    expect(screen.getByRole('main')).toHaveAccessibleName('Add to point 2')
    const [option] = await screen.findAllByRole('checkbox', { checked: false })
    await user.click(option as HTMLElement)
    expect(pointsNow()).toHaveLength(2)
    expect(pointsNow()[1]?.products).toHaveLength(2)
  })

  it.each([
    [
      'the list',
      () => {},
      () => screen.getByRole('heading', { name: 'Products' }),
    ],
    ['the image, on a phone', onPhone, () => screen.getByRole('application')],
  ])(
    'a picker closes with its point, and the focus goes to %s',
    async (_, prepare, target) => {
      serve()
      prepare()
      const { user, change } = await openModal()
      const tab = screen.queryByRole('tab', { name: 'Image' })
      if (tab) await user.click(tab)
      press(700, 200)
      await user.click(
        inCard().getByRole('button', { name: 'Add from Centra' }),
      )
      act(() => change(outside(PLACED.slice(0, 1))))
      expect(screen.getByRole('main')).toHaveAccessibleName('Edit look')
      expect(target()).toHaveFocus()
    },
  )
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
