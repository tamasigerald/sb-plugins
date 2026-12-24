import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { addAnnouncements } from './announce'
import { holdFieldHeight, isModalExpected } from './previous-page'
import { showTheme } from './theme'

/**
 * Shows a plugin in the page that Storyblok makes for it.
 *
 * That page has a stylesheet for old plugins. It isn't in a CSS layer, so it
 * wins over Tailwind and changes the font, the sizes and the forms. The
 * plugin's own CSS is in a `style` element, so every linked one can go.
 *
 * Storyblok's SDK closes the modal on every Escape, also on one that cancelled
 * a drag or closed a menu. Those call `preventDefault`, and this listener is
 * added before the SDK's, so it can keep them from it.
 */
export const mount = (plugin: ReactNode) => {
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    link.remove()
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && event.defaultPrevented) {
      event.stopImmediatePropagation()
    }
  })
  document.documentElement.lang = 'en'
  const isModal = isModalExpected()
  showTheme(isModal ? 'modal' : 'field')
  holdFieldHeight(isModal)
  const root = document.createElement('div')
  root.id = 'app'
  // Storyblok makes the page transparent. This keeps the text readable when the
  // editor changes its theme, because the plugin only knows the first one.
  root.className = 'bg-page'
  document.body.append(root)
  addAnnouncements()
  createRoot(root).render(plugin)
}
