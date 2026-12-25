import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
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

afterEach(() => {
  cleanup()
  toast.dismiss()
  document.querySelector('#announcements')?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})
