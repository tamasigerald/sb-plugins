// What stores copy from the README is what the tests run.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BundleSections } from '../store/bundle-sections'

const FOLDER = join(import.meta.dirname, '..')
const readme = readFileSync(join(FOLDER, 'README.md'), 'utf8')

it.each(readdirSync(join(FOLDER, 'store')))('the README has %s', (file) => {
  const language = file.split('.').at(-1)
  const code = readFileSync(join(FOLDER, 'store', file), 'utf8')
  expect(readme).toContain(`\`\`\`${language}\n${code}\`\`\`\n`)
})

it('its React example shows the products in the editor’s order', () => {
  const items = [
    { id: 101, name: 'Shirt' },
    { id: 102, name: 'Scarf' },
    { id: 103, name: 'Hat' },
  ]
  const orders = {
    format: 1,
    bundles: [{ id: 501, sections: [{ id: 12, products: [102, 999, 101] }] }],
  }
  const { rerender } = render(
    <BundleSections
      orders={orders}
      item={{ id: 501, bundle: { sections: [{ id: 12, items }] } }}
    />,
  )
  const names = () =>
    screen.getAllByRole('listitem').map(({ textContent }) => textContent)
  expect(names()).toEqual(['Scarf', 'Shirt', 'Hat'])

  // A product that isn't a bundle.
  rerender(
    <BundleSections
      orders={orders}
      item={{ id: 501, bundle: null }}
    />,
  )
  expect(screen.queryByRole('listitem')).toBeNull()
})
