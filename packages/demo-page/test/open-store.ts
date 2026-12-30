import { expect } from 'vitest'
import { openPage } from './open-page.ts'

export const COMPUTER = { width: 1280, height: 800 }
export const PHONE = { width: 390, height: 844, hasTouch: true, isMobile: true }
export const SIZES = [
  { name: 'on a computer', size: COMPUTER },
  { name: 'on a phone', size: PHONE },
]

/** The built page, once its plugins are there, with what a visitor does in the store. */
export const openStore = async (
  options: NonNullable<Parameters<typeof openPage>[0]> = {},
) => {
  const opened = await openPage(options)
  const { page, modalOf, openModal, settled } = opened
  await settled()
  const partOf = (id: string) =>
    page.getByRole('region', { name: `${id} in the store` })
  const editOf = (id: string) =>
    partOf(id).getByRole('button', { name: `Edit ${id}` })
  return {
    ...opened,
    partOf,
    editOf,
    showStory: () => page.getByRole('tab', { name: 'In the story' }).click(),
    showStore: () => page.getByRole('tab', { name: 'In the store' }).click(),
    /** From the store. In one column, it goes to the story. */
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
