import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VersionLine } from '#components/version-line'
import { useNewVersion } from '#hooks/use-new-version'
import { findNewVersion } from '#lib/new-version'

const MANIFEST =
  'https://raw.githubusercontent.com/tamasigerald/sb-plugins/main/.release-please-manifest.json'

type PluginProps = {
  version?: string
  updates?: string
  storyId?: number
  requestUserContext?: () => Promise<{ isSpaceAdmin: boolean }>
}

const admin = async () => ({ isSpaceAdmin: true })
const editor = async () => ({ isSpaceAdmin: false })

function Plugin({
  version = '0.1.0',
  updates,
  storyId = 1,
  requestUserContext = admin,
}: PluginProps) {
  const newVersion = useNewVersion({
    plugin: 'centra-bundles',
    version,
    updates,
    storyId,
    requestUserContext,
  })
  return (
    <VersionLine
      version={version}
      newVersion={newVersion}
    />
  )
}

const github = vi.fn<typeof fetch>()
const answer = (body: string, status = 200) =>
  github.mockImplementation(async () => new Response(body, { status }))
const release = (version: unknown) =>
  answer(JSON.stringify({ 'plugins/centra-bundles': version }))

/** Long enough for an answer to arrive, when nothing should come of it. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
const line = () => screen.getByText(/^v\d/).parentElement?.textContent

beforeEach(() => {
  vi.stubGlobal('fetch', github)
  github.mockReset()
  sessionStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the version line', () => {
  it('has the version on the first render, and the notice later in the same line', async () => {
    release('0.1.1')
    render(<Plugin />)
    expect(line()).toBe('v0.1.0')

    const link = await screen.findByRole('link', {
      name: /New version: v0\.1\.1/,
    })
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/tamasigerald/sb-plugins/releases/tag/centra-bundles-v0.1.1',
    )
    expect(line()).toMatch(/^v0\.1\.0/)
    expect(line()).not.toContain('may need changes')
    expect(github).toHaveBeenCalledOnce()
    expect(github.mock.calls[0]?.[0]).toBe(MANIFEST)
  })

  it.each([
    ['a new major version', '1.4.2', '2.0.0'],
    ['the first stable version', '0.9.0', '1.0.0'],
    ['a new minor version below 1.0.0', '0.1.0', '0.2.0'],
    ['a minor version with more digits', '0.9.0', '0.10.0'],
  ])(
    'says that the store may need changes for %s',
    async (_, version, latest) => {
      release(latest)
      render(<Plugin version={version} />)
      await screen.findByRole('link', { name: `New version: v${latest}` })
      expect(line()).toContain('The store may need changes')
    },
  )

  it.each([
    ['a new minor version', '1.4.2', '1.5.0'],
    ['a new patch', '1.4.2', '1.4.3'],
    ['a new patch below 1.0.0', '0.1.0', '0.1.1'],
  ])('doesn’t say it for %s', async (_, version, latest) => {
    release(latest)
    render(<Plugin version={version} />)
    await screen.findByRole('link', { name: `New version: v${latest}` })
    expect(line()).not.toContain('may need changes')
  })
})

describe('who GitHub is asked for', () => {
  it.each([
    ['an editor', { requestUserContext: editor }],
    ['an admin with updates off', { updates: 'off' }],
    ['an admin with updates written " Off "', { updates: ' Off ' }],
    [
      'someone the SDK can’t tell about',
      { requestUserContext: () => Promise.reject(new Error('No answer')) },
    ],
    [
      'someone the SDK never answers about',
      { requestUserContext: () => new Promise<never>(() => {}) },
    ],
    [
      'someone whose answer isn’t true or false',
      {
        requestUserContext: async () =>
          ({ isSpaceAdmin: 'yes' }) as unknown as { isSpaceAdmin: boolean },
      },
    ],
  ] satisfies [string, PluginProps][])('never for %s', async (_, props) => {
    release('9.0.0')
    render(<Plugin {...props} />)
    await settle()
    expect(github).not.toHaveBeenCalled()
    expect(line()).toBe('v0.1.0')
  })

  it('sends nothing about the editor or the store', async () => {
    release('0.1.1')
    render(<Plugin />)
    await screen.findByRole('link')
    expect(github.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  })
})

describe('updates turned off while it is asking', () => {
  it('asks GitHub nothing when the SDK answers after that', async () => {
    release('0.1.1')
    let answerAdmin = (_: { isSpaceAdmin: boolean }) => {}
    const requestUserContext = () =>
      new Promise<{ isSpaceAdmin: boolean }>((resolve) => {
        answerAdmin = resolve
      })
    const { rerender } = render(
      <Plugin requestUserContext={requestUserContext} />,
    )
    rerender(
      <Plugin
        requestUserContext={requestUserContext}
        updates="off"
      />,
    )
    answerAdmin({ isSpaceAdmin: true })
    await settle()
    expect(github).not.toHaveBeenCalled()
  })

  it('shows no notice when GitHub answers after that', async () => {
    let answerGithub = (_: Response) => {}
    github.mockImplementation(
      () =>
        new Promise((resolve) => {
          answerGithub = resolve
        }),
    )
    const { rerender } = render(<Plugin />)
    await vi.waitFor(() => expect(github).toHaveBeenCalledOnce())
    rerender(<Plugin updates="off" />)
    answerGithub(Response.json({ 'plugins/centra-bundles': '0.1.1' }))
    await settle()
    expect(line()).toBe('v0.1.0')
  })

  it('takes away the notice that was there', async () => {
    release('0.1.1')
    const { rerender } = render(<Plugin />)
    await screen.findByRole('link')
    rerender(<Plugin updates="off" />)
    expect(line()).toBe('v0.1.0')
  })
})

describe('how often GitHub is asked', () => {
  /** Storyblok loads the plugin again, such as when a block is opened. */
  const loadAgain = (props: PluginProps) => {
    cleanup()
    render(<Plugin {...props} />)
  }

  it('once in a story, and the notice is still there', async () => {
    release('0.1.1')
    render(<Plugin storyId={1} />)
    await screen.findByRole('link')
    loadAgain({ storyId: 1 })
    await screen.findByRole('link')
    expect(github).toHaveBeenCalledOnce()
  })

  it('again when another story is opened', async () => {
    release('0.1.1')
    render(<Plugin storyId={1} />)
    await screen.findByRole('link')
    loadAgain({ storyId: 2 })
    await screen.findByRole('link')
    expect(github).toHaveBeenCalledTimes(2)
  })

  it('not again after it failed', async () => {
    github.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<Plugin />)
    await settle()
    loadAgain({})
    await settle()
    expect(github).toHaveBeenCalledOnce()
  })

  it('again for another plugin of the story, which has its own answer', async () => {
    github.mockImplementation(async () =>
      Response.json({ 'plugins/one': '0.1.1', 'plugins/two': '0.1.2' }),
    )
    const field = { version: '0.1.0', storyId: 1 }
    const one = await findNewVersion({ ...field, plugin: 'one' })
    const two = await findNewVersion({ ...field, plugin: 'two' })
    expect([one?.version, two?.version]).toEqual(['0.1.1', '0.1.2'])
    expect(github).toHaveBeenCalledTimes(2)
  })

  const refuse = () => {
    throw new DOMException('Denied', 'SecurityError')
  }

  // Each with a story of its own, because the page remembers it.
  it.each([
    ['denies its storage', 71, ['getItem', 'setItem']],
    ['has no room left in its storage', 72, ['setItem']],
  ] as const)(
    'once while the page is open, where the browser %s',
    async (_, storyId, methods) => {
      release('0.1.1')
      render(<Plugin storyId={1} />)
      await screen.findByRole('link')
      github.mockClear()

      for (const method of methods) {
        vi.spyOn(Storage.prototype, method).mockImplementation(refuse)
      }
      loadAgain({ storyId })
      await screen.findByRole('link')
      loadAgain({ storyId })
      await screen.findByRole('link')
      expect(github).toHaveBeenCalledOnce()
    },
  )

  it('again for the next story, when the storage works again', async () => {
    release('0.1.1')
    const denied = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(refuse)
    render(<Plugin storyId={73} />)
    await screen.findByRole('link')
    denied.mockRestore()
    loadAgain({ storyId: 74 })
    await screen.findByRole('link')
    loadAgain({ storyId: 74 })
    await screen.findByRole('link')
    expect(github).toHaveBeenCalledTimes(2)
  })
})

describe('a file that says nothing useful', () => {
  it.each([
    ['the same version', () => release('0.1.0')],
    ['an older version', () => release('0.0.9')],
    ['a file that isn’t there', () => answer('404: Not Found', 404)],
    [
      'a version in an error',
      () => answer('{"plugins/centra-bundles":"9.0.0"}', 500),
    ],
    ['a file that isn’t JSON', () => answer('<html></html>')],
    ['a file without this plugin', () => answer('{"plugins/other":"9.0.0"}')],
    ['a list', () => answer('["9.0.0"]')],
    ['nothing', () => answer('null')],
    ['a number', () => release(9)],
    ['an object', () => release({ version: '9.0.0' })],
    ['a version in a list', () => release(['9.0.0'])],
    ['a word', () => release('latest')],
    ['an empty version', () => release('')],
    ['half a version', () => release('9.0')],
    ['a version with a "v"', () => release('v9.0.0')],
    ['a version that isn’t final', () => release('9.0.0-beta.1')],
    ['a version with text after it', () => release('9.0.0 <b>hello</b>')],
    ['a version on two lines', () => release('9.0.0\n9.0.0')],
    ['a version that is an address', () => release('9.0.0/../../evil')],
    [
      'a version with a number too long',
      () => release(`9.${'9'.repeat(40)}.0`),
    ],
    [
      'no connection',
      () => github.mockRejectedValue(new TypeError('Failed to fetch')),
    ],
  ])('shows no notice and no error for %s', async (_, prepare) => {
    const error = vi.spyOn(console, 'error')
    prepare()
    render(<Plugin />)
    await settle()
    expect(github).toHaveBeenCalledOnce()
    expect(line()).toBe('v0.1.0')
    expect(error).not.toHaveBeenCalled()
  })

  it('is not kept', async () => {
    release('9.0.0 <b>hello</b>')
    render(<Plugin />)
    await settle()
    expect(JSON.stringify(sessionStorage)).toContain('centra-bundles')
    expect(JSON.stringify(sessionStorage)).not.toContain('hello')
  })

  it('doesn’t trust what another plugin stored either', async () => {
    release('0.1.1')
    render(<Plugin />)
    await screen.findByRole('link')
    cleanup()
    for (const key of Object.keys(sessionStorage)) {
      const stored = sessionStorage.getItem(key) ?? ''
      sessionStorage.setItem(key, stored.replaceAll('0.1.1', '9.0.0/evil'))
    }
    render(<Plugin />)
    await settle()
    expect(line()).toBe('v0.1.0')
  })
})
