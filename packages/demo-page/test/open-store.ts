import { expect } from 'vitest'
import { openPage } from './open-page.ts'

export const COMPUTER = { width: 1280, height: 800 }
export const PHONE = { width: 390, height: 844, hasTouch: true, isMobile: true }
export const SIZES = [
  { name: 'on a computer', size: COMPUTER },
  { name: 'on a phone', size: PHONE },
]

/** The built page, once its plugins are there, with what a visitor does in the store. */
export const openStore = async ({
  isWhole = true,
  ...options
}: NonNullable<Parameters<typeof openPage>[0]> & {
  /** Not when one of the plugins doesn't load. */
  isWhole?: boolean
} = {}) => {
  const opened = await openPage(options)
  const { page, modalOf, openModal, settled } = opened
  if (isWhole) await settled()
  const partOf = (id: string) =>
    page.getByRole('region', { name: `${id} in the store` })
  const editOf = (id: string) =>
    partOf(id).getByRole('button', { name: `Edit ${id}` })
  /**
   * While a tab slides to the other one, nothing in the page can be pressed. While
   * the sheet rises or goes away, a press can miss what it was for.
   */
  const slid = () =>
    page.evaluate(async () => {
      await Object(document).activeViewTransition?.finished
      const sheet = document.querySelector('.sheet')
      await Promise.allSettled(
        (sheet?.getAnimations() ?? []).map(({ finished }) => finished),
      )
    })
  /** The browser takes a picture of the page before it slides. */
  const show = async (name: string) => {
    await page.getByRole('tab', { name }).click()
    await page.getByRole('tab', { name, selected: true }).waitFor()
    await slid()
  }
  return {
    ...opened,
    slid,
    partOf,
    editOf,
    showStory: () => show('In the story'),
    /** In one column, the sheet of a modal is over the tabs until it closes. */
    showStore: async () => {
      if ((options.width ?? 1280) < 1041 && (await openModal())) {
        await modalOf(await openModal())
          .getByRole('button', { name: 'Done' })
          .click()
        await expect.poll(openModal).toBe('')
      }
      await show('In the store')
    },
    /** From the store. */
    edit: async (id: string) => {
      await editOf(id).click()
      await expect.poll(openModal).toBe(id)
      return modalOf(id)
    },
    titleOfBundle: () =>
      partOf('centra-bundles').getByRole('heading').innerText(),
    /** The variants of the first section of the bundle, in their order. */
    variants: () =>
      page
        .locator('.choice')
        .first()
        .locator('label')
        .evaluateAll((all) =>
          all.map((one) => (one as HTMLElement).title.split(', ').at(-1)),
        ),
    chosen: () =>
      page.locator('.choice').first().locator('.chosen').innerText(),
  }
}
