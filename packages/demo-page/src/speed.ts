// How fast a finger goes, for what follows it.

/** In px per ms. A faster finger sends it on in its direction. */
export const FLICK = 0.5

/** Under these px, it is a press. */
export const PRESS = 6

/** The speed at the end is the one of these last ms. */
const LATEST = 80

type Point = { y: number; time: number }

export const trackSpeed = () => {
  let latest: Point[] = []
  return {
    start: ({ clientY, timeStamp }: PointerEvent) => {
      latest = [{ y: clientY, time: timeStamp }]
    },
    add: ({ clientY, timeStamp }: PointerEvent) => {
      const recent = latest.filter(({ time }) => timeStamp - time < LATEST)
      latest = [
        // On a slow phone they come far apart, and a speed needs two of them.
        ...(recent.length ? recent : latest.slice(-1)),
        { y: clientY, time: timeStamp },
      ]
    },
    /** In px per ms, down. A finger that stopped before it left has none. */
    at: ({ type, clientY, timeStamp }: PointerEvent) => {
      const [first] = latest
      const last = latest.at(-1)
      if (type === 'pointercancel' || !first || !last) return 0
      if (timeStamp - last.time > LATEST) return 0
      return (clientY - first.y) / Math.max(timeStamp - first.time, 1)
    },
  }
}

/** Over its end, what is dragged gives less and less. */
export const giveLess = (over: number) => over / (1.5 + over / 20)
