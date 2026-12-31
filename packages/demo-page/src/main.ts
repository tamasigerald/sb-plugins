// What Storyblok's editor does for a plugin: it keeps its value, and says when
// its modal is open. Here the field and the modal are two frames with one value.
import {
  isAssetModalChangeMessage,
  isHeightChangeMessage,
  isMessageToContainer,
  isModalChangeMessage,
  isPluginLoadedMessage,
  isValueChangeMessage,
} from '@storyblok/field-plugin'
import {
  closeCard,
  focusCard,
  isCardOver,
  noteReady,
  startCard,
} from './card.ts'
import { showCard } from './console-card.ts'
import { type Line, linesOf, writeData } from './data.ts'
import { holdPage } from './in-view.ts'
import { type DemoPlugin, PLUGINS } from './plugins.ts'
import { IMAGES, STORYBLOK, TAKE_FOCUS, TAKE_FOCUS_UNSEEN } from './protocol.ts'
import { putInSheet, showSheet, startSheet } from './sheet.ts'
import {
  noteChange,
  noteOpen,
  openerInStore,
  shownSide,
  startSides,
} from './sides.ts'
import { openId, savedOf, saveValue, setOpenId } from './story.ts'

type Place = 'field' | 'modal'

type Frame = {
  plugin: DemoPlugin
  place: Place
  uid: string
  /** What keeps its size, also without the plugin. */
  box: HTMLElement
  element: HTMLIFrameElement
  isLoaded: boolean
  /** What the plugin said last. */
  height?: number
}

/** After its file is there, or isn't. A plugin says that it is loaded at once. */
const LATEST_ANSWER = 2000

/** How long a field can be lower than its box before it is shown like that. */
const LATEST_HEIGHT = 1000

/** How long "Copy" says that it did. */
const COPIED = 2000

const oneColumn = matchMedia('(max-width: 1040px)')
const dark = matchMedia('(prefers-color-scheme: dark)')
const beside = document.querySelector('.beside')

const frames = new Map<string, Frame>()

/** If a visitor used the keyboard last, in the page or in a plugin. */
let isKeyboard = false
const watchInput = (target: Window) => {
  const note = ({ type }: Event) => {
    isKeyboard = type === 'keydown'
  }
  target.addEventListener('keydown', note, true)
  target.addEventListener('pointerdown', note, true)
}

const uidOf = (id: string, place: Place) => `${id}/${place}`
const boxOf = (id: string, place: Place) =>
  document.querySelector<HTMLElement>(
    `[data-plugin="${id}"][data-place="${place}"]`,
  )

const drawLine = ({ indent, parts }: Line) => {
  const line = document.createElement('span')
  line.className = 'line'
  line.style.setProperty('--indent', `${indent}`)
  for (const { text, kind } of parts) {
    if (kind) {
      const part = document.createElement('span')
      part.className = kind
      part.textContent = text
      line.append(part)
    } else line.append(text)
  }
  return line
}

/** What the story of a plugin has now, as text and never as HTML. */
const showData = (id: string) => {
  const text = writeData(savedOf(id))
  for (const box of document.querySelectorAll(`[data-of="${id}"]`)) {
    // What a visitor has selected in it stays while nothing changes.
    if (box.textContent === text) continue
    box.replaceChildren(...linesOf(text).map(drawLine))
  }
}

/** "Copy" gives the data as it is shown, and says if it could. */
const listenToCopy = (id: string, code: Element) => {
  const button = code.querySelector('.copy')
  const said = code.querySelector('[role="status"]')
  if (!button || !said) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const say = (text: string, isCopied: boolean) => {
    clearTimeout(timer)
    said.textContent = text
    // The button shows that it did. Only a problem is seen next to it.
    said.classList.toggle('unseen', isCopied)
    button.toggleAttribute('data-copied', isCopied)
  }
  button.addEventListener('click', async () => {
    // So that a screen reader hears the same answer again.
    say('', false)
    try {
      // Without HTTPS there is no clipboard, which is a problem like any other.
      await navigator.clipboard.writeText(writeData(savedOf(id)))
    } catch {
      return say('Couldn’t copy', false)
    }
    say('Copied', true)
    timer = setTimeout(() => say('', false), COPIED)
  })
}

const tell = (
  { plugin, place, uid, element }: Frame,
  action: string,
  more: object = {},
) => {
  const message = {
    action,
    uid,
    model: savedOf(plugin.id),
    isModalOpen: place === 'modal',
    schema: {
      field_type: plugin.id,
      options: plugin.options,
      translatable: false,
    },
    language: 'default',
    // Without a number here, the SDK ignores the message.
    userId: 1,
    spaceId: 1,
    storyId: 1,
    blockId: 'demo',
    story: { content: {} },
    token: '',
    isAIEnabled: false,
    ...more,
  }
  element.contentWindow?.postMessage(message, location.origin)
}

/** What the plugin draws after a message, it has drawn by then. */
const drawn = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  )

/**
 * A plugin draws its loading state first, which is lower than what it has. Its
 * box already has the height of that, so nothing moves if the page waits for it.
 */
const arrived = async (frame: Frame) => {
  const latest = performance.now() + LATEST_HEIGHT
  const isLow = () =>
    frame.place === 'field' && (frame.height ?? 0) < frame.box.offsetHeight
  do await drawn()
  while (isLow() && performance.now() < latest)
}

const showHeight = ({ box, height }: Frame) => {
  if (height && height > 0) {
    box.style.setProperty('--said-height', `${height}px`)
  }
}

const sayProblem = ({ box, place }: Frame) => {
  const problem = document.createElement('p')
  // With the icon that the errors of the plugins have.
  const icon = document.querySelector('template')?.content.cloneNode(true)
  problem.append(
    icon ?? '',
    'This plugin didn’t load. Reload the page to try again.',
  )
  // The modal says it too, and hearing it once is enough.
  if (place === 'field') problem.role = 'alert'
  box.append(problem)
}

const hasFocus = (id: string, place: Place) =>
  document.activeElement === frames.get(uidOf(id, place))?.element

/** Puts a plugin in its place, or puts it there again with what it has now. */
const load = (
  plugin: DemoPlugin,
  place: Place,
  hadFocus = hasFocus(plugin.id, place),
) => {
  const box = boxOf(plugin.id, place)
  if (!box) return
  const uid = uidOf(plugin.id, place)
  const element = document.createElement('iframe')
  element.title = `${plugin.id}, ${place}`
  // As Storyblok writes it, with what this page needs.
  element.src = `/plugin.html?${new URLSearchParams({
    protocol: 'https:',
    host: new URL(STORYBLOK).host,
    uid,
    theme: dark.matches ? 'dark' : 'light',
    plugin: plugin.id,
    place,
  })}`
  const frame: Frame = { plugin, place, uid, box, element, isLoaded: false }
  frames.set(uid, frame)
  element.addEventListener('load', () => {
    // A plugin that didn't load has a page of the browser, which isn't ours.
    if (element.contentDocument && element.contentWindow) {
      watchInput(element.contentWindow)
      if (place === 'modal') {
        holdPage(element.contentWindow, () => oneColumn.matches)
      }
    }
    setTimeout(() => {
      if (!frame.isLoaded && element.isConnected) sayProblem(frame)
    }, LATEST_ANSWER)
  })
  box.replaceChildren(element)
  if (hadFocus) element.focus({ preventScroll: true })
}

const answerLoaded = async (frame: Frame, callbackId?: string) => {
  const { plugin, box, element } = frame
  frame.isLoaded = true
  tell(frame, 'loaded', { callbackId })
  await arrived(frame)
  // The theme changed, and another frame has its place.
  if (!element.isConnected) return
  // It can come after its problem was said. All of it is seen at once.
  box.querySelector('p')?.remove()
  element.classList.add('is-ready')
  showHeight(frame)
  if (frame.place === 'modal') noteReady(plugin.id)
  // Its modal has the same file, so it is there before anyone opens it.
  if (!frames.has(uidOf(plugin.id, 'modal'))) load(plugin, 'modal')
}

/** Shows the modal of a plugin, or none. */
const setOpen = (id: string | undefined) => {
  setOpenId(id)
  noteOpen()
  for (const box of document.querySelectorAll<HTMLElement>('.place')) {
    box.toggleAttribute('data-open', box.dataset.plugin === id)
  }
  if (oneColumn.matches) showSheet(id)
}

/** In one column, what the modal changes is over it. */
const showOverSheet = (id: string) => {
  const place =
    shownSide() === 'store'
      ? document.getElementById(`part-${id}`)
      : boxOf(id, 'field')
  place?.scrollIntoView({ block: 'start' })
}

const giveFocus = (id: string, place: Place, message = TAKE_FOCUS) => {
  const frame = frames.get(uidOf(id, place))
  frame?.element.focus({ preventScroll: true })
  frame?.element.contentWindow?.postMessage(message, location.origin)
}

const openModal = (id: string) => {
  setOpen(id)
  if (oneColumn.matches) showOverSheet(id)
  giveFocus(id, 'modal')
}

const closeModal = () => {
  const id = openId()
  if (!id) return
  setOpen(undefined)
  if (isCardOver()) return focusCard()
  // Its field isn't seen there.
  if (shownSide() === 'store') {
    return openerInStore(id)?.focus({ focusVisible: isKeyboard })
  }
  boxOf(id, 'field')?.scrollIntoView({ block: 'nearest' })
  // Its outline looks like the one of the open field, which has just closed.
  giveFocus(id, 'field', isKeyboard ? TAKE_FOCUS : TAKE_FOCUS_UNSEEN)
}

/** What the store has over each plugin, and the card of the tasks. */
const editFromStore = (id: string) => {
  if (openId() !== id) return openModal(id)
  giveFocus(id, 'modal')
}

/** The first one that the value doesn't have yet. */
const otherImage = (id: string) => {
  const value = JSON.stringify(savedOf(id)) ?? ''
  const path = IMAGES.find((one) => !value.includes(one)) ?? ''
  const filename = new URL(path, location.origin).href
  return {
    filename,
    asset: { id: IMAGES.indexOf(path) + 1, fieldtype: 'asset', filename },
  }
}

addEventListener('message', ({ source, origin, data }) => {
  if (!source || origin !== location.origin) return
  const frame = [...frames.values()].find(
    ({ element }) => element.contentWindow === source,
  )
  if (!frame || !isMessageToContainer(data) || data.uid !== frame.uid) return
  const { plugin, place } = frame
  const { id } = plugin
  const { callbackId } = data
  if (isPluginLoadedMessage(data)) answerLoaded(frame, callbackId)
  else if (isHeightChangeMessage(data)) {
    frame.height = data.height
    if (frame.element.classList.contains('is-ready')) showHeight(frame)
  } else if (isValueChangeMessage(data)) {
    if (saveValue(id, data.model)) noteChange(id)
    showData(id)
    tell(frame, 'state-changed', { callbackId })
    for (const other of frames.values()) {
      if (other !== frame && other.plugin === plugin)
        tell(other, 'state-changed')
    }
  } else if (isModalChangeMessage(data)) {
    tell(frame, 'state-changed', { callbackId })
    // Every Escape says it too, also where no modal is open.
    if (data.status && place === 'field' && openId() !== id) openModal(id)
    else if (openId() === id) closeModal()
  } else if (isAssetModalChangeMessage(data)) {
    tell(frame, 'asset-selected', { callbackId, ...otherImage(id) })
  }
})

watchInput(window)
document.addEventListener('keydown', ({ key }) => {
  // In the products of a point, in the store, it only closes them.
  if (key === 'Escape' && !document.querySelector(':popover-open')) {
    if (openId()) closeModal()
    else closeCard()
  }
})

/** A frame that goes to another place loads again, so its size can change too. */
const loadModals = () => {
  const hadFocus = PLUGINS.find(({ id }) => hasFocus(id, 'modal'))
  for (const { id } of PLUGINS) {
    const box = boxOf(id, 'modal')
    if (!box) continue
    if (oneColumn.matches) putInSheet(box)
    else beside?.append(box)
  }
  // What isn't shown can't take the focus.
  showSheet(oneColumn.matches ? openId() : undefined)
  for (const plugin of PLUGINS) {
    // A closed one waits for its field, which has the same file.
    const isThere = frames.has(uidOf(plugin.id, 'modal'))
    if (isThere || plugin.id === openId()) {
      load(plugin, 'modal', plugin === hadFocus)
    }
  }
}

const loadFields = () => {
  for (const plugin of PLUGINS) load(plugin, 'field')
}

oneColumn.addEventListener('change', loadModals)
dark.addEventListener('change', () => {
  document.documentElement.classList.toggle('dark', dark.matches)
  loadFields()
  loadModals()
})

for (const { id } of PLUGINS) {
  showData(id)
  for (const code of document.querySelectorAll(
    `.code:has([data-of="${id}"])`,
  )) {
    listenToCopy(id, code)
  }
}
startSheet(closeModal)
loadFields()
loadModals()
startSides(editFromStore)
startCard({
  edit: editFromStore,
  close: closeModal,
  focusOn: (one) =>
    one?.focus({ preventScroll: true, focusVisible: isKeyboard }),
  pageOf: (id) => {
    const { element } = frames.get(uidOf(id, 'modal')) ?? {}
    return element?.classList.contains('is-ready')
      ? element.contentDocument
      : undefined
  },
})
showCard()
