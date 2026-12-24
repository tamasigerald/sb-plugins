import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'ui/lib/toast'
import { afterEach, vi } from 'vitest'

// jsdom has none, and the notices and the modal ask for it. Its window is 1024 px
// wide, which has room for both panes.
window.matchMedia ??= (query) =>
  ({
    matches: query === '(min-width: 48rem)',
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList

afterEach(() => {
  cleanup()
  toast.dismiss()
  document.querySelector('#announcements')?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})
