// The page of one plugin: its compiled file, with the demo page in the place of
// Storyblok's editor. The SDK only talks to app.storyblok.com, so this takes the
// place of `window.parent` and passes the messages on, both ways.
import { isModalChangeMessage } from '@storyblok/field-plugin'
import { fileOf, PLUGINS } from './plugins.ts'
import { STORYBLOK, TAKE_FOCUS, TAKE_FOCUS_UNSEEN } from './protocol.ts'

/** What every plugin throws at its end. Its `main.tsx` says why. */
const USUAL_ERROR = 'This error can be safely ignored. Storyblok causes it.'

const query = new URLSearchParams(location.search)
const isModal = query.get('place') === 'modal'
const plugin = PLUGINS.find(({ id }) => id === query.get('plugin'))
const page = window.parent

/** What has the focus when the modal opens, or when it closes. */
let first: HTMLElement | undefined
/** The last button that was pressed. Safari doesn't give it the focus. */
let pressed: HTMLElement | undefined

const find = (selector: string) => document.querySelector<HTMLElement>(selector)

/** While the field asks something, what opens the modal isn't there. */
const findOpener = () =>
  (plugin?.opener ? find(plugin.opener) : null) ?? find('button')

const takeFocus = (options: FocusOptions = {}) => {
  // What had it is gone when the theme loaded the field again, or when the field
  // asked something in its place.
  const usual = isModal ? find('main') : findOpener()
  const target = first?.isConnected ? first : usual
  target?.focus({ ...options, preventScroll: true })
}

const passMessagesOn = () => {
  const postMessage = (message: unknown) => {
    if (isModalChangeMessage(message) && message.status) {
      first = pressed
    }
    page.postMessage(message, location.origin)
  }
  Object.defineProperty(window, 'parent', { value: { postMessage } })
  addEventListener('message', ({ source, origin, data }) => {
    if (source !== page || origin !== location.origin) return
    if (data === TAKE_FOCUS) takeFocus()
    else if (data === TAKE_FOCUS_UNSEEN) takeFocus({ focusVisible: false })
    else dispatchEvent(new MessageEvent('message', { data, origin: STORYBLOK }))
  })
  document.addEventListener(
    'click',
    ({ target }) => {
      pressed = (target as Element).closest('button') ?? pressed
    },
    true,
  )
}

/**
 * Storyblok loads a plugin again for its modal, and ADR 8 keeps in the tab what
 * one page leaves to the next. Here both are there at the same time, so they get
 * no storage, as in a browser that denies it.
 */
const denyStorage = () => {
  Object.defineProperty(window, 'sessionStorage', {
    get: () => {
      throw new DOMException('Not in the demo page', 'SecurityError')
    },
  })
}

/**
 * A plugin takes the focus as if it were alone. Here it only has it once a
 * visitor is in it: the one that is open from the start must not take it from
 * the page, nor a field from the modal that changes it.
 */
const waitForFocus = () => {
  const { focus } = HTMLElement.prototype
  HTMLElement.prototype.focus = function (options) {
    if (isModal) first ??= this
    if (document.hasFocus()) focus.call(this, options)
  }
}

/** Nobody has to ignore it here, where the older API of Storyblok isn't there. */
const hideUsualError = () => {
  addEventListener('error', (event) => {
    if (event.error?.message === USUAL_ERROR) event.preventDefault()
  })
}

if (plugin && page !== window) {
  hideUsualError()
  passMessagesOn()
  denyStorage()
  waitForFocus()
  const script = document.createElement('script')
  script.type = 'module'
  script.src = fileOf(plugin.id)
  document.body.append(script)
}
