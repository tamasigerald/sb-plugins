import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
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

// Nothing moves there either, and the drag library asks what does.
document.getAnimations ??= () => []
Element.prototype.getAnimations ??= () => []
Element.prototype.scrollIntoView ??= () => {}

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
