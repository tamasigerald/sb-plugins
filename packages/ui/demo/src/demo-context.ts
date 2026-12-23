import { createContext, use } from 'react'
import type { Bundle, Orders } from './data'
import type { States } from './states'

export type Demo = {
  orders: Orders
  setSection: (bundle: Bundle, section: number, ids: number[]) => void
  removeProduct: (bundle: Bundle, section: number, id: number) => void
  removeOrder: (bundle: number, message: string) => void

  states: States
  changeStates: (changes: Partial<States>) => void
  retry: () => void

  openModal: () => void
  closeModal: () => void
}

export const DemoContext = createContext<Demo | null>(null)

export const useDemo = () => {
  const demo = use(DemoContext)
  if (!demo) throw new Error('useDemo needs a DemoContext')
  return demo
}
