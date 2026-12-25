import type { STATES } from './states'

const TITLES: Record<keyof typeof STATES, string> = {
  ready: 'Ready',
  unplaced: 'Nothing placed',
  empty: 'Empty',
  loading: 'Loading',
  error: 'Error',
  limit: 'Limit',
  list: 'List view',
  tall: 'Tall image',
  wide: 'Very wide image',
  broken: 'Broken image',
}

const styles = (element: HTMLElement, style: Partial<CSSStyleDeclaration>) => {
  Object.assign(element.style, style)
  return element
}

/** Storyblok's dialog, with its measures: 24 px from the edges and a line with "×". */
export const showDialog = () => {
  const query = new URLSearchParams(location.search)
  const isDark = query.get('theme') === 'dark'
  const state = query.get('state') ?? 'ready'
  document.documentElement.className = 'in-field'
  document.title = `${TITLES[state as keyof typeof STATES] ?? state}: ${document.title}`

  const page = styles(document.body, {
    margin: '0',
    background: isDark ? '#101015' : '#7f8593',
  })
  // With its menu under it: each state is a page, so that a link opens it.
  const dialog = styles(document.createElement('div'), {
    position: 'fixed',
    inset: '24px 24px 60px',
    display: 'flex',
    flexDirection: 'column',
    border: `1px solid ${isDark ? '#4f5059' : '#dbdde2'}`,
    borderRadius: '8px',
    overflow: 'hidden',
    background: isDark ? '#242429' : '#fff',
  })
  const line = styles(document.createElement('div'), {
    flex: 'none',
    height: '52px',
    textAlign: 'right',
    font: '700 24px/52px system-ui',
    paddingRight: '20px',
    color: isDark ? '#fff' : '#1b243f',
  })
  line.textContent = '×'
  const frame = styles(document.createElement('iframe'), {
    flex: '1',
    border: '0',
    minHeight: '0',
    width: '100%',
  }) as HTMLIFrameElement
  frame.title = 'Edit look'
  frame.src = `${location.pathname}?${query}`
  dialog.append(line, frame)

  const menu = styles(document.createElement('nav'), {
    position: 'fixed',
    inset: 'auto 24px 8px',
    display: 'flex',
    gap: '16px',
    overflowX: 'auto',
    whiteSpace: 'nowrap',
    font: '500 14px/44px system-ui',
  })
  const linkTo = (text: string, changes: Record<string, string>) => {
    const link = styles(document.createElement('a'), {
      color: '#fff',
    }) as HTMLAnchorElement
    link.textContent = text
    link.href = `?${new URLSearchParams({ ...Object.fromEntries(query), ...changes })}`
    return link
  }
  menu.append(
    linkTo(isDark ? 'Light' : 'Dark', { theme: isDark ? 'light' : 'dark' }),
    ...Object.entries(TITLES).map(([state, title]) => linkTo(title, { state })),
  )
  page.append(dialog, menu)
}
