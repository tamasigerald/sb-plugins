import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { leave, leaveFieldHeight, leavePlace } from 'ui/lib/previous-page'
import { FIELD_NOTICE } from 'ui/lib/toast'
import { describe, expect, it, vi } from 'vitest'
import { version } from '../package.json'
import { App } from '../src/app'
import {
  type Answer,
  never,
  noAnswer,
  PROXY,
  passMinute,
  serve,
} from './network'
import {
  assetOf,
  button,
  CHAIR,
  heard,
  image,
  LOOK,
  noButton,
  open,
  points,
  TABLE,
  wait,
} from './open'
import { openStory, type Story } from './storyblok'

const NO_IMAGE = /^Choose an image /
const says = (text: string | RegExp) =>
  waitFor(() => expect(screen.getByText(text)).toBeVisible())
/** What the red of a text and its icon say, for who sees them. */
const isRed = (text: string | RegExp) =>
  screen.getByText(text).closest('p')?.classList.contains('text-destructive')
const EMPTY_LOOK = { ...LOOK, products: [], points: [] }
const UNPLACED = { ...LOOK, points: [] }

describe('the first render', () => {
  it('has the image, the points and the counts, before the proxy answers', () => {
    serve().answer = never
    const { saved } = open({ content: LOOK })
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    expect(points()).toEqual([
      'Point 1: Product 102 and Product 101',
      'Point 2: Product 101',
    ])
    expect(screen.getByText('3 products, 1 unplaced')).toBeVisible()
    expect(button('Edit look')).toHaveAccessibleDescription(
      '3 products, 1 unplaced 2 placed on 2 points. The store shows unplaced ones only in its list.',
    )
    expect(button('Change image')).toBeEnabled()
    expect(saved).toEqual([])
  })

  /** With what the page before left, if there was one. */
  const beforeStoryblok = (leave = () => {}) => {
    openStory()
    leave()
    vi.stubGlobal('parent', { postMessage() {} })
    return render(<App />).container
  }

  it('has the place of the field before Storyblok answers', () => {
    const container = beforeStoryblok()
    expect(container.querySelector('[data-slot=field]')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('has the height that the field had, when the modal closes', () => {
    vi.spyOn(document.body, 'clientHeight', 'get').mockReturnValue(420)
    const container = beforeStoryblok(() => {
      leaveFieldHeight()
      leavePlace('modal')
    })
    expect(container.querySelector('[data-slot=field] > *')).toHaveStyle({
      height: '420px',
    })
  })

  it('has nothing of the field when the modal opens', () => {
    const container = beforeStoryblok(() => leavePlace('opening'))
    expect(container).toBeEmptyDOMElement()
  })

  it('says the names of the products once they arrive, and saves nothing', async () => {
    serve()
    const { saved } = open({ content: LOOK })
    await waitFor(() =>
      expect(points()[1]).toBe('Point 2: Example shirt, Blue'),
    )
    expect(saved).toEqual([])
  })
})

describe('without an image', () => {
  it('says what to do, and saves the one that is chosen', async () => {
    serve()
    const { user, choose, saved } = open()
    expect(button(NO_IMAGE)).toHaveAccessibleName(
      'Choose an image Then link it to the products that appear in it',
    )
    await user.click(button(NO_IMAGE))
    await choose(assetOf(TABLE))
    expect(saved).toEqual([
      { format: 1, view: 'list', image: TABLE, products: [], points: [] },
    ])
    // The button that was pressed is gone, and this is the next step.
    expect(button('Pick products')).toHaveFocus()
    await heard('Image added')
  })

  it('starts with the view that the store has', async () => {
    serve()
    const { user, choose, saved } = open({ options: { view: 'points' } })
    await user.click(button(NO_IMAGE))
    await choose(assetOf(TABLE))
    expect(saved).toEqual([{ ...EMPTY_LOOK, view: 'points' }])
  })

  it('stays as it was when the selector is closed, and opens it again', async () => {
    serve()
    const { user, choose, saved, events } = open()
    await user.click(button(NO_IMAGE))
    await wait()
    expect(saved).toEqual([])
    await user.click(button(NO_IMAGE))
    expect(events.filter((one) => one === 'showAssetModal')).toHaveLength(2)
    await choose(assetOf(CHAIR))
    expect(saved).toMatchObject([{ image: CHAIR }])
  })
})

describe('without products', () => {
  it('says what to do next, which opens the modal', async () => {
    serve()
    const { user, saved } = open({ content: EMPTY_LOOK })
    expect(screen.getByText('No products yet')).toBeVisible()
    expect(
      screen.getByText('Pick the ones that appear in the image'),
    ).toBeVisible()
    expect(points()).toEqual([])
    expect(screen.queryByRole('list', { name: 'Points' })).toBeNull()
    await user.click(button('Pick products'))
    expect(await screen.findByRole('main')).toBeVisible()
    expect(saved).toEqual([])
  })
})

describe('changing the image without points', () => {
  it('saves it with the same products, and asks nothing', async () => {
    serve()
    const { user, choose, saved } = open({ content: UNPLACED })
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([{ ...UNPLACED, image: CHAIR }])
    expect(image()).toHaveAccessibleName('Image of the look, chair.png')
    expect(button('Change image')).toHaveFocus()
    await heard('Image changed')
  })

  it('saves the same file when it has another ID', async () => {
    serve()
    const { user, choose, saved } = open({ content: UNPLACED })
    await user.click(button('Change image'))
    await choose(assetOf({ ...TABLE, id: 99 }))
    expect(saved).toEqual([{ ...UNPLACED, image: { ...TABLE, id: 99 } }])
  })

  it('changes nothing when what the story has can’t be read any more', async () => {
    serve()
    const { user, choose, change, saved } = open({ content: UNPLACED })
    await user.click(button('Change image'))
    change({ content: { format: 2 } })
    await says(/newer version/)
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([])
  })

  it('changes nothing when the selector is closed', async () => {
    serve()
    const { user, saved } = open({ content: UNPLACED })
    await user.click(button('Change image'))
    await wait()
    expect(saved).toEqual([])
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    expect(button('Change image')).toBeEnabled()
  })
})

describe('changing the image with points', () => {
  const change = async (story: Story = {}) => {
    serve()
    const page = open({ content: LOOK, ...story })
    await page.user.click(button('Change image'))
    await page.choose(assetOf(CHAIR))
    return page
  }

  it('asks what to do with them over the new image, and saves nothing', async () => {
    const { saved } = await change()
    const question = screen.getByRole('group', { name: 'Keep the 2 points?' })
    expect(question).toHaveFocus()
    expect(question).toHaveAccessibleDescription(/products stay either way/)
    expect(image()).toHaveAccessibleName('New image, chair.png')
    expect(points()).toHaveLength(2)
    noButton('Edit look')
    noButton('Change image')
    await wait()
    expect(saved).toEqual([])
  })

  it('says one in the singular', async () => {
    await change({ content: { ...LOOK, points: LOOK.points.slice(0, 1) } })
    expect(
      screen.getByRole('group', { name: 'Keep the point?' }),
    ).toHaveAccessibleDescription(/^It keeps its place/)
  })

  it('says that the new one can’t be loaded, before it is saved', async () => {
    const { user, saved } = await change()
    fireEvent.error(image())
    fireEvent.error(image())
    expect(screen.getByRole('group')).toHaveAccessibleDescription(
      /can’t be loaded/,
    )
    expect(isRed(/can’t be loaded/)).toBe(true)
    await user.click(button('Cancel'))
    expect(button('Edit look')).not.toHaveAccessibleDescription(
      /can’t be loaded/,
    )
    expect(saved).toEqual([])
  })

  it('keeps them', async () => {
    const { user, saved } = await change()
    await user.click(button('Keep points'))
    expect(saved).toEqual([{ ...LOOK, image: CHAIR }])
    expect(points()).toHaveLength(2)
    expect(button('Change image')).toHaveFocus()
    await heard('Image changed, with its points')
    noButton('Undo')
  })

  it('removes them, which can be undone, and the products stay', async () => {
    const { user, saved } = await change()
    await user.click(button('Remove points'))
    expect(saved).toEqual([{ ...LOOK, image: CHAIR, points: [] }])
    expect(points()).toEqual([])
    expect(screen.getByText('3 products, 3 unplaced')).toBeVisible()
    expect(button('Change image')).toHaveFocus()
    expect(screen.getByText('2 points removed')).toBeInTheDocument()

    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual({ ...LOOK, image: CHAIR })
    expect(points()).toHaveLength(2)
    await heard('2 points are back')
  })

  it('says one that is back in the singular', async () => {
    const { user } = await change({
      content: { ...LOOK, points: LOOK.points.slice(0, 1) },
    })
    await user.click(button('Remove points'))
    expect(screen.getByText('1 point removed')).toBeInTheDocument()
    await user.click(button('Undo'))
    await heard('1 point is back')
  })

  it('asks no more when someone else removes the points', async () => {
    const { change: write } = await change()
    write({ content: UNPLACED })
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull())
    // Nor when they are back, over an image that was chosen for others.
    write({ content: LOOK })
    await waitFor(() => expect(points()).toHaveLength(2))
    expect(screen.queryByRole('group')).toBeNull()
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
  })

  it('is answered with the keyboard only', async () => {
    serve()
    const { user, choose, saved } = open({ content: LOOK })
    await user.tab()
    expect(button('Change image')).toHaveFocus()
    await user.tab()
    expect(button('Edit look')).toHaveFocus()
    await user.tab({ shift: true })
    await user.keyboard('{Enter}')
    await choose(assetOf(CHAIR))
    for (const name of ['Cancel', 'Remove points', 'Keep points']) {
      await user.tab()
      expect(button(name)).toHaveFocus()
    }
    await user.keyboard(' ')
    expect(saved).toEqual([{ ...LOOK, image: CHAIR }])
    expect(button('Change image')).toHaveFocus()
  })

  it('leaves everything as it was with Cancel', async () => {
    const { user, saved } = await change()
    await user.click(button('Cancel'))
    expect(saved).toEqual([])
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    expect(button('Change image')).toHaveFocus()
    await wait()
    expect(
      document.querySelector('#announcements')?.textContent ?? '',
    ).not.toMatch(/changed/)
  })

  it('asks nothing when it is the same image', async () => {
    serve()
    const { user, choose, saved } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(assetOf(TABLE))
    expect(screen.queryByRole('group')).toBeNull()
    expect(saved).toEqual([])
  })

  it('asks when it is another file with the same ID, as in the Sandbox', async () => {
    serve()
    const { user, choose } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(assetOf({ ...CHAIR, id: TABLE.id }))
    expect(image()).toHaveAccessibleName('New image, chair.png')
  })

  it('can still be undone in the page of the modal, and after it', async () => {
    const { user, saved } = await change()
    await user.click(button('Remove points'))
    const notice = () => screen.getByText('2 points removed').closest('li')
    const [low = ''] = FIELD_NOTICE.toast.split(' ')
    expect(notice()).toHaveClass(low)
    await user.click(button('Edit look'))
    await screen.findByRole('main')
    expect(await screen.findByText('2 points removed')).toBeInTheDocument()
    // There it has room, and not the low place of the field.
    expect(notice()).not.toHaveClass(low)
    await user.click(button('Done'))
    await screen.findByText('3 products, 3 unplaced')
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(saved.at(-1)).toEqual({ ...LOOK, image: CHAIR })
  })
})

describe('the languages of a story', () => {
  const ENGLISH = { ...UNPLACED, image: TABLE }

  it('don’t get the image that was chosen for another one', async () => {
    serve()
    const { user, choose, change, saved } = open({ content: ENGLISH })
    await user.click(button('Change image'))
    change({ language: 'es', content: EMPTY_LOOK })
    await says('No products yet')
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([])
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
  })

  it('don’t get the question of another one', async () => {
    serve()
    const { user, choose, change, saved } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    change({ language: 'es' })
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull())
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    // Nor does it wait in the first one.
    change({ language: 'default' })
    await wait()
    expect(screen.queryByRole('group')).toBeNull()
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    expect(saved).toEqual([])
  })

  it('don’t get the error of a file that was chosen for another one', async () => {
    serve()
    const { user, choose, change } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(null)
    await says(/isn’t an image/)
    change({ language: 'es' })
    await waitFor(() => expect(screen.queryByText(/isn’t an image/)).toBeNull())
    change({ language: 'default' })
    await wait()
    expect(screen.queryByText(/isn’t an image/)).toBeNull()
  })
})

it('the undo of a language is not offered in another one', async () => {
  serve()
  const { user, choose, change } = open({ content: LOOK })
  await user.click(button('Change image'))
  await choose(assetOf(CHAIR))
  await user.click(button('Remove points'))
  expect(button('Undo')).toBeInTheDocument()
  // It has the same look, so only the language says that it is another one.
  change({ language: 'es' })
  await waitFor(() => noButton('Undo'))
})

describe('a file that can’t be the image', () => {
  const PDF = { id: 3, filename: 'https://a.storyblok.com/f/1001/a/list.pdf' }

  it.each([
    ['a document', assetOf(PDF)],
    ['nothing', null],
    ['no address', assetOf({ id: 3, filename: 'table.jpg' })],
    ['a script', assetOf({ id: 3, filename: 'javascript:alert(1)//a.png' })],
  ])('is refused, and the look stays: %s', async (_, asset) => {
    serve()
    const { user, choose, saved } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(asset)
    expect(screen.getByText(/isn’t an image.*JPG, PNG/)).toBeVisible()
    await heard(/isn’t an image/)
    expect(saved).toEqual([])
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')

    // The error is of that file only.
    await user.click(button('Change image'))
    expect(button('Edit look')).not.toHaveAccessibleDescription(
      /isn’t an image/,
    )
  })

  it('is refused as the first one too', async () => {
    serve()
    const { user, choose, saved } = open()
    await user.click(button(NO_IMAGE))
    await choose(assetOf(PDF))
    expect(button(/isn’t an image.*JPG, PNG/)).toBeEnabled()
    await user.click(button(/isn’t an image/))
    await choose(assetOf(TABLE))
    expect(saved).toMatchObject([{ image: TABLE }])
  })
})

describe('the view', () => {
  it.each([
    [
      'points',
      LOOK,
      '3 products, 1 unplaced',
      /^2 placed on 2 points\. The store shows unplaced ones only in its list\.$/,
    ],
    [
      'a point that two products share',
      { ...LOOK, points: LOOK.points.slice(0, 1) },
      '3 products, 1 unplaced',
      /^2 placed on 1 point\. The store/,
    ],
    [
      'points without any',
      UNPLACED,
      '3 products, 3 unplaced',
      /^The store shows unplaced ones only in its list\.$/,
    ],
    [
      'points that have every product',
      { ...LOOK, products: LOOK.products.slice(0, 2) },
      '2 products',
      /Each point opens its own products/,
    ],
    [
      'a list',
      { ...UNPLACED, view: 'list' },
      '3 products',
      /Shoppers see them as a list/,
    ],
    [
      'a list that has points',
      { ...LOOK, view: 'list' },
      '3 products',
      /as a list, without its points/,
    ],
  ])('says what the store shows with %s', (_, content, title, text) => {
    serve()
    open({ content })
    expect(screen.getByText(title)).toBeVisible()
    expect(screen.getByText(text)).toBeVisible()
  })

  it('is the one of the option, which is saved only with a change', async () => {
    serve()
    const { user, choose, saved } = open({
      content: { ...UNPLACED, view: 'points' },
      options: { view: 'list' },
    })
    expect(screen.getByText('3 products')).toBeVisible()
    expect(saved).toEqual([])
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([{ ...UNPLACED, view: 'list', image: CHAIR }])
  })
})

describe('the products', () => {
  const withProducts = (...ids: number[]) => ({
    ...UNPLACED,
    view: 'list',
    products: ids.map((id) => ({ id })),
  })

  it('are counted when Centra no longer has them, and stay', async () => {
    serve()
    const { saved } = open({ content: withProducts(101, 104, 105) })
    await says('2 missing, maybe inactive or outside the proxy’s markets.')
    // The look can be right all the same.
    expect(isRed(/^2 missing/)).toBe(false)
    expect(screen.getByText('3 products')).toBeVisible()
    expect(saved).toEqual([])
  })

  it('can be unplaced and missing at once', async () => {
    serve()
    open({ content: { ...LOOK, products: [...LOOK.products, { id: 104 }] } })
    await says(/^1 missing/)
    expect(screen.getByText('4 products, 2 unplaced')).toBeVisible()
  })

  it.each<[string, Record<string, string>, () => void]>([
    [
      'a broken image',
      {},
      () => {
        fireEvent.error(image())
        fireEvent.error(image())
      },
    ],
    ['a wrong option', { view: 'grid' }, () => {}],
  ])('are still counted as missing with %s', async (_, options, breakIt) => {
    serve()
    const content = { ...LOOK, products: [...LOOK.products, { id: 104 }] }
    open({ content, options })
    breakIt()
    await says('4 products, 2 unplaced, 1 missing')
    expect(screen.queryByText(/^1 missing/)).toBeNull()
  })

  it.each([
    [[101, 102], 'Only 1 product is allowed. Remove 1.'],
    [[101, 104], 'Remove 1. 1 missing, maybe inactive or not sold here.'],
  ])('are too many for the option max: %j', async (ids, text) => {
    serve()
    const { user } = open({
      content: withProducts(...ids),
      options: { max: '1' },
    })
    await says(text)
    expect(isRed(text)).toBe(true)
    await user.click(button('Edit look'))
    expect(await screen.findByRole('main')).toBeVisible()
  })

  it('are saved with the copies of the option save', async () => {
    serve()
    const old = { id: 104, name: 'Old hat' }
    const { user, choose, saved } = open({
      content: { ...UNPLACED, products: [{ id: 101, name: 'Old' }, old] },
      options: { save: 'uri,name' },
    })
    await says(/1 missing/)
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([
      {
        ...UNPLACED,
        image: CHAIR,
        products: [
          { id: 101, uri: 'example-shirt-blue', name: 'Example shirt' },
          old,
        ],
      },
    ])
  })
})

it('an image that doesn’t say its size keeps the place of its address', () => {
  const complaint = vi.spyOn(console, 'error')
  serve()
  open({ content: LOOK })
  // Its width and height are 0 here, as an SVG without them has in Firefox.
  fireEvent.load(image())
  expect(image().parentElement).toHaveStyle({ aspectRatio: '1.5' })
  // React's, about a style that isn't a number.
  expect(complaint).not.toHaveBeenCalled()
})

it('shows an image only once all of it is there', () => {
  serve()
  open({ content: LOOK })
  expect(image()).toHaveClass('opacity-0')
  fireEvent.load(image())
  expect(image()).not.toHaveClass('opacity-0')
})

describe('a file that can have been replaced in Storyblok', () => {
  const COPY = `${TABLE.filename}/m/900x0/filters:no_upscale()?v=`
  const EDITOR_COPY = `${TABLE.filename}/m/2400x0/filters:no_upscale()?v=`
  const loaded = () =>
    document
      .querySelector('[data-slot=look-image] img, [data-slot=image-stage] img')
      ?.getAttribute('src')
  /** The clock of the browser, which goes on while the editor works. */
  const startClock = (start: number) => {
    let now = start
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    return (time: number) => {
      now += time
    }
  }

  it('is asked for once in each visit, also by the modal', async () => {
    const pass = startClock(1_700_000_000_000)
    serve()
    const { user, change } = open({ content: LOOK })
    expect(loaded()).toBe(`${COPY}1700000000000`)
    pass(60_000)
    change({ content: { ...LOOK, points: [] } })
    await says('3 products, 3 unplaced')
    expect(loaded()).toBe(`${COPY}1700000000000`)
    await user.click(button('Edit look'))
    await screen.findByRole('main')
    expect(loaded()).toBe(`${EDITOR_COPY}1700000000000`)
    pass(60_000)
    await user.click(button('Done'))
    await waitFor(() => expect(button('Edit look')).toBeVisible())
    expect(loaded()).toBe(`${COPY}1700000000000`)
  })

  it('is asked for again when the story is opened again', () => {
    const pass = startClock(1_700_000_000_000)
    serve()
    open({ content: LOOK })
    window.dispatchEvent(new Event('pagehide'))
    pass(1000)
    open({ content: LOOK })
    expect(loaded()).toBe(`${COPY}1700000001000`)
  })

  it.each([
    [
      'again when the browser is refreshed with the modal open',
      3000,
      3_603_000,
    ],
    ['once when the modal takes a moment to close', 2999, 0],
  ])('is asked for %s', async (_, reload, later) => {
    const pass = startClock(1_700_000_000_000)
    serve()
    const { user } = open({ content: LOOK })
    await user.click(button('Edit look'))
    await screen.findByRole('main')
    pass(3_600_000)
    window.dispatchEvent(new Event('pagehide'))
    pass(reload)
    open({ content: LOOK })
    expect(loaded()).toBe(`${COPY}${1_700_000_000_000 + later}`)
  })

  it.each(['yesterday', 0, 1.5, 1_700_000_000_001, null])(
    'is asked for with the time of now when the page before left %j',
    (left) => {
      startClock(1_700_000_000_000)
      serve()
      // First, because what is left is under the address that the story gives.
      openStory({ content: LOOK })
      leavePlace('modal')
      leave('opened-at', left)
      render(<App />)
      expect(loaded()).toBe(`${COPY}1700000000000`)
    },
  )

  it('is saved with the address that Storyblok gave', async () => {
    serve()
    const { user, choose, saved } = open({ content: LOOK })
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    await user.click(button('Keep points'))
    expect(saved).toEqual([{ ...LOOK, image: CHAIR }])
    await user.click(button('Edit look'))
    await screen.findByRole('main')
    screen.getByRole('button', { name: /^Point 2, / }).focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(saved).toHaveLength(2))
    expect(saved[1]).toMatchObject({
      image: CHAIR,
      points: [{ x: 24.5 }, { x: 71 }],
    })
  })
})

describe('an image that can’t be loaded', () => {
  it('tries the file itself, and then keeps the points and the counts', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    serve()
    const { user, choose, saved } = open({ content: LOOK })
    expect(image()).toHaveAttribute(
      'src',
      `${TABLE.filename}/m/900x0/filters:no_upscale()?v=1700000000000`,
    )
    fireEvent.error(image())
    expect(image()).toHaveAttribute('src', `${TABLE.filename}?v=1700000000000`)
    // Not said to a screen reader either, which hears it a moment later.
    await wait()
    expect(screen.queryByText(/can’t be loaded/)).toBeNull()
    fireEvent.error(image())
    expect(screen.getByText(/image can’t be loaded.*another/)).toBeVisible()
    await heard(/image can’t be loaded/)
    expect(image()).toHaveAccessibleName('Image of the look, table.jpg')
    expect(points()).toHaveLength(2)
    expect(screen.getByText('3 products, 1 unplaced')).toBeVisible()
    expect(saved).toEqual([])

    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    await user.click(button('Keep points'))
    expect(screen.queryByText(/can’t be loaded/)).toBeNull()
  })
})

describe('a wrong option', () => {
  it.each([
    [{ proxyUrl: '' }, /option proxyUrl is missing/],
    [{ environment: 'staging' }, /environment is wrong.*production or qa/],
    [{ view: 'grid' }, /option view is wrong.*list or points/],
    [{ save: 'price' }, /option save is wrong.*uri, name and productNumber/],
    [{ max: 'two' }, /option max is wrong.*from 1 to 10000/],
  ])('is explained with the values it accepts: %j', async (options, text) => {
    serve()
    const { user, choose, saved } = open({ content: UNPLACED, options })
    expect(screen.getByText(text)).toBeVisible()
    await heard(text)
    expect(screen.getByText('3 products, 3 unplaced')).toBeVisible()
    expect(button('Edit look')).toBeDisabled()
    // The image needs none of them.
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    expect(saved).toEqual([{ ...UNPLACED, image: CHAIR }])
  })

  it('is what the field says when the proxy is down too', async () => {
    const network = serve()
    network.answer = noAnswer
    open({ content: LOOK, options: { view: 'grid' } })
    await wait()
    expect(network.asked).not.toEqual([])
    expect(button('Edit look')).toBeDisabled()
    expect(button('Edit look')).toHaveAccessibleDescription(/option view/)
  })

  it('doesn’t ask for products when there are none', () => {
    serve()
    open({ content: EMPTY_LOOK, options: { view: 'grid' } })
    expect(screen.getByText('No products')).toBeVisible()
  })

  it('doesn’t ask for an image when there is none', () => {
    serve()
    open({ options: { view: 'grid' } })
    expect(screen.getByText('No image')).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('saved data that can’t be used', () => {
  it.each([
    [{ format: 1, bundles: [] }, /can’t be read.*developer/],
    [{ format: 2, looks: [] }, /newer version of this plugin.*update it/],
  ])('is explained and left as it is: %j', async (content, text) => {
    const network = serve()
    const { saved } = open({ content })
    expect(screen.getByText(text)).toBeVisible()
    // Nobody knows whether it has an image.
    expect(screen.getByText('Look')).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
    await wait()
    expect(network.asked).toEqual([])
    expect(saved).toEqual([])
  })
})

describe('an error of the proxy', () => {
  type Case = [
    name: string,
    text: RegExp,
    settings?: Parameters<typeof serve>[0],
    more?: { answer?: Answer; story?: Story },
  ]
  const CASES: Case[] = [
    ['no answer', /No proxy answers\. Try again/, {}, { answer: noAnswer }],
    [
      'a page',
      /No proxy found/,
      {},
      { answer: async () => new Response('<!doctype html>') },
    ],
    [
      'access denied',
      /refused access.*add this space/,
      {},
      { story: { token: 'other-preview-token' } },
    ],
    [
      'the public token',
      /refused access/,
      {},
      { story: { token: 'public-token' } },
    ],
    [
      'no preview token',
      /no preview token.*A space admin/,
      {},
      { story: { token: null } },
    ],
    [
      'no QA in the proxy',
      /QA isn’t set up in the proxy/,
      { env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined } },
      { story: { options: { environment: 'qa' } } },
    ],
    [
      'a wrong setting',
      /isn’t set up right/,
      { env: { CENTRA_TOKEN: undefined } },
    ],
    ['a Centra that is down', /Centra doesn’t answer/, { centra: noAnswer }],
    [
      'a Storyblok that is down',
      /Storyblok didn’t confirm/,
      { storyblok: noAnswer },
    ],
  ]

  it.each(CASES)(
    'explains %s, and the look stays and can get another image',
    async (_, text, settings, { answer, story } = {}) => {
      const network = serve(settings)
      if (answer) network.answer = answer
      const { user, choose, saved } = open({ content: UNPLACED, ...story })
      await says(text)
      await heard(text)
      expect(screen.getByText('3 products, 3 unplaced')).toBeVisible()
      expect(button('Try again')).toHaveAccessibleDescription(text)
      noButton('Edit look')
      expect(saved).toEqual([])
      await user.click(button('Change image'))
      await choose(assetOf(CHAIR))
      expect(saved).toEqual([{ ...UNPLACED, image: CHAIR }])
    },
  )

  it.each(CASES)(
    'explains %s when there is no image',
    async (_, text, settings, { answer, story } = {}) => {
      const network = serve(settings)
      if (answer) network.answer = answer
      open(story)
      await waitFor(() =>
        expect(screen.getByRole('button')).toHaveAccessibleName(text),
      )
      expect(screen.getByRole('button')).toHaveAccessibleName(
        /^No image.*Try again$/,
      )
    },
  )

  it('of too many requests goes away when the minute ends', async () => {
    const network = serve()
    await network.reachLimit()
    const { user } = open({ content: LOOK })
    await says('Too many requests. Try again in a minute.')
    await heard(/^Too many requests\. Try again in a minute\.$/)

    passMinute()
    await user.click(button('Try again'))
    await waitFor(() => expect(button('Edit look')).toBeVisible())
  })

  it('goes away when trying again works, and the focus stays', async () => {
    const network = serve()
    const answer = network.answer
    network.answer = noAnswer
    const { user } = open({ content: LOOK })
    await says(/No proxy answers/)
    network.answer = answer
    await user.click(button('Try again'))
    expect(button('Trying…')).toHaveFocus()
    await heard('Trying…')
    await waitFor(() => expect(button('Edit look')).toHaveFocus())
    await heard('It works again')
  })
})

describe('several errors at once', () => {
  const describedBy = (text: RegExp) =>
    expect(button(/^(Edit look|Try again)$/)).toHaveAccessibleDescription(text)

  it('starts with the file that was refused', async () => {
    serve()
    const { user, choose } = open({ content: LOOK, options: { view: 'grid' } })
    await user.click(button('Change image'))
    await choose(null)
    describedBy(/isn’t an image/)
  })

  it('says the one of the proxy before a broken image', async () => {
    serve().answer = noAnswer
    open({ content: LOOK })
    await says(/No proxy answers/)
    fireEvent.error(image())
    fireEvent.error(image())
    describedBy(/No proxy answers/)
  })

  it('says a broken image before a limit', () => {
    serve()
    open({ content: LOOK, options: { max: '1' } })
    describedBy(/Remove 2/)
    fireEvent.error(image())
    fireEvent.error(image())
    describedBy(/image can’t be loaded/)
  })
})

describe('QA', () => {
  const QA = { environment: 'qa' }

  it('is always marked, in the field and in the modal', async () => {
    serve()
    const { user } = open({ content: LOOK, options: QA })
    expect(screen.getByText('QA')).toBeVisible()
    await waitFor(() => expect(points()[1]).toMatch(/QA example shirt/))
    await user.click(button('Edit look'))
    await screen.findByRole('main')
    expect(screen.getByText('QA')).toBeVisible()
  })

  it('is marked without an image too', () => {
    serve()
    open({ options: QA })
    expect(screen.getByText('QA')).toBeVisible()
  })

  it('has no mark in production', () => {
    serve()
    open({ content: LOOK })
    expect(screen.queryByText('QA')).toBeNull()
  })
})

describe('the modal', () => {
  it('is the kind that Storyblok puts above its interface', () => {
    serve()
    const { messages } = open()
    expect(messages[0]).toMatchObject({
      event: 'loaded',
      enablePortalModal: true,
    })
  })

  it('has its title and the version of this plugin, and gives the focus back', async () => {
    serve()
    const { user, saved } = open({ content: LOOK })
    await user.click(button('Edit look'))
    expect(await screen.findByRole('main')).toHaveAccessibleName('Edit look')
    expect(screen.getByText(`v${version}`)).toBeVisible()
    await user.click(button('Done'))
    await waitFor(() => expect(button('Edit look')).toHaveFocus())
    expect(saved).toEqual([])
  })

  it('closes with Escape', async () => {
    serve()
    const { user } = open({ content: EMPTY_LOOK })
    await user.click(button('Pick products'))
    await screen.findByRole('main')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(button('Pick products')).toHaveFocus())
  })
})

describe('the demo mode', () => {
  const DEMO = { proxyUrl: 'demo' }

  it('has an invented look, without a proxy, a token or a save', async () => {
    const network = serve()
    const { saved } = open({ options: DEMO, token: null })
    expect(image()).toHaveAccessibleName('Image of the look')
    expect(screen.getByText('4 products, 1 unplaced')).toBeVisible()
    await waitFor(() =>
      expect(points()[0]).toBe('Point 1: Kupol table lamp, Clay'),
    )
    expect(points()).toHaveLength(2)
    expect(screen.queryByText(/missing/)).toBeNull()
    expect(network.asked).toEqual([])
    expect(network.others).toEqual([])
    expect(saved).toEqual([])
  })

  it('saves it once the editor changes something', async () => {
    serve()
    const { user, choose, saved } = open({ options: DEMO })
    // What Storyblok's Sandbox gives.
    const icon = {
      id: 0,
      filename: 'https://plugin-sandbox.storyblok.com/icon.svg',
    }
    await user.click(button('Change image'))
    await choose(assetOf(icon))
    expect(saved).toEqual([])
    await user.click(button('Keep points'))
    expect(saved).toMatchObject([{ format: 1, view: 'points', image: icon }])
  })

  it('shows what the story has', () => {
    serve()
    open({ options: DEMO, content: EMPTY_LOOK })
    expect(screen.getByText('No products yet')).toBeVisible()
  })
})

it('asks the proxy with the token of the editor, and nobody else', async () => {
  const network = serve()
  open({ content: LOOK })
  await waitFor(() => expect(points()[1]).toMatch(/Example shirt/))
  expect(network.asked.length).toBeGreaterThan(0)
  for (const { url, headers } of network.asked) {
    expect(url).toMatch(new RegExp(`^${PROXY}/v1/`))
    expect(headers.get('Authorization')).toBe('Bearer preview-token')
  }
  expect(network.others).toEqual([])
})
