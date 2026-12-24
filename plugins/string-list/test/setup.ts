import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'ui/lib/toast'
import { afterEach, vi } from 'vitest'

// jsdom has none, and the notices ask for it.
window.matchMedia ??= (query) =>
  ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList

// The drag library stops the motion of a row before it measures it.
document.getAnimations ??= () => []
Element.prototype.getAnimations ??= () => []

afterEach(() => {
  cleanup()
  toast.dismiss()
  document.querySelector('#announcements')?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})
