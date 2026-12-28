import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { answerCentra } from '../../../packages/sb-centra-proxy/test/world'
import { type Answer, never, noAnswer, PROXY, serve } from './network'
import {
  assetOf,
  button,
  CHAIR,
  heard,
  image,
  LOOK,
  noButton,
  open,
  points,
  wait,
} from './open'

const SHIRT = { id: 101, uri: 'example-shirt-blue' }
const NEWEST = { id: 101, uri: 'newest' }
const UPDATED = 'Updated. Publish the story to show it in the store.'
const ONE = '1 product has new data in Centra.'
const TWO = '2 products have new data in Centra.'

/** With points, whatever its products are. */
const lookOf = (...products: (number | object)[]) => ({
  ...LOOK,
  products: products.map((one) =>
    typeof one === 'number' ? { id: one } : one,
  ),
  points: [
    { x: 24.5, y: 61, products: [101] },
    { x: 70, y: 40, products: [101] },
  ],
})
const says = (text: string | RegExp) =>
  waitFor(() => expect(screen.getByText(text)).toBeVisible())
const saysNot = (text: string | RegExp) =>
  expect(screen.queryByText(text)).toBeNull()
const announced = () =>
  document.querySelector('#announcements')?.textContent ?? ''
/** The names of the products are on the points once they are read. */
const arrived = () =>
  waitFor(() => expect(points()[0]).toBe('Point 1: Example shirt, Blue'))

/** What is asked again waits for `go`, which can give it another answer. */
const holdFresh = (network: ReturnType<typeof serve>) => {
  const held = Promise.withResolvers<Answer>()
  const { answer } = network
  network.answer = async (request) => {
    const isFresh = request.url.includes('fresh=true')
    return (isFresh ? await held.promise : answer)(request)
  }
  return { go: (then = answer) => held.resolve(then) }
}

/** A Centra where some texts can be changed, as someone does while the proxy remembers. */
const changingCentra = () => {
  const changes = new Map<string, string>()
  const centra: Answer = async (request) => {
    let text = await (await answerCentra(request)).text()
    for (const [from, to] of changes) text = text.replaceAll(from, to)
    return new Response(text)
  }
  return { centra, change: (from: string, to: string) => changes.set(from, to) }
}

describe('the notice of old copies', () => {
  it('takes the place of the text in grey, is heard, and writes nothing', async () => {
    serve()
    const { saved } = open({
      content: lookOf(101, 102),
      options: { save: 'uri' },
    })
    await says(TWO)
    await heard(TWO)
    expect(screen.getByText(TWO).closest('p')).toHaveClass(
      'text-muted-foreground',
    )
    expect(screen.getByText('2 products, 1 unplaced')).toBeVisible()
    expect(button('Update')).toHaveAccessibleDescription(TWO)
    expect(button('Edit look')).toHaveAccessibleDescription(
      `2 products, 1 unplaced ${TWO}`,
    )
    await wait()
    expect(saved).toEqual([])
  })

  it('isn’t there while a product has no answer, nor without save', async () => {
    const network = serve()
    const { answer } = network
    network.answer = never
    const { change } = open({
      content: lookOf(101, 102),
      options: { save: 'uri' },
    })
    await wait()
    saysNot(/new data/)
    noButton(/^Updat/)
    network.answer = answer
    change({ options: { proxyUrl: PROXY, updates: 'off' } })
    await wait()
    saysNot(/new data/)
    noButton(/^Updat/)
  })

  it.each<[string, object[]]>([
    ['the copies are right', [SHIRT]],
    ['only a missing one has an old copy', [SHIRT, { id: 104, uri: 'hat' }]],
  ])('isn’t there when %s', async (_, products) => {
    serve()
    open({ content: lookOf(...products), options: { save: 'uri' } })
    await arrived()
    await wait()
    saysNot(/new data/)
    noButton(/^Updat/)
  })

  it.each<[string, RegExp, Record<string, string>]>([
    ['a broken limit', /^Only 1 product is allowed/, { max: '1' }],
    ['a wrong option', /^The option view is wrong/, { view: 'grid' }],
    ['a wrong save', /^The option save is wrong/, { save: 'price' }],
  ])('leaves its place to %s', async (_, text, options) => {
    serve()
    open({ content: lookOf(101, 102), options: { save: 'uri', ...options } })
    await arrived()
    await wait()
    expect(screen.getByText(text)).toBeVisible()
    saysNot(/new data/)
    noButton(/^Updat/)
    expect(announced()).not.toMatch(/new data/)
  })

  it('leaves its place to an image that can’t be loaded, and isn’t heard then', async () => {
    const network = serve()
    const { answer } = network
    const held = Promise.withResolvers<void>()
    network.answer = async (request) => {
      await held.promise
      return answer(request)
    }
    open({ content: lookOf(101, 104), options: { save: 'uri' } })
    fireEvent.error(image())
    fireEvent.error(image())
    await heard(/can’t be loaded/)
    held.resolve()
    await says('2 products, 1 unplaced, 1 missing')
    await wait()
    noButton(/^Updat/)
    expect(announced()).toMatch(/can’t be loaded/)
  })

  it('leaves its place to a file that isn’t an image, until another is chosen', async () => {
    serve()
    const { user, choose } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(ONE)
    await user.click(button('Change image'))
    await choose(
      assetOf({ id: 3, filename: 'https://a.storyblok.com/f/1/a/film.mp4' }),
    )
    await says(/isn’t an image/)
    saysNot(ONE)
    noButton('Update')
    await user.click(button('Change image'))
    await says(ONE)
    expect(button('Update')).toBeVisible()
  })

  it('leaves the other two buttons to be pressed', async () => {
    serve()
    const { user, events, saved } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(ONE)
    await user.click(button('Change image'))
    expect(events).toContain('showAssetModal')
    await user.click(button('Edit look'))
    expect(await screen.findByRole('main')).toBeVisible()
    saysNot(/new data/)
    expect(saved).toEqual([])
  })
})

describe('the question about the points', () => {
  const ask = async (network: ReturnType<typeof serve>, isHeld = false) => {
    const { answer } = network
    const held = Promise.withResolvers<void>()
    if (isHeld) {
      network.answer = async (request) => {
        await held.promise
        return answer(request)
      }
    }
    const page = open({ content: lookOf(101), options: { save: 'uri' } })
    if (!isHeld) await heard(ONE)
    await page.user.click(button('Change image'))
    await page.choose(assetOf(CHAIR))
    return { ...page, arrive: held.resolve }
  }

  it('comes first, and the notice is there after it and heard once', async () => {
    const { user, saved } = await ask(serve())
    expect(screen.getByText('Keep the 2 points?')).toBeVisible()
    saysNot(/new data/)
    noButton('Update')
    document.querySelector('#announcements')?.remove()
    await user.click(button('Cancel'))
    expect(screen.getByText(ONE)).toBeVisible()
    expect(button('Change image')).toHaveFocus()
    await wait()
    expect(announced()).toBe('')
    expect(saved).toEqual([])
  })

  it('is heard before a notice that arrives meanwhile', async () => {
    const { user, arrive } = await ask(serve(), true)
    arrive()
    await arrived()
    await wait()
    saysNot(/new data/)
    expect(announced()).toBe('')
    await user.click(button('Cancel'))
    expect(screen.getByText(ONE)).toBeVisible()
    await heard(ONE)
  })

  it('leaves no notice when its answer writes the copies', async () => {
    const { user, saved } = await ask(serve())
    await user.click(button('Keep points'))
    saysNot(/new data/)
    expect(saved).toEqual([{ ...lookOf(SHIRT), image: CHAIR }])
  })
})

describe('updating the copies', () => {
  it('writes fresh ones in one change, and nothing else', async () => {
    const network = serve()
    const old = { id: 104, uri: 'hat' }
    const { user, saved } = open({
      content: lookOf({ id: 102, uri: 'old' }, old, { id: 101, uri: 'old' }),
      // What the editor chose to show stays too.
      options: { save: 'uri', view: 'list' },
    })
    await says('1 missing. 2 have new data in Centra.')
    const before = network.asked.length
    await user.click(button('Update'))
    await says(UPDATED)
    await heard(UPDATED)
    expect(button('Edit look')).toHaveFocus()
    noButton(/^Updat/)
    const trousers = { id: 102, uri: expect.stringContaining('trousers') }
    expect(saved).toEqual([lookOf(trousers, old, SHIRT)])
    const asked = network.asked.slice(before).map(({ url }) => url)
    const items = asked.filter((url) => url.includes('ids='))
    expect(items).toHaveLength(1)
    expect(items[0]).toContain('fresh=true')
  })
  it('says it until something changes, with the missing ones in the counts', async () => {
    serve()
    const { user, choose } = open({
      content: { ...lookOf(101, 104), view: 'list', points: [] },
      options: { save: 'uri' },
    })
    await says('1 missing. 1 has new data in Centra.')
    expect(screen.getByText('2 products')).toBeVisible()
    await user.click(button('Update'))
    await says(UPDATED)
    expect(screen.getByText('2 products, 1 missing')).toBeVisible()
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    await says(/^1 missing, maybe inactive/)
    saysNot(UPDATED)
  })

  it('says a limit that breaks after it, with the missing ones once', async () => {
    serve()
    const { user, change } = open({
      content: lookOf(101, 104),
      options: { save: 'uri', view: 'list' },
    })
    await says('1 missing. 1 has new data in Centra.')
    await user.click(button('Update'))
    await says('2 products, 1 missing')
    change({
      options: {
        proxyUrl: PROXY,
        updates: 'off',
        save: 'uri',
        view: 'list',
        max: '1',
      },
    })
    await says('2 products')
    saysNot(UPDATED)
  })

  it('leaves out what was removed and can still come back', async () => {
    serve()
    const { user, saved, change } = open({
      content: lookOf(101, 102),
      options: { save: 'uri' },
    })
    await says(TWO)
    await user.click(button('Edit look'))
    await user.click(
      await screen.findByRole('button', { name: /^Remove Example trousers/ }),
    )
    await user.click(button('Done'))
    await waitFor(() => expect(saved.at(-1)).toEqual(lookOf(SHIRT)))
    change({
      options: { proxyUrl: PROXY, updates: 'off', save: 'uri,name' },
    })
    await says(ONE)
    await user.click(button('Update'))
    await says(UPDATED)
    expect(saved.at(-1)).toEqual(lookOf({ ...SHIRT, name: 'Example shirt' }))
  })

  it('writes nothing when what the proxy remembered was older', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = open({
      content: lookOf(NEWEST),
      options: { save: 'uri' },
    })
    await says(ONE)
    change('example-shirt-blue', 'newest')
    await user.click(button('Update'))
    await heard('No new data in Centra.')
    await says('Each point opens its own products')
    noButton(/^Updat/)
    expect(button('Edit look')).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('does nothing with a second press, and keeps the focus meanwhile', async () => {
    const network = serve()
    const { user, saved } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(ONE)
    const { go } = holdFresh(network)
    const before = network.asked.length
    await user.click(button('Update'))
    await heard('Updating…')
    const updating = button('Updating…')
    expect(updating).toHaveAttribute('aria-disabled', 'true')
    expect(updating).toHaveFocus()
    expect(screen.getByText(ONE)).toBeVisible()
    await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
    const once = network.asked.length
    await user.click(updating)
    await user.keyboard('{Enter}')
    await wait()
    expect(network.asked).toHaveLength(once)
    go()
    await says(UPDATED)
    expect(saved).toHaveLength(1)
  })

  it('that fails changes nothing, and "Try again" updates', async () => {
    const network = serve()
    const { answer } = network
    const { user, saved } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(ONE)
    network.answer = noAnswer
    await user.click(button('Update'))
    await says(/^No proxy answers/)
    await heard(/^No proxy answers/)
    noButton(/^Updat/)
    saysNot(/new data/)
    expect(button('Try again')).toHaveFocus()

    const { go } = holdFresh(network)
    await user.keyboard('{Enter}')
    const trying = button('Trying…')
    expect(trying).toHaveFocus()
    noButton(/^Updat/)
    expect(screen.getByText(/^No proxy answers/)).toBeVisible()
    await waitFor(() =>
      expect(network.asked.at(-1)?.url).toContain('fresh=true'),
    )
    const once = network.asked.length
    await user.keyboard('{Enter}')
    await wait()
    expect(network.asked).toHaveLength(once)
    expect(saved).toEqual([])
    go(answer)
    await says(UPDATED)
    expect(button('Edit look')).toHaveFocus()
    expect(saved).toEqual([lookOf(SHIRT)])
  })

  describe('isn’t what "Try again" does', () => {
    /** An update that failed, and a proxy that answers when a test says so. */
    const fail = async () => {
      const network = serve()
      const { answer } = network
      const page = open({ content: lookOf(101), options: { save: 'uri' } })
      await says(ONE)
      network.answer = noAnswer
      await page.user.click(button('Update'))
      await says(/^No proxy answers/)
      const stop = () => {
        network.answer = noAnswer
      }
      const start = () => {
        network.answer = answer
      }
      return { ...page, network, stop, start }
    }

    it('when a product that arrived later wasn’t read', async () => {
      const { user, change, saved, network, start } = await fail()
      const before = network.asked.length
      change({ content: lookOf(101, 102) })
      await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
      await wait()
      start()
      await user.click(button('Try again'))
      await says(TWO)
      await wait(600)
      expect(saved).toEqual([])
    })

    it('in another language of the story', async () => {
      const { user, change, saved, start } = await fail()
      change({ language: 'sv', content: lookOf({ id: 101, uri: 'sv' }) })
      start()
      await user.click(button('Try again'))
      await says(ONE)
      expect(saved).toEqual([])
    })

    it('when something was answered since, and another question failed', async () => {
      const { user, change, saved, network, stop, start } = await fail()
      start()
      change({ content: lookOf(101, 102) })
      await says(TWO)
      stop()
      const before = network.asked.length
      change({ content: lookOf(101, 102, 501) })
      await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
      await says(/^No proxy answers/)
      change({ content: lookOf(101, 102) })
      await says('2 products, 1 unplaced')
      start()
      await user.click(button('Try again'))
      await says(TWO)
      expect(saved).toEqual([])
    })
  })

  it('isn’t what "Try again" does when nothing was read', async () => {
    const network = serve()
    const { answer } = network
    network.answer = noAnswer
    const { user, saved } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(/^No proxy answers/)
    network.answer = answer
    await user.click(button('Try again'))
    await says(ONE)
    expect(button('Update')).toBeEnabled()
    expect(saved).toEqual([])
  })
})

describe('what changes while the copies are updated', () => {
  /** Pressed, and waiting for Centra, which has something newer by then. */
  const press = async (content: object = lookOf(101)) => {
    const { centra, change } = changingCentra()
    const network = serve({ centra })
    const page = open({ content, options: { save: 'uri' } })
    await says(/new data in Centra\.$/)
    const { go } = holdFresh(network)
    change('example-shirt-blue', 'newest')
    await page.user.click(button('Update'))
    return { ...page, go }
  }

  it('is the image, which stays, and "Updating…" waits for the question', async () => {
    const { user, choose, saved, go } = await press()
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    expect(screen.getByText('Keep the 2 points?')).toBeVisible()
    noButton('Updating…')
    await user.click(button('Remove points'))
    const changed = { ...lookOf(SHIRT), image: CHAIR, points: [] }
    expect(saved).toEqual([changed])
    // It still works, and the change has written the copies that were known.
    expect(button('Updating…')).toBeVisible()
    saysNot(/new data/)
    go()
    await says(UPDATED)
    expect(saved).toEqual([changed, { ...changed, products: [NEWEST] }])
    // What was removed can still come back.
    await user.click(button('Undo'))
    expect(saved.at(-1)).toEqual({ ...lookOf(NEWEST), image: CHAIR })
  })

  it('ends while the field asks about the points, and the answer keeps it', async () => {
    const { user, choose, saved, go } = await press()
    await user.click(button('Change image'))
    await choose(assetOf(CHAIR))
    go()
    await heard(UPDATED)
    expect(saved).toEqual([lookOf(NEWEST)])
    expect(screen.getByRole('group')).toHaveFocus()
    await user.click(button('Keep points'))
    expect(saved.at(-1)).toEqual({ ...lookOf(NEWEST), image: CHAIR })
  })

  it('is the option save, and nothing is updated without it', async () => {
    const { change, saved, go } = await press()
    change({ options: { proxyUrl: PROXY, updates: 'off' } })
    await waitFor(() => noButton(/^Updat/))
    go()
    await wait(600)
    expect(saved).toEqual([])
  })

  it('is a product that can’t be read, and "Trying…" does nothing', async () => {
    const { centra } = changingCentra()
    const network = serve({ centra })
    const { answer } = network
    const { user, change, saved } = open({
      content: lookOf(101),
      options: { save: 'uri' },
    })
    await says(ONE)
    const held = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (!request.url.includes('fresh=true')) return noAnswer(request)
      await held.promise
      return answer(request)
    }
    await user.click(button('Update'))
    change({ content: lookOf(101, 102) })
    await says(/^No proxy answers/)
    noButton(/^Updat/)
    const before = network.asked.length
    await user.click(button('Trying…'))
    await wait()
    expect(network.asked).toHaveLength(before)
    held.resolve()
    await waitFor(() => expect(button('Try again')).toBeEnabled())
    expect(saved).toEqual([])
  })

  it('stays as another editor left it, with the products that weren’t asked for', async () => {
    const { change, saved, go } = await press()
    const picked = { id: 501, uri: 'mine' }
    const points = [{ x: 1, y: 2, products: [101, 501] }]
    change({ content: { ...lookOf(picked, 101), points } })
    await says('2 products')
    go()
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved).toEqual([{ ...lookOf(picked, NEWEST), points }])
  })

  it('writes nothing in another language of the story', async () => {
    const { change, saved, go } = await press()
    change({ language: 'sv', content: lookOf({ id: 101, uri: 'sv' }) })
    await waitFor(() => expect(button('Update')).toBeEnabled())
    go()
    await wait(600)
    expect(button('Update')).toBeEnabled()
    expect(saved).toEqual([])
  })
})
