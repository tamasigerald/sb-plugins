// The modal of the plugin in a page of its own, to try it on a phone or in a
// simulator, where Storyblok can't be opened. The README says how. Nothing here
// is in the compiled plugin.
import { mount } from 'ui/lib/mount'
import { showDialog } from './dialog'
import { Inside } from './inside'
import '../src/style.css'

// As in Storyblok, the plugin is in a frame.
if (window.parent === window) showDialog()
else mount(<Inside />)
