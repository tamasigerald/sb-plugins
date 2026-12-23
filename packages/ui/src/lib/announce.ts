const ID = 'announcements'

/** A screen reader only follows a region that was there before its text. */
export const addAnnouncements = () => {
  const existing = document.getElementById(ID)
  if (existing) return existing
  const region = document.createElement('p')
  region.id = ID
  region.ariaLive = 'polite'
  region.className = 'sr-only'
  document.body.append(region)
  return region
}

/** Says something to a screen reader, even when it says the same thing twice. */
export const announce = (text: string) => {
  const region = addAnnouncements()
  region.textContent = ''
  requestAnimationFrame(() => {
    region.textContent = text
  })
}
