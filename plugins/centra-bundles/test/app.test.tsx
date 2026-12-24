import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'ui/lib/toast'
import { describe, expect, it, vi } from 'vitest'
import { version } from '../package.json'
import { App } from '../src/app'
import { type Answer, never, noAnswer, PROXY, serve } from './network'
import { openStory, type Story } from './storyblok'

const SAVED = {
  format: 1,
  bundles: [
    { id: 501, sections: [{ id: 12, products: [102, 101] }] },
    { id: 502, sections: [{ id: 14, products: [104, 103] }] },
  ],
}
const proxyUrl = PROXY

const open = ({ options, ...story }: Story = {}) => {
  const storyblok = openStory({ options: { proxyUrl, ...options }, ...story })
  render(<App />)
  return { ...storyblok, user: userEvent.setup() }
}
const field = () => screen.getByRole('button')
/** Until the plugin has asked, and has shown what it was told. */
const answers = (network: ReturnType<typeof serve>) =>
  waitFor(() => expect(network.asked).toHaveLength(2))
const announced = () => document.querySelector('#announcements')?.textContent
const heard = (says: RegExp) => waitFor(() => expect(announced()).toMatch(says))

describe('the count', () => {
  it('is there before the proxy answers', () => {
    serve().answer = never
    open({ content: SAVED })
    expect(field()).toHaveAccessibleName(/^2 custom orders/)
  })

  it('counts one', () => {
    serve()
    open({ content: { ...SAVED, bundles: SAVED.bundles.slice(1) } })
    expect(field()).toHaveAccessibleName(/^1 custom order /)
  })
})

it('says what the plugin does when there is no order, and offers the first', async () => {
  const network = serve()
  const { user, events } = open()
  expect(field()).toHaveAccessibleName(
    'Order the first bundle Choose which products shoppers see first',
  )
  await answers(network)

  await user.click(field())
  expect(screen.getByRole('main', { name: 'Bundle orders' })).toBeVisible()
  expect(events).not.toContain('update')
})

describe('an error', () => {
  const withHealth = (health: () => Response) => async (request: Request) =>
    new URL(request.url).pathname.endsWith('/health')
      ? health()
      : Response.json({ items: [], page: 1, lastPage: 0, total: 0 })
  const supports = { bundles: false }

  type Case = [
    name: string,
    says: RegExp,
    settings: Parameters<typeof serve>[0],
    changes?: { answer?: typeof never; story?: Story },
  ]
  it.each<Case>([
    [
      'a page that isn’t the proxy',
      /No proxy found.*check the option proxyUrl/,
      {},
      {
        answer: async () => new Response('<!doctype html>'),
      },
    ],
    [
      'JSON that isn’t the proxy’s',
      /No proxy found/,
      {},
      {
        answer: async () => Response.json({ hello: 'world' }),
      },
    ],
    [
      'a text in JSON that isn’t the proxy’s',
      /No proxy found/,
      {},
      {
        answer: async () => Response.json('Not found', { status: 404 }),
      },
    ],
    [
      'an error that this version doesn’t know',
      /The proxy failed/,
      {},
      {
        answer: async () =>
          Response.json({ error: { code: 'new_one' } }, { status: 500 }),
      },
    ],
    [
      'a refusal that this version doesn’t know',
      /The proxy failed/,
      {},
      {
        answer: async () =>
          Response.json({ error: { code: 'new_one' } }, { status: 400 }),
      },
    ],
    [
      'a path that the proxy doesn’t have',
      /No proxy found/,
      {
        basePath: '/other',
      },
    ],
    [
      'no answer',
      /No proxy answers\. Try again.*check proxyUrl/,
      {},
      {
        answer: noAnswer,
      },
    ],
    [
      'another site, which refuses the header of the token',
      /No proxy answers.*check proxyUrl/,
      {},
      { story: { options: { proxyUrl: 'https://www.example.com' } } },
    ],
    [
      'a server that failed before the proxy',
      /No proxy answers/,
      {},
      {
        answer: async () => new Response('Bad gateway', { status: 502 }),
      },
    ],
    [
      'access denied',
      /refused access.*add this space/,
      {},
      {
        story: { token: 'other-preview-token' },
      },
    ],
    [
      'the public token',
      /refused access/,
      {},
      {
        story: { token: 'public-token' },
      },
    ],
    [
      'no preview token',
      /no preview token.*A space admin can create one/,
      {},
      {
        story: { token: null },
      },
    ],
    [
      'no QA in the proxy',
      /QA isn’t set up in the proxy.*developer/,
      {
        env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined },
      },
      { story: { options: { environment: 'qa' } } },
    ],
    [
      'a connection without bundles',
      /has no bundles.*Storefront API/,
      {},
      {
        answer: withHealth(() => Response.json({ ok: true, supports })),
      },
    ],
    [
      'a connection without bundles and with a wrong setting',
      /has no bundles/,
      {},
      {
        answer: withHealth(() =>
          Response.json({ ok: false, supports }, { status: 503 }),
        ),
      },
    ],
    [
      'a proxy with a wrong setting',
      /isn’t set up right/,
      {
        env: { CENTRA_TOKEN: undefined },
      },
    ],
    [
      'a Centra that doesn’t answer',
      /Centra doesn’t answer/,
      {
        centra: noAnswer,
      },
    ],
    [
      'a Storyblok that doesn’t answer',
      /Storyblok didn’t confirm/,
      {
        storyblok: noAnswer,
      },
    ],
  ])(
    'explains %s, and keeps the count and the saved order',
    async (_, says, settings, { answer, story } = {}) => {
      const network = serve(settings)
      if (answer) network.answer = answer
      const { events } = open({ content: SAVED, ...story })

      await waitFor(() => expect(field()).toHaveAccessibleName(says))
      expect(field()).toHaveAccessibleName(/^2 custom orders.*Try again$/)
      expect(events).not.toContain('update')
      // The arrow says that the modal opens, and now it doesn't.
      expect(field().querySelectorAll('svg')).toHaveLength(1)
      // What a screen reader hears, because it doesn't follow a button's text.
      await heard(says)
    },
  )

  it('isn’t one when only the health fails', async () => {
    const network = serve()
    network.answer = withHealth(() => new Response('', { status: 500 }))
    open({ content: SAVED })
    await answers(network)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(field()).toHaveAccessibleName(/^2 custom orders Open to change/)
    expect(announced()).toBeFalsy()
  })

  it('comes when the proxy takes too long', async () => {
    const wait = new AbortController()
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(wait.signal)
    const network = serve()
    network.answer = never
    open({ content: SAVED })
    await answers(network)
    expect(timeout).toHaveBeenCalledWith(30_000)
    wait.abort()
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(/No proxy answers/),
    )
  })

  it('offers nothing that can’t be done when there is no order', async () => {
    serve().answer = noAnswer
    open()
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(
        /^No custom orders No proxy answers/,
      ),
    )
  })

  it('is only of the options of now', async () => {
    const network = serve()
    network.answer = noAnswer
    const { change } = open({ content: SAVED })
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(/No proxy answers/),
    )

    network.answer = never
    act(() => change({ options: { proxyUrl, environment: 'qa' } }))
    expect(field()).toHaveAccessibleName(/^2 custom orders QA Open to change/)
  })

  it.each(['the first time', 'trying again'])(
    'isn’t replaced by an old answer that comes late, %s',
    async (when) => {
      const network = serve()
      const old = Promise.withResolvers<void>()
      const late: Answer = async (request) => {
        if (request.url.includes('/qa/')) return noAnswer(request)
        await old.promise
        return new Response('<!doctype html>')
      }
      network.answer = when === 'trying again' ? noAnswer : late
      const { user, change } = open({ content: SAVED })
      if (when === 'trying again') {
        await waitFor(() =>
          expect(field()).toHaveAccessibleName(/No proxy answers/),
        )
        network.answer = late
        await user.click(field())
      }
      act(() => change({ options: { proxyUrl, environment: 'qa' } }))
      await waitFor(() =>
        expect(field()).toHaveAccessibleName(/QA No proxy answers/),
      )
      await heard(/No proxy answers/)

      old.resolve()
      // Longer than the shortest try.
      await act(() => new Promise((resolve) => setTimeout(resolve, 450)))
      expect(field()).toHaveAccessibleName(/No proxy answers.*Try again$/)
      expect(announced()).toMatch(/No proxy answers/)
    },
  )

  it('is tried again once at a time', async () => {
    const network = serve()
    network.answer = noAnswer
    const { user } = open({ content: SAVED })
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(/No proxy answers/),
    )
    network.answer = never
    await user.dblClick(field())
    expect(network.asked).toHaveLength(4)
  })

  it('goes away when trying again works, with the token of now', async () => {
    const network = serve()
    const { user, change } = open({ content: SAVED, token: 'expired' })
    await waitFor(() => expect(field()).toHaveAccessibleName(/refused/))

    act(() => change({ token: 'sb_cpt_editor' }))
    await user.click(field())
    expect(field()).toHaveAccessibleName(/Trying…$/)
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(
        '2 custom orders Open to change them or add more',
      ),
    )
    expect(field()).toHaveFocus()
    expect(network.asked.at(-1)?.headers.get('Authorization')).toBe(
      'Bearer sb_cpt_editor',
    )
  })
})

describe('a screen reader', () => {
  it('hears what trying again does', async () => {
    const network = serve()
    const works = network.answer
    network.answer = noAnswer
    const { user } = open({ content: SAVED })
    await heard(/No proxy answers/)

    network.answer = never
    await user.click(field())
    await heard(/^Trying/)
    cleanup()

    network.answer = noAnswer
    open({ content: SAVED })
    await heard(/No proxy answers/)
    network.answer = works
    await user.click(field())
    await heard(/^It works again$/)
  })

  it('hears an error that has nothing to press', async () => {
    serve()
    open({ options: { environment: 'staging' } })
    await heard(/environment is wrong/)
  })
})

describe('the editor’s token', () => {
  it('goes only to the proxy, in a header', async () => {
    const network = serve()
    open()
    await answers(network)
    for (const request of network.asked) {
      const { url, headers, redirect, credentials, referrerPolicy } = request
      expect(url).not.toContain('preview-token')
      expect(headers.get('Authorization')).toBe('Bearer preview-token')
      // A redirect could take it somewhere else.
      expect(redirect).toBe('error')
      expect(credentials).toBe('omit')
      expect(referrerPolicy).toBe('no-referrer')
      expect(request.cache).toBe('no-store')
    }
  })

  it.each(['http://proxy.example.com', 'proxy.example.com', ''])(
    'goes nowhere with the proxyUrl "%s"',
    async (proxyUrl) => {
      const network = serve()
      open({ options: { proxyUrl, updates: 'off' } })
      expect(await screen.findByText(/option proxyUrl/)).toBeVisible()
      expect([...network.asked, ...network.others]).toEqual([])
    },
  )
})

describe('a wrong option', () => {
  it('is explained with the values it accepts, next to the count', async () => {
    const network = serve()
    const { events, change } = open({
      content: SAVED,
      options: { environment: 'staging' },
    })
    expect(screen.getByText('2 custom orders')).toBeVisible()
    expect(
      screen.getByText(/option environment is wrong.*production or qa/),
    ).toBeVisible()
    // Nothing that is pressed here can correct it.
    expect(screen.queryByRole('button')).toBeNull()
    expect(network.asked).toEqual([])

    act(() => change({ options: { proxyUrl, environment: 'qa' } }))
    expect(field()).toHaveAccessibleName(/^2 custom orders QA/)
    await answers(network)
    expect(events).not.toContain('update')
  })
})

describe('saved data that can’t be used', () => {
  it.each([
    [{ orders: [501] }, /can’t be read.*developer/],
    [{ format: 2, bundles: [] }, /newer version of this plugin.*update it/],
  ])('is explained and left as it is: %j', async (content, says) => {
    const network = serve()
    const { events } = open({ content })
    expect(screen.getByText(says)).toBeVisible()
    expect(screen.getByText('Bundle orders')).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
    expect(network.asked).toEqual([])
    expect(events).not.toContain('update')
  })
})

describe('QA', () => {
  it('is always marked, in the field and in the modal', async () => {
    const network = serve()
    const { user } = open({ options: { environment: 'qa' } })
    expect(within(field()).getByText('QA')).toBeVisible()
    await answers(network)
    for (const { url } of network.asked) {
      expect(url).toMatch(`${PROXY}/qa/v1/`)
    }
    await user.click(field())
    expect(screen.getByText('QA')).toBeVisible()
  })

  it('is marked with an error too', async () => {
    serve().answer = noAnswer
    open({ options: { environment: 'qa' } })
    await waitFor(() =>
      expect(field()).toHaveAccessibleName(/No proxy answers/),
    )
    expect(within(field()).getByText('QA')).toBeVisible()
  })

  it('is marked when another option is wrong', () => {
    serve()
    open({ options: { environment: 'qa', proxyUrl: '' } })
    expect(screen.getByText('QA')).toBeVisible()
  })

  it('isn’t marked in production', async () => {
    serve()
    const { user } = open({ options: { environment: 'production' } })
    expect(screen.queryByText('QA')).toBeNull()
    await user.click(field())
    expect(screen.queryByText('QA')).toBeNull()
  })
})

describe('the modal', () => {
  it('opens and closes with the keyboard, and gives the focus back', async () => {
    serve()
    const { user, events } = open({ content: SAVED })
    await user.tab()
    expect(field()).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('main', { name: 'Bundle orders' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(field()).toHaveFocus()
    await user.click(field())
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(field()).toHaveFocus()
    expect(events).not.toContain('update')
  })

  it('leaves the background of the editor', async () => {
    serve()
    const { user } = open()
    expect(document.documentElement).toHaveClass('in-field')
    await user.click(field())
    expect(document.documentElement).not.toHaveClass('in-field')
  })

  it('doesn’t ask Storyblok for the kind that loads the plugin again', () => {
    serve()
    const { messages } = open()
    expect(messages[0]).toMatchObject({ event: 'loaded' })
    expect(messages[0]).not.toMatchObject({ enablePortalModal: true })
  })

  it('keeps an undo that was offered in it', async () => {
    serve()
    const { user } = open({ content: SAVED })
    await user.click(field())
    const undo = vi.fn()
    act(() => {
      toast('Order removed', { action: { label: 'Undo', onClick: undo } })
    })
    await screen.findByText('Order removed')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledOnce()
    // Sonner takes a moment to remove it, and fails if the page is gone by then.
    await waitFor(() => expect(screen.queryByText('Order removed')).toBeNull())
  })

  it('has the version of the plugin in its last line', async () => {
    serve()
    const { user } = open()
    await user.click(field())
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`v${version}`)
  })
})

describe('looking for a new version', () => {
  it('can be turned off', async () => {
    const network = serve()
    open({ options: { updates: 'off' } })
    await answers(network)
    expect(network.others).toEqual([])
  })

  it('is done for a space admin', async () => {
    const network = serve()
    open()
    await waitFor(() =>
      expect(network.others).toEqual(['raw.githubusercontent.com']),
    )
  })
})

it('needs no token and no network in the demo', async () => {
  const network = serve()
  const { user } = open({
    token: null,
    options: { proxyUrl: 'demo', updates: 'off' },
  })
  // Longer than what the demo takes to answer.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(field()).toHaveAccessibleName(/^Order the first bundle/)
  await user.click(field())
  expect(screen.getByRole('main', { name: 'Bundle orders' })).toBeVisible()
  expect([...network.asked, ...network.others]).toEqual([])
})

it('has the place of the field before Storyblok answers', () => {
  openStory()
  vi.stubGlobal('parent', { postMessage() {} })
  const { container } = render(<App />)
  expect(container.querySelector('[data-slot=field]')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
})

it('says where to open it when it isn’t inside Storyblok', () => {
  render(<App />)
  expect(screen.getByRole('alert').textContent).toMatch(/sandbox/)
})
