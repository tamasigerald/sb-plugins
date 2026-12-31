// The card of the tasks. It says what a shopper misses and what to do, sees when
// it is done, and shows what changed in the store.
import { readmeOf } from './plugins.ts'
import { point, unpoint } from './point.ts'
import { followFinger, putBack, slideOut } from './put-away.ts'
import { showBefore } from './shown.ts'
import { shownSide, shownTab, showSide } from './sides.ts'
import { slide } from './slide.ts'
import { follow, openId, savedOf, startOf } from './story.ts'
import { firstTable, TASKS, type Task } from './tasks.ts'

type Editor = {
  /** Opens the modal of a plugin, or goes to it. */
  edit: (id: string) => void
  close: () => void
  /** Gives the focus, with its outline only for the keyboard. */
  focusOn: (one: HTMLElement | undefined) => void
  /** The page of a modal, once its plugin is there. */
  pageOf: (id: string) => Document | null | undefined
}

/** The first two are in the page: a task to start, and all of them done. In one
    column, each other one is over the window. */
type Phase = 'idle' | 'rest' | 'doing' | 'done' | 'end'

/** On a phone the change is seen over the sheet, before the sheet goes away. */
const SEEN = 700
/** The tabs over the store and the space under them, on a computer, in px. */
const TABS = 60
/** The radius of the card, in px. */
const CORNER = 12
/** As the card, in src/tasks.css. */
const AWAY = { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }

/** What changes in each part of the store. */
const PICTURES = '.set, .picked ul, .look'

/** How often, and how many times, it looks for what to press. */
const LOOK_EACH = 80
const LOOKS = 60

const root = document.documentElement
const oneColumn = matchMedia('(max-width: 1040px)')
/** A phone on its side, where only the pictures of a part are seen. */
const onItsSide = matchMedia('(max-width: 1040px) and (max-height: 480px)')
const stillness = matchMedia('(prefers-reduced-motion: reduce)')

const card = document.querySelector<HTMLElement>('.tasks')
const find = <E extends HTMLElement = HTMLElement>(selector: string) =>
  card?.querySelector<E>(selector)
const steps = [...(card?.querySelectorAll<HTMLElement>('.steps button') ?? [])]
const body = find('.task')
const go = find<HTMLButtonElement>('.go')
const compare = find('.compare')
const install = find<HTMLAnchorElement>('.task-name a')
const picture = find<HTMLImageElement>('.now')
/** What the sheet says over the modal, on a phone. */
const inSheet = document.querySelector<HTMLElement>('.sheet-task')
const heard = document.querySelector('.heard')
const store = document.querySelector('.store-parts')

let editor: Editor
let at = 0
let phase: Phase = 'idle'
/** What each plugin had when its task started. */
const befores = new Map<string, unknown>()
/** "Before" is pressed. */
let isOld = false
let wasOpen = false
/** The visitor closed the card, so only the visitor brings it back. */
let isClosed = false
let isLeaving = false
/** The key of the step that is marked in the modal. */
let aimed: string | undefined
let shown = ''
let timer: ReturnType<typeof setTimeout> | undefined

const taskAt = (index: number) => TASKS[index] as Task
const beforeOf = (id: string) =>
  befores.has(id) ? befores.get(id) : startOf(id)
// Also what a visitor changed without the card.
const isDone = ({ id, isDone }: Task) => isDone(savedOf(id), beforeOf(id))
const nextOne = () => TASKS.findIndex((task) => !isDone(task))
const isInPage = () => phase === 'idle' || phase === 'rest'
const isEnd = () => phase === 'end' || phase === 'rest'
/** Closed in two columns, only the line of its steps is left. */
const isSmall = () => isClosed && !oneColumn.matches

/** The two lines of the card, and its button. */
const wordsOf = (task: Task): [string, string, string] => {
  const { id, problem, past, step, solved } = task
  const value = savedOf(id)
  const before = beforeOf(id)
  if (isEnd()) {
    return [
      'An editor did all of it alone.',
      'In your space, the story keeps it and your store reads it.',
      '',
    ]
  }
  if (phase === 'done') {
    const press = nextOne() < 0 ? 'Finish' : 'Next'
    return isOld
      ? [past(before), 'This is the store before the change.', press]
      : [...solved, press]
  }
  if (phase === 'doing') {
    const press = openId() === id ? '' : 'Open the editor'
    return [problem(value), step(value, before).says, press]
  }
  return [problem(value), 'Change it as an editor does.', 'Try it']
}

const write = (box: Element | null | undefined, lines: string[]) => {
  for (const [index, line] of lines.entries()) {
    const one = box?.children[index]
    if (one) one.textContent = line
  }
}

/** The table that shoppers see first, where the store isn't seen yet. */
let drawn = firstTable(startOf('centra-bundles'))
const drawPicture = async () => {
  if (!picture) return
  const id = firstTable(savedOf('centra-bundles'))
  picture.hidden = phase !== 'idle' || at > 0
  if (picture.hidden || drawn === id) return
  drawn = id
  const { demoProducts } = await import('ui/demo/catalogue')
  if (drawn !== id) return
  const url = demoProducts.find((one) => one.id === id)?.picture?.url
  if (url) picture.src = url
  else picture.removeAttribute('src')
}

const drawSteps = () => {
  for (const [index, step] of steps.entries()) {
    const isIt = index === at && !isEnd() && !isSmall()
    if (isIt) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
    const done = isDone(taskAt(index))
    step.toggleAttribute('data-done', done)
    step.querySelector('.unseen')?.toggleAttribute('hidden', !done)
  }
}

const draw = () => {
  const task = taskAt(at)
  const [first, second, press] = wordsOf(task)
  if (isInPage()) delete root.dataset.task
  else root.dataset.task = phase
  root.toggleAttribute('data-closed', isClosed)
  drawSteps()
  drawPicture()
  write(find('.says'), [first, second])
  // The sheet keeps its text while it goes away.
  if (phase === 'doing') {
    write(inSheet, [`${at + 1}`])
    write(inSheet?.querySelector('.says'), [first, second])
  }
  const name = find('.task-name span')
  if (name) name.textContent = task.id
  find('.task-name')?.toggleAttribute('hidden', isEnd())
  if (install) {
    install.href = `${readmeOf(task.id)}#install-it`
    install.ariaLabel = `Install ${task.id}`
  }
  if (go) {
    go.hidden = !press
    if (press) go.textContent = press
  }
  if (compare) compare.hidden = phase !== 'done'
  for (const one of compare?.querySelectorAll('button') ?? []) {
    one.ariaPressed = `${(one.value === 'before') === isOld}`
  }
  // In the page, the one of the title is there.
  find('.task-install')?.toggleAttribute('hidden', phase !== 'end')
  find('.results')?.toggleAttribute('hidden', !isEnd())
  // Each text once, and none before the visitor starts.
  const text = `${first} ${second}`
  if (heard && !isInPage() && heard.textContent !== text) {
    heard.textContent = text
  }
}

/** Says in the store what changed. The store can draw it later than this. */
const drawMark = () => {
  const { id, mark, changed, was } = taskAt(at)
  const part = document.getElementById(`part-${id}`)
  const one =
    phase === 'done' && part
      ? isOld
        ? was(part)
        : changed(part, savedOf(id), beforeOf(id))
      : null
  for (const other of document.querySelectorAll('[data-mark]')) {
    if (other !== one) other.removeAttribute('data-mark')
  }
  if (one) one.setAttribute('data-mark', isOld ? 'Before' : mark)
  return one
}

/** Brings the part of the task in view, once the store has drawn it. */
const showPart = () => {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      // The end has its own place for the last part.
      if (phase === 'end' && oneColumn.matches) return
      const { id } = taskAt(at)
      const part = document.getElementById(`part-${id}`)
      const marked = drawMark()
      // In a low window, the whole part doesn't fit over the card.
      const isLow = oneColumn.matches && phase === 'done' && innerHeight < 760
      const isNear =
        isLow && !onItsSide.matches && id === 'centra-picker' && marked
      // Where all that is left of the store fits, this part at the top would bring
      // the end of the page, which moves what is next to the store.
      const last = document.getElementById(`part-${TASKS.at(-1)?.id}`)
      const left =
        (last?.getBoundingClientRect().bottom ?? 0) -
        (part?.getBoundingClientRect().top ?? 0)
      const isLast =
        !oneColumn.matches && (part === last || left < innerHeight - TABS)
      const pictures = onItsSide.matches && part?.querySelector(PICTURES)
      const target = isNear ? marked : isLast ? last : pictures || part
      target?.scrollIntoView({
        block: isNear ? 'center' : isLast ? 'end' : 'start',
        behavior: stillness.matches ? 'instant' : 'smooth',
      })
    }),
  )
}

const compareWith = (old: boolean) => {
  isOld = old
  const { id } = taskAt(at)
  showBefore(old ? { id, value: beforeOf(id) } : undefined)
  draw()
  drawMark()
  if (oneColumn.matches && innerHeight < 760) showPart()
}

const finish = () => {
  const wasDoing = phase === 'doing'
  const id = taskAt(at).id
  unpoint()
  aimed = undefined
  phase = 'done'
  draw()
  clearTimeout(timer)
  const isOver = oneColumn.matches && wasDoing
  timer = setTimeout(
    () => {
      if (phase !== 'done' || taskAt(at).id !== id) return
      if (isOver) editor.close()
      showPart()
    },
    isOver ? SEEN : 0,
  )
}

let turn = 0
/** Marks what to press, and gives it the focus, once it is there. */
const aim = async () => {
  turn += 1
  const own = turn
  const { id, step: stepOf } = taskAt(at)
  unpoint()
  aimed = stepOf(savedOf(id), beforeOf(id)).key
  let seen = 0
  for (let looks = 0; looks < LOOKS; looks++) {
    if (own !== turn || phase !== 'doing') return
    const page = editor.pageOf(id)
    const step = stepOf(savedOf(id), beforeOf(id))
    // A closed modal has the layout of a wide one, so once isn't enough.
    const isThere =
      page && page.documentElement.clientWidth > 0 && step.isThere(page)
    seen = isThere ? seen + 1 : 0
    const target = page && seen > 2 ? step.find(page) : undefined
    if (target) {
      // Behind a tab there is something else to press, and the story is the same.
      if (target.role === 'tab') {
        target.addEventListener('click', () => aim(), { once: true })
      }
      return point(target, oneColumn.matches ? step.over : undefined)
    }
    await new Promise((resolve) => setTimeout(resolve, LOOK_EACH))
  }
}

/** The plugin of a modal is there, or there again. */
export const noteReady = (id: string) => {
  if (phase === 'doing' && taskAt(at).id === id) aim()
}

const begin = (index: number, isAtOnce: boolean) => {
  at = index
  isClosed = false
  isOld = false
  showBefore()
  const task = taskAt(index)
  const { id } = task
  const start = () => {
    if (isDone(task)) {
      phase = 'done'
      draw()
      if (oneColumn.matches && openId()) editor.close()
      return showPart()
    }
    befores.set(id, savedOf(id))
    phase = 'doing'
    editor.edit(id)
    wasOpen = true
    draw()
    showPart()
    aim()
  }
  if (shownSide() === 'store') return start()
  const show = () => {
    showSide('store')
    start()
  }
  if (isAtOnce) show()
  else slide('on', show)
}

/** The image of the last part ends under the round corners of the card, so that its change is still seen. */
const showOverCard = () => {
  requestAnimationFrame(() => {
    const image = document.querySelector('.store .look')
    const card = document.querySelector('.tasks')
    if (!image || !card || phase !== 'end') return
    scrollBy({
      top:
        image.getBoundingClientRect().bottom -
        card.getBoundingClientRect().top -
        CORNER,
      behavior: stillness.matches ? 'instant' : 'smooth',
    })
  })
}

/** The three are done. */
const end = () => {
  compareWith(false)
  phase = 'end'
  draw()
  drawMark()
  // What is left is to install them, and not the button of a finished modal.
  if (openId()) editor.close()
  focusCard()
  if (oneColumn.matches) showOverCard()
}

/** A screen reader is then at what comes next. */
export const focusCard = () => body?.focus({ preventScroll: true })

/** The card is over the end of the window, with what comes next. */
export const isCardOver = () => oneColumn.matches && !isInPage()

/** In its place in the page, with what is left to do or with the end. */
const rest = () => {
  const next = nextOne()
  phase = next < 0 ? 'rest' : 'idle'
  if (next >= 0 && isDone(taskAt(at))) at = next
  draw()
  drawMark()
}

/** Without the card, the page is shorter. What is seen goes to its new place with it. */
const settleStore = () => {
  const before = scrollY
  root.dataset.leaving = ''
  const moved = before - scrollY
  if (!moved || stillness.matches) return
  for (const one of document.querySelectorAll('.store, .end')) {
    one.animate({ transform: [`translateY(${-moved}px)`, 'none'] }, AWAY)
  }
}

/** In one column it goes back to its place in the page. In two, it leaves its room
    to the modal. */
export const closeCard = async () => {
  if (!card || isInPage() || isLeaving) return
  // The sheet is over it.
  if (oneColumn.matches && openId()) return
  isClosed = true
  clearTimeout(timer)
  // What looks for the next thing to press stops.
  turn += 1
  unpoint()
  aimed = undefined
  isOld = false
  showBefore()
  if (!oneColumn.matches) {
    rest()
    return editor.focusOn(steps[at])
  }
  isLeaving = true
  editor.focusOn(shownTab())
  if (shownSide() === 'store') settleStore()
  await slideOut(card)
  isLeaving = false
  const form = document.querySelector('.form')
  const before = form?.getBoundingClientRect().top ?? 0
  delete root.dataset.leaving
  putBack(card)
  rest()
  // In the story, the card is then over the fields.
  if (shownSide() === 'store') return
  const after = form?.getBoundingClientRect().top ?? 0
  scrollBy({ top: after - before, behavior: 'instant' })
}

const lookIdle = () => {
  if (isClosed) return rest()
  if (!isDone(taskAt(at))) return draw()
  // The store shows what the visitor did without the card.
  if (shownSide() === 'store') return finish()
  const next = nextOne()
  if (next < 0) phase = 'done'
  else at = next
  draw()
}

/** After each change of the story, and each time that a modal opens or closes. */
const look = () => {
  const task = taskAt(at)
  const { id, step } = task
  const value = JSON.stringify(savedOf(id))
  const isOther = value !== shown
  shown = value
  if (isLeaving) return
  if (isInPage()) return lookIdle()
  if (phase === 'end') return drawSteps()
  // Who changes something wants to see it.
  if (phase === 'done' && isOld && isOther) compareWith(false)
  // "Undo", or another change after it.
  if (phase === 'done' && !isDone(task)) {
    clearTimeout(timer)
    phase = 'doing'
    drawMark()
  }
  if (phase === 'done') return draw()
  if (isDone(task)) return finish()
  const isOpen = openId() === id
  const isBack = isOpen && !wasOpen
  wasOpen = isOpen
  draw()
  if (isBack || step(savedOf(id), beforeOf(id)).key !== aimed) aim()
}

const pressGo = ({ detail }: MouseEvent) => {
  // The keyboard goes there at once.
  const isAtOnce = detail === 0
  if (phase === 'idle') return begin(at, isAtOnce)
  if (phase === 'doing') return editor.edit(taskAt(at).id)
  if (nextOne() < 0) return end()
  begin(nextOne(), isAtOnce)
}

export const startCard = (its: Editor) => {
  if (!card) return
  editor = its
  for (const [index, step] of steps.entries()) {
    step.addEventListener('click', ({ detail }) => begin(index, detail === 0))
  }
  go?.addEventListener('click', pressGo)
  for (const one of compare?.querySelectorAll('button') ?? []) {
    one.addEventListener('click', () => compareWith(one.value === 'before'))
  }
  const top = find('.top')
  find('.close')?.addEventListener('click', closeCard)
  if (top) {
    const canDrag = () => phase === 'end' && oneColumn.matches && !isLeaving
    followFinger(card, top, canDrag, closeCard)
  }
  oneColumn.addEventListener('change', () => {
    if (isClosed && !isLeaving) draw()
  })
  // The store draws each change by itself, and can load later.
  if (store) {
    new MutationObserver(drawMark).observe(store, {
      childList: true,
      subtree: true,
    })
  }
  follow(look)
}
