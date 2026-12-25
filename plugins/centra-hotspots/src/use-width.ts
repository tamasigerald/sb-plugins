import { type RefObject, useLayoutEffect, useState } from 'react'

/** Of an element, before it is seen. Nothing, where nothing is measured. */
export const useWidth = (ref: RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setWidth(element.clientWidth || undefined)
    measure()
    if (!('ResizeObserver' in window)) return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}
