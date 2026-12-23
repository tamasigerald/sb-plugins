import { afterEach, expect, it, vi } from 'vitest'
import { findNewVersion } from '#lib/new-version'

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

// jsdom doesn't have the locks that keep them from asking at the same time.
it('asks GitHub once for two fields of the same story that load together', async () => {
  const github = vi.fn(async () =>
    Response.json({ 'plugins/centra-bundles': '0.2.0' }),
  )
  vi.stubGlobal('fetch', github)
  const field = { plugin: 'centra-bundles', version: '0.1.0', storyId: 1 }
  const found = await Promise.all([
    findNewVersion(field),
    findNewVersion(field),
  ])

  expect(found.map((one) => one?.version)).toEqual(['0.2.0', '0.2.0'])
  expect(github).toHaveBeenCalledOnce()
})
