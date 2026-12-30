// In one column, the modal is in a sheet over the page, so that what it changes
// is seen over it.
const root = document.documentElement
const sheet = document.querySelector<HTMLElement>('.sheet')

/** Where its top is, as a part of the window. A low one needs more of it. */
const usual = () => (innerHeight < 700 ? 0.26 : 0.42)

export const putInSheet = (box: HTMLElement) => sheet?.append(box)

/** Shows the modal of a plugin, or none. */
export const showSheet = (id: string | undefined) => {
  if (!sheet) return
  sheet.inert = !id
  root.toggleAttribute('data-sheet', Boolean(id))
  root.style.setProperty('--sheet', `${(1 - usual()) * 100}dvh`)
  // The last one is there while the sheet goes away.
  if (!id) return
  for (const box of sheet.querySelectorAll<HTMLElement>('.modal')) {
    box.toggleAttribute('data-shown', box.dataset.plugin === id)
  }
}
