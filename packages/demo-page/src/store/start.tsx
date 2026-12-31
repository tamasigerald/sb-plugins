import { createRoot } from 'react-dom/client'
import { followShown } from '../shown.ts'
import { update } from './now.ts'
import { StorePage } from './store-page.tsx'

/** Puts the store in the place of its loading state, once it has everything. */
export const startStore = async (
  box: HTMLElement,
  edit: (id: string) => void,
) => {
  await update()
  followShown(update)
  createRoot(box).render(<StorePage edit={edit} />)
}
