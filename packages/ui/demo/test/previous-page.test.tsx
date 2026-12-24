import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useModal } from '#hooks/use-modal'
import { useNewVersion } from '#hooks/use-new-version'
import {
  isModalExpected,
  leave,
  leavePlace,
  leftByPrevious,
  previousFieldHeight,
  previousPage,
} from '#lib/previous-page'

const goTo = (url: string) => history.replaceState(null, '', url)
const FIELD = '/v1/field_types/centra-bundles/get_html?uid=block-orders'

const NOW = 1_800_000_000_000
const at = (time: number) => vi.spyOn(Date, 'now').mockReturnValue(time)

beforeEach(() => {
  goTo(FIELD)
  at(NOW)
})
afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  sessionStorage.clear()
  document.body.style.height = ''
  goTo('/')
})

describe('the page before', () => {
  it('was the field, and the modal is expected, when it was opening', () => {
    leavePlace('opening')
    at(NOW + 200)
    expect(previousPage()).toEqual({ place: 'opening', age: 200 })
    expect(isModalExpected()).toBe(true)
  })

  it('was the modal, which has closed', () => {
    leavePlace('modal')
    expect(previousPage()).toEqual({ place: 'modal', age: 0 })
    expect(isModalExpected()).toBe(false)
  })

  it('is none when the field was left without opening the modal', () => {
    leavePlace('field')
    leave('answer', 1)
    expect(previousPage()).toBeUndefined()
    expect(leftByPrevious('answer')).toBeUndefined()
  })

  it.each([
    ['long ago', 30_000],
    ['in the future, after the clock was changed', -1],
  ])('is none when it was %s', (_, later) => {
    leavePlace('opening')
    leave('answer', 1)
    expect(leftByPrevious('answer')).toBe(1)
    at(NOW + later)
    expect(previousPage()).toBeUndefined()
    expect(leftByPrevious('answer')).toBeUndefined()
  })

  it.each([
    ['field of the plugin', FIELD.replace('orders', 'looks')],
    ['plugin', FIELD.replace('bundles', 'picker')],
  ])('isn’t the one of another %s', (_, url) => {
    leavePlace('opening')
    goTo(url)
    expect(previousPage()).toBeUndefined()
  })

  it.each([
    'null',
    '7',
    '[]',
    '{}',
    'not JSON',
    '{"place":"opening"}',
    '{"place":"opening","at":null}',
    `{"place":"opening","at":"${NOW}x"}`,
    `{"place":"other","at":${NOW}}`,
  ])('is none when another plugin wrote %s', (written) => {
    leavePlace('opening')
    for (const key of Object.keys(sessionStorage)) {
      sessionStorage.setItem(key, written)
    }
    expect(previousPage()).toBeUndefined()
  })

  it('is none, without an error, where the browser denies the storage', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError')
    })
    leavePlace('opening')
    leave('answer', 1)
    expect(previousPage()).toBeUndefined()
    expect(leftByPrevious('answer')).toBeUndefined()
  })

  it.each([-1, 0, 5000, 86.5, '86', '86px;color:red', null, {}])(
    'left no height when it is %j',
    (height) => {
      leavePlace('modal')
      leave('height', height)
      expect(previousFieldHeight()).toBeUndefined()
      leave('height', 86)
      expect(previousFieldHeight()).toBe(86)
    },
  )
})

function Plugin({ isModalOpen }: { isModalOpen: boolean }) {
  const { field, openModal, closeModal } = useModal({
    isModalOpen,
    setModalOpen: () => {},
  })
  return isModalOpen ? (
    <button
      type="button"
      onClick={closeModal}
    >
      Done
    </button>
  ) : (
    <button
      ref={field}
      type="button"
      onClick={openModal}
    >
      Open
    </button>
  )
}

describe('a plugin with a modal', () => {
  /** Storyblok takes the page away, and loads the plugin again. */
  const load = (isModalOpen: boolean) => {
    window.dispatchEvent(new Event('pagehide'))
    cleanup()
    render(<Plugin isModalOpen={isModalOpen} />)
  }
  const press = () => userEvent.click(screen.getByRole('button'))
  const open = async () => {
    vi.spyOn(document.body, 'clientHeight', 'get').mockReturnValue(102)
    load(false)
    await press()
    load(true)
  }

  it('doesn’t take the focus when the story is opened', () => {
    load(false)
    expect(document.body).toHaveFocus()
  })

  it('has the focus in the field after the modal closes', async () => {
    await open()
    at(NOW + 3_600_000)
    // "×": the plugin isn't told, and only hears that its page goes.
    load(false)
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
  })

  it('knows that the modal is opening before the page of the field goes', async () => {
    load(false)
    await press()
    expect(isModalExpected()).toBe(true)
  })

  it('leaves the focus alone when the field comes back too late', async () => {
    await open()
    window.dispatchEvent(new Event('pagehide'))
    cleanup()
    at(NOW + 3000)
    render(<Plugin isModalOpen={false} />)
    expect(document.body).toHaveFocus()
  })

  it('keeps the page as high as the field while the modal is open', async () => {
    await open()
    expect(document.body.style.height).toBe('102px')
    load(false)
    expect(document.body.style.height).toBe('')
  })

  it('has the usual height of a field where nothing could be stored', () => {
    render(<Plugin isModalOpen />)
    expect(document.body.style.height).toBe('86px')
  })
})

const requestUserContext = vi.fn(async () => ({ isSpaceAdmin: false }))
function Version({ updates }: { updates?: string }) {
  const newVersion = useNewVersion({
    plugin: 'centra-bundles',
    version: '0.1.0',
    updates,
    storyId: 1,
    requestUserContext,
  })
  return <p>{newVersion ? newVersion.link : 'None'}</p>
}

describe('the notice of a new version', () => {
  const text = () => screen.getByText(/./).textContent

  beforeEach(() => {
    requestUserContext.mockClear()
    leavePlace('opening')
  })

  it('is in the first render of the modal when the field had it', () => {
    leave('new-version', '0.2.0')
    render(<Version />)
    expect(text()).toMatch(/releases\/tag\/centra-bundles-v0\.2\.0$/)
    expect(requestUserContext).not.toHaveBeenCalled()
  })

  it.each(['0.1.0', '9.0.0/evil', 9, { version: '9.0.0' }])(
    'isn’t shown when what is stored is %j',
    (stored) => {
      leave('new-version', stored)
      render(<Version />)
      expect(text()).toBe('None')
    },
  )

  it('isn’t shown when updates are off', () => {
    leave('new-version', '0.2.0')
    render(<Version updates="off" />)
    expect(text()).toBe('None')
  })

  it('goes away when they are turned off', () => {
    leave('new-version', '0.2.0')
    const { rerender } = render(<Version />)
    rerender(<Version updates="off" />)
    expect(text()).toBe('None')
  })
})
