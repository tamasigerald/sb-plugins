// For whoever opens the browser's console. The plugins never write one: they run
// in the Storyblok of other people.
import { REPOSITORY } from './plugins.ts'

const CARD = `%cGerald Tamasi%c
Senior Frontend Engineer, Headless Commerce
https://tamasigerald.com

Curious how it works? ${REPOSITORY}`

export const showCard = () =>
  console.log(CARD, 'font-size: 16px; font-weight: 500', '')
