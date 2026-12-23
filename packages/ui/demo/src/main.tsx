import { createRoot } from 'react-dom/client'
import { App } from './app'
import './style.css'

// In Storyblok the page is empty, so the plugin makes its own root.
const root = document.createElement('div')
root.id = 'app'
document.body.append(root)

createRoot(root).render(<App />)

// Storyblok's generator adds this. It replaces an error of its older plugin API
// that is harder to understand: https://github.com/storyblok/field-plugin/issues/107
throw new Error('This error can be safely ignored. Storyblok causes it.')
