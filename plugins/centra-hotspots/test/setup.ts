import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { toast } from 'ui/lib/toast'
import { afterEach, vi } from 'vitest'

// jsdom has none, and the notices and the modal ask for it.
window.matchMedia ??= (query) =>
  ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList

// Nothing moves there either, and the drag library asks what does.
document.getAnimations ??= () => []
Element.prototype.getAnimations ??= () => []
Element.prototype.scrollIntoView ??= () => {}

// As `mount` does, before the SDK listens: that one closes the modal on every
// Escape, also on one that closed something inside it.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.defaultPrevented) {
    event.stopImmediatePropagation()
  }
})

// What a screen reader hears comes a moment later with the same text as the page,
// and `heard` looks for it. Without this, `getByText` can find both.
configure({ defaultIgnore: 'script, style, #announcements' })

// What the tests wait for can take over a second in CI. It ends as soon as it comes.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  toast.dismiss()
  document.querySelector('#announcements')?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})
