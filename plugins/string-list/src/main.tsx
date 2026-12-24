import { mount } from 'ui/lib/mount'
import { App } from './app'
import './style.css'

mount(<App />)

// Storyblok's generator adds this. It replaces an error of its older plugin API
// that is harder to understand: https://github.com/storyblok/field-plugin/issues/107
throw new Error('This error can be safely ignored. Storyblok causes it.')
