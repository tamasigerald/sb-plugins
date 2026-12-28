import { type RefObject, useEffectEvent, useLayoutEffect } from 'react'

/** For what goes away with the focus, which something else has to get. */
export const useGoneFocus = (
  ref: RefObject<HTMLElement | null>,
  onGone: () => void,
) => {
  const giveFocus = useEffectEvent(onGone)
  useLayoutEffect(() => {
    const element = ref.current
    return () => {
      if (document.hasFocus() && document.activeElement === element) giveFocus()
    }
  }, [ref])
}
