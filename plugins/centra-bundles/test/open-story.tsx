import { toast } from 'ui/lib/toast'
import { cdp, page } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { demoProxy } from '../src/demo/proxy'
import { Story, type StoryProps } from './modal-story'
import '../src/style.css'

export type Size = [width: number, height: number]

export const openStory = async (
  [width, height]: Size,
  { ask = demoProxy, saved = [], ...props }: Partial<StoryProps> = {},
) => {
  await page.viewport(width, height)
  // Notices are outside React, and a new page has none.
  toast.dismiss()
  await render(
    <Story
      ask={ask}
      saved={saved}
      {...props}
    />,
  )
}

export const setTouch = (enabled: boolean) =>
  cdp().send('Emulation.setTouchEmulationEnabled', {
    enabled,
    maxTouchPoints: 1,
  })

/** The bundle and the list are there, and no colour is changing. */
export const isStill = () =>
  !document.querySelector('[aria-busy=true]') &&
  !document.getAnimations().some((one) => one instanceof CSSTransition)
