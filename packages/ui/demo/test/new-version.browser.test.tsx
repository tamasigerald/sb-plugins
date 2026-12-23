import { afterEach, expect, it, vi } from 'vitest'
import { findNewVersion } from '#lib/new-version'

const field = { plugin: 'centra-bundles', version: '0.1.0', storyId: 1 }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})

// jsdom doesn't have the locks that keep them from asking at the same time.
it('asks GitHub once for two fields of the same story that load together', async () => {
  const github = vi.fn(async () =>
    Response.json({ 'plugins/centra-bundles': '0.2.0' }),
  )
  vi.stubGlobal('fetch', github)
  const found = await Promise.all([
    findNewVersion(field),
    findNewVersion(field),
  ])

  expect(found.map((one) => one?.version)).toEqual(['0.2.0', '0.2.0'])
  expect(github).toHaveBeenCalledOnce()
})

// As Chrome does in an iframe of another site when it blocks third-party cookies.
it('asks once where the browser denies the storage and the locks', async () => {
  const github = vi.fn(async () =>
    Response.json({ 'plugins/centra-bundles': '0.2.0' }),
  )
  vi.stubGlobal('fetch', github)
  const denied = () => new DOMException('Denied', 'SecurityError')
  vi.spyOn(navigator.locks, 'request').mockRejectedValue(denied())
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw denied()
  })

  expect((await findNewVersion(field))?.version).toBe('0.2.0')
  expect((await findNewVersion(field))?.version).toBe('0.2.0')
  expect(github).toHaveBeenCalledOnce()
})

it('asks once when GitHub can’t be reached', async () => {
  const github = vi.fn(async () => {
    throw new TypeError('Failed to fetch')
  })
  vi.stubGlobal('fetch', github)

  // A story of its own, because the page remembers the one before.
  const found = await findNewVersion({ ...field, storyId: 2 })
  expect(found).toBeUndefined()
  expect(github).toHaveBeenCalledOnce()
})
