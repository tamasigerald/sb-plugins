import { screen } from '@testing-library/react'
import { act } from 'react'
import { expect, it } from 'vitest'
import { mount } from '#lib/mount'

it('removes the stylesheet that Storyblok adds, and keeps the plugin’s own', async () => {
  document.head.innerHTML = '<style id="own"></style>'
  document.body.innerHTML = '<link rel="stylesheet" href="old.css" />'
  await act(async () => mount(<p>The plugin</p>))

  expect(screen.getByText('The plugin')).toBeInTheDocument()
  expect(document.querySelector('link')).toBeNull()
  expect(document.querySelector('#own')).not.toBeNull()
})
