import { fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ModalFrame } from '#components/modal-frame'
import { Picture } from '#components/picture'
import { ProductRow } from '#components/product-row'
import { Search } from '#components/search'

/** Whether the key was used, so that the modal doesn't take it too. */
const press = (key: string) =>
  !fireEvent.keyDown(document.activeElement ?? document.body, { key })

function Searching() {
  const [query, setQuery] = useState('oak')
  return (
    <Search
      label="Search products"
      value={query}
      onValueChange={setQuery}
    />
  )
}

describe('the search', () => {
  const field = () => screen.getByRole('searchbox', { name: 'Search products' })

  it('is cleared by Escape, and leaves the next one to the modal', () => {
    render(<Searching />)
    field().focus()
    expect(press('a')).toBe(false)
    expect(field()).toHaveValue('oak')
    expect(press('Escape')).toBe(true)
    expect(field()).toHaveValue('')
    expect(press('Escape')).toBe(false)
  })

  it('has the focus again after its button clears it', () => {
    render(<Searching />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
  })
})

describe('the modal frame', () => {
  const close = vi.fn()
  const inside = createRef<HTMLInputElement>()
  const open = (initialFocus?: typeof inside) =>
    render(
      <ModalFrame
        title="Bundles"
        footer="v0.1.0"
        onClose={close}
        initialFocus={initialFocus}
      >
        <input
          ref={inside}
          aria-label="Inside"
          onKeyDown={(event) =>
            event.key === 'Escape' && event.preventDefault()
          }
        />
      </ModalFrame>,
    )
  const frame = () => screen.getByRole('main', { name: 'Bundles' })
  afterEach(() => {
    close.mockClear()
    vi.restoreAllMocks()
  })

  it('closes with Escape, unless something inside used it', () => {
    open(inside)
    press('Escape')
    expect(close).not.toHaveBeenCalled()
    frame().focus()
    press('a')
    expect(close).not.toHaveBeenCalled()
    press('Escape')
    expect(close).toHaveBeenCalledOnce()
  })

  it('gives the focus to what it is told, or takes it', () => {
    const { unmount } = open(inside)
    expect(inside.current).toHaveFocus()
    unmount()
    open()
    expect(frame()).toHaveFocus()
  })

  it('takes the focus on a touch screen, so that no keyboard opens', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query === '(pointer: coarse)' }) as MediaQueryList,
    )
    open(inside)
    expect(frame()).toHaveFocus()
  })
})

describe('a picture', () => {
  const image = () => document.querySelector('img')

  it('is an icon without an address, and when it can’t be loaded', () => {
    const { rerender } = render(<Picture src="broken.png" />)
    expect(image()).not.toBeNull()
    fireEvent.error(image() as HTMLImageElement)
    expect(image()).toBeNull()
    expect(document.querySelector('svg')).not.toBeNull()

    rerender(<Picture />)
    expect(image()).toBeNull()
    rerender(<Picture src="another.png" />)
    expect(image()).toHaveAttribute('src', 'another.png')
  })
})

describe('a product row', () => {
  const REASON =
    'It may be inactive, or outside the markets that the proxy allows.'

  it('says why a missing product may be missing', () => {
    render(
      <ProductRow
        name="Product 3987"
        mark="missing"
      />,
    )
    expect(screen.getByText(REASON)).toBeInTheDocument()
    expect(screen.getAllByText('Missing in Centra')).not.toHaveLength(0)
  })

  it('says it of no other', () => {
    render(
      <ProductRow
        name="Mug"
        detail="Oat, MU-1"
      />,
    )
    expect(screen.getByText('Oat, MU-1')).toBeInTheDocument()
    expect(screen.queryByText(REASON)).toBeNull()
  })
})
