export const LIVE_REGION = 'announcements'

/** Says something to a screen reader, even when it says the same thing twice. */
export const announce = (text: string) => {
  const region = document.getElementById(LIVE_REGION)
  if (!region) return
  region.textContent = ''
  requestAnimationFrame(() => {
    region.textContent = text
  })
}
