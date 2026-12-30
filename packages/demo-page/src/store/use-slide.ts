import { type RefObject, useLayoutEffect, useRef } from 'react'

// "Motion" of DESIGN.md has the values.
const SLIDE = { duration: 260, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' }
const FADE = { duration: 220, easing: 'ease-out' }

/**
 * For the box of a list. An item that changes its place slides there, and a new
 * one fades in. `ids` are its children, in their order. In another `group`,
 * nothing slides, because it is another list.
 */
export const useSlide = <Box extends HTMLElement>(
  ids: number[],
  group = '',
): RefObject<Box | null> => {
  const ref = useRef<Box>(null)
  const places = useRef(new Map<number, { left: number; top: number }>())
  const last = useRef({ order: '', group })
  const order = ids.join()

  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const items = order.split(',').flatMap((id, index) => {
      const item = box.children[index]
      return item instanceof HTMLElement ? [{ id: Number(id), item }] : []
    })
    const read = () => {
      places.current = new Map(
        items.map(({ id, item }) => [
          id,
          { left: item.offsetLeft, top: item.offsetTop },
        ]),
      )
    }

    const isSameList = last.current.order !== '' && last.current.group === group
    last.current = { order, group }
    if (isSameList && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const { id, item } of items) {
        const old = places.current.get(id)
        if (!old) {
          item.animate([{ opacity: 0 }, { opacity: 1 }], FADE)
          continue
        }
        // From where it is seen now, which can be in the middle of a slide.
        const { m41, m42 } = new DOMMatrix(getComputedStyle(item).transform)
        const x = old.left - item.offsetLeft + m41
        const y = old.top - item.offsetTop + m42
        for (const running of item.getAnimations()) running.cancel()
        if (x === 0 && y === 0) continue
        const from = { transform: `translate(${x}px, ${y}px)` }
        item.animate([from, { transform: 'none' }], SLIDE)
      }
    }

    read()
    // Its columns change with its width.
    const observer = new ResizeObserver(read)
    observer.observe(box)
    return () => observer.disconnect()
  }, [order, group])

  return ref
}
