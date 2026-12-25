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

// What a screen reader hears comes a moment later with the same text as the page,
// and `heard` looks for it. Without this, `getByText` can find both.
configure({ defaultIgnore: 'script, style, #announcements' })

afterEach(() => {
  cleanup()
  toast.dismiss()
  document.querySelector('#announcements')?.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})
