// The three tasks of the page: what a shopper misses, one change, and what it
// solves. The build writes the first one in the HTML, so nothing here needs a page.

/** What to do now. With another key, there is something else to press. */
export type Step = {
  key: string
  says: string
  /** Takes the modal to where the change is made. Says if it is there. */
  isThere: (page: Document) => boolean
  /** What to press, in the modal. */
  find: (page: Document) => HTMLElement | null | undefined
  /** How much of the list has to be seen over it, in px. */
  over?: number
}

export type Task = {
  /** Its plugin. */
  id: string
  name: string
  problem: (value: unknown) => string
  /** The same, once it is the past. */
  past: (value: unknown) => string
  step: (value: unknown, before: unknown) => Step
  isDone: (value: unknown, before: unknown) => boolean
  solved: [string, string]
  /** For the end, where the three are together. */
  result: string
  /** What the store says of the change. */
  mark: string
  /** What changed in its part of the store, and what was there. */
  changed: (part: Element, value: unknown, before: unknown) => Element | null
  was: (part: Element) => Element | null
}

const DINING_ROOM = 501
const INK = 4203
const CLAY = 4201
const CHAIR = 4107

/** Only the store knows it: the plugins don't read the stock. */
export const SOLD_OUT = 4318

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth']

/** In the order that the first section of "Dining room for six" has. */
const tablesOf = (value: unknown): number[] =>
  Object(value).bundles?.find(({ id }: { id: number }) => id === DINING_ROOM)
    ?.sections[0]?.products ?? []

export const firstTable = (value: unknown) => tablesOf(value)[0]

const pickedIn = (value: unknown): number[] => {
  const { type, items = [] } = Object(value)
  return type === 'product' ? items.map(({ id }: { id: number }) => id) : []
}

const newIn = (value: unknown, before: unknown) =>
  pickedIn(value).find((id) => !pickedIn(before).includes(id))

const pointsIn = (value: unknown): { products: number[] }[] =>
  Object(value).points ?? []

const findIn = <E extends HTMLElement>(page: Document, selector: string) =>
  page.querySelector<E>(selector)

const isSeen = (one: Element | null | undefined) =>
  one?.checkVisibility() ?? false

const press = (page: Document, isIt: (name: string) => boolean) => {
  const button = [...page.querySelectorAll('button')].find(
    (one) => isSeen(one) && isIt(one.ariaLabel ?? one.textContent ?? ''),
  )
  button?.click()
}

const tabIn = (page: Document, name: string) =>
  [...page.querySelectorAll<HTMLElement>('[role="tab"]')].find((one) =>
    one.textContent?.trim().startsWith(name),
  )

const ORDER: Task = {
  id: 'centra-bundles',
  name: 'Order',
  problem: (value) =>
    firstTable(value) === INK
      ? 'Shoppers see the Ink table first.'
      : 'Shoppers don’t see Clay first.',
  past: (value) =>
    firstTable(value) === INK
      ? 'Shoppers saw the Ink table first.'
      : 'Shoppers didn’t see Clay first.',
  step: (value, before) => {
    const place = tablesOf(value).indexOf(CLAY)
    const isMoved = place > 0 && place !== tablesOf(before).indexOf(CLAY)
    return {
      key: 'drag',
      says: isMoved
        ? `Clay is ${PLACES[place] ?? 'lower'}. Drag it to first.`
        : 'Drag Clay to first place.',
      isThere: (page) => {
        if (findIn(page, '[aria-label^="Move Alder extendable table"]')) {
          return true
        }
        press(page, (name) => name.startsWith('Dining room for six'))
        return false
      },
      find: (page) =>
        findIn(page, '[aria-label^="Move Alder extendable table, Clay"]'),
      // The first row. The name of the section stays over it.
      over: 50,
    }
  },
  isDone: (value) => firstTable(value) === CLAY,
  solved: ['Shoppers now see Clay first.', 'Nothing changed in Centra.'],
  result: 'Shoppers see Clay first.',
  mark: 'Now first',
  changed: (part) => part.querySelector('.set'),
  was: (part) => part.querySelector('.set'),
}

const favourites = (value: unknown, sold: string, left: string) => {
  if (pickedIn(value).includes(SOLD_OUT)) return `Shoppers ${sold} the lamp.`
  return `The favourites ${left} ${pickedIn(value).length ? 'one short' : 'empty'}.`
}

const BREAKFAST = 'Breakfast for two'

const CHECKBOX = '[role="checkbox"], input[type="checkbox"]'

const breakfastIn = (page: Document) =>
  [...page.querySelectorAll('li')].find(
    (one) =>
      one.textContent?.includes(BREAKFAST) && one.querySelector(CHECKBOX),
  )

const boxOfBreakfast = (page: Document) =>
  breakfastIn(page)?.querySelector<HTMLElement>(CHECKBOX)

const PICK: Task = {
  id: 'centra-picker',
  name: 'Pick',
  problem: (value) => favourites(value, 'can’t buy', 'are'),
  past: (value) => favourites(value, 'couldn’t buy', 'were'),
  step: (value, before) => {
    if (Object(value).type !== 'product') {
      return {
        // The picker saves another type only once something of it is ticked.
        key: 'type',
        says: `In “Products”, tick “${BREAKFAST}”.`,
        isThere: () => true,
        find: (page) => {
          const tab = tabIn(page, 'Products')
          return tab?.ariaSelected === 'true' ? boxOfBreakfast(page) : tab
        },
      }
    }
    if (pickedIn(value).includes(SOLD_OUT)) {
      const remove = '[aria-label^="Remove Lyra reading lamp"]'
      const isFirst = newIn(value, before) === undefined
      return {
        // After another one is ticked, the list is seen and not the selection.
        key: isFirst ? 'remove' : 'remove now',
        says: isFirst
          ? 'It is sold out. Take it out.'
          : 'Now take out the lamp.',
        isThere: (page) => {
          if (isSeen(findIn(page, remove))) return true
          press(page, (name) => name.includes('show the selection'))
          return false
        },
        find: (page) => findIn(page, remove),
      }
    }
    return {
      key: 'add',
      says: pickedIn(before).includes(SOLD_OUT)
        ? `Now tick “${BREAKFAST}”.`
        : `Tick “${BREAKFAST}”.`,
      isThere: (page) => {
        if (isSeen(breakfastIn(page))) return true
        press(page, (name) => name.includes('All products'))
        return false
      },
      find: boxOfBreakfast,
      over: 57,
    }
  },
  isDone: (value, before) =>
    !pickedIn(value).includes(SOLD_OUT) && newIn(value, before) !== undefined,
  solved: ['Shoppers can buy every favourite.', 'None of them is sold out.'],
  result: 'Shoppers can buy every favourite.',
  mark: 'Just added',
  changed: (part, value, before) =>
    part.querySelector(`[data-id="${newIn(value, before)}"]`),
  was: (part) =>
    part.querySelector('.is-sold-out') ?? part.querySelector('.picked'),
}

const PLACE: Task = {
  id: 'centra-hotspots',
  name: 'Place',
  problem: () => 'The photo doesn’t sell the chair.',
  past: () => 'The photo didn’t sell the chair.',
  step: (value, before) => {
    const { products = [] } = Object(value)
    const hasChair = products.some(({ id }: { id: number }) => id === CHAIR)
    const isOther =
      JSON.stringify(pointsIn(value)) !== JSON.stringify(pointsIn(before))
    const usual = isOther
      ? 'Now press the chair.'
      : 'Press the chair, and choose it.'
    const image = '[role="application"]'
    return {
      key: 'press',
      says: hasChair ? usual : 'Press the chair and add it.',
      isThere: (page) => {
        // Where only one part of the look fits, the image is in a tab.
        const tab = tabIn(page, 'Image')
        if (tab?.ariaSelected === 'false') {
          tab.click()
          return false
        }
        return isSeen(findIn(page, image))
      },
      find: (page) => findIn(page, image),
    }
  },
  isDone: (value) =>
    pointsIn(value).some(({ products }) => products.includes(CHAIR)),
  solved: [
    'The photo now sells the chair.',
    'Shoppers press its point to buy it.',
  ],
  result: 'Shoppers can buy the chair from the photo.',
  mark: 'Just added',
  changed: (part, value) => {
    const index = pointsIn(value).findIndex(({ products }) =>
      products.includes(CHAIR),
    )
    return part.querySelector(`.look [aria-label^="${index + 1}: "]`)
  },
  was: (part) => part.querySelector('.look'),
}

/** In the order of the store, from its top. */
export const TASKS = [ORDER, PICK, PLACE]
