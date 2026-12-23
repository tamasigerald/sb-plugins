import '@testing-library/jest-dom/vitest'

// jsdom has no layout, so it lacks what the drag library and the CSS ask for.
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= Observer
globalThis.IntersectionObserver ??=
  Observer as unknown as typeof IntersectionObserver
window.matchMedia ??= (query) =>
  ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList
document.getAnimations ??= () => []
Element.prototype.getAnimations ??= () => []
Element.prototype.scrollIntoView ??= () => {}
