import { screen, waitFor } from '@testing-library/react'
import type { ItemType } from 'ui/lib/item-types'
import { describe, expect, it, vi } from 'vitest'
import { answerCentra } from '../../../packages/sb-centra-proxy/test/world'
import { type Answer, never, noAnswer, PROXY, serve } from './network'
import {
  button,
  header,
  heard,
  open,
  row,
  rows,
  saveOf,
  shown,
  wait,
} from './open'

const EVERY_COPY = { save: 'uri,name,productNumber' }
const SHIRT = {
  id: 101,
  uri: 'example-shirt-blue',
  name: 'Example shirt',
  productNumber: 'EX-101',
}
/** Its name in Centra has a path, "Women / Shirts". */
const SHIRTS = { id: 3, uri: 'women/shirts', name: 'Shirts' }
const UPDATED = 'Updated. Publish the story to show it in the store.'

const says = (text: string | RegExp) =>
  waitFor(() => expect(header()).toHaveAccessibleName(text))
const arrived = () =>
  waitFor(() =>
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false'),
  )
const announced = () =>
  document.querySelector('#announcements')?.textContent ?? ''
const updateButton = () => screen.queryByRole('button', { name: /^Updat/ })
/** The line of the modal. */
const line = () => document.querySelector('[data-slot=picker-notice]')
const lineSays = (text: string | RegExp) =>
  waitFor(() => {
    const said = line()?.querySelector('p')?.textContent ?? ''
    if (typeof text === 'string') expect(said).toBe(text)
    else expect(said).toMatch(text)
  })
const heading = () => screen.getByRole('heading', { name: 'Selection' })
/** Goes from the field to the modal once the field knows what is old. */
const openLine = async (
  story: Parameters<typeof open>[0],
  text: string | RegExp = /new data in Centra\.$/,
) => {
  const page = open(story)
  await says(/Open to update\.$/)
  await page.user.click(header())
  await lineSays(text)
  return page
}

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
  it.each<[string, ItemType, object]>([
    ['uri', 'product', { ...SHIRT, uri: 'old' }],
    ['name', 'product', { ...SHIRT, name: 'Old' }],
    ['productNumber', 'product', { ...SHIRT, productNumber: 'OLD' }],
    ['uri', 'category', { ...SHIRTS, uri: 'old' }],
    ['name', 'category', { ...SHIRTS, name: 'Women / Shirts' }],
    ['uri that isn’t there', 'product', { ...SHIRT, uri: undefined }],
    ['copy, with only the ID', 'category', { id: 3 }],
  ])('says it of a %s of a %s, and writes nothing', async (_, type, item) => {
    serve()
    const { saved } = open({
      content: saveOf(type, item),
      options: {
        types: type,
        save: type === 'product' ? EVERY_COPY.save : 'uri,name',
      },
    })
    await says(`1 ${type} 1 ${type} has new data in Centra. Open to update.`)
    await heard(`1 ${type} has new data in Centra. Open to update.`)
    expect(updateButton()).toBeNull()
    expect(saved).toEqual([])
  })

  it.each<[string, ItemType, object, Record<string, string>]>([
    ['every copy is the same', 'product', SHIRT, EVERY_COPY],
    [
      'the name is the last part of its path',
      'category',
      SHIRTS,
      { types: 'category', save: 'uri,name' },
    ],
    [
      'the type has no product number',
      'category',
      SHIRTS,
      { types: 'product,category', ...EVERY_COPY },
    ],
    [
      'the old copy isn’t in save',
      'product',
      { ...SHIRT, name: 'Old' },
      { save: 'uri' },
    ],
    ['there is no save', 'product', { id: 101, uri: 'old' }, {}],
  ])('isn’t there when %s', async (_, type, item, options) => {
    serve()
    open({ content: saveOf(type, item), options })
    await arrived()
    await says(/Open to change them or add more$/)
  })

  it('counts several, and says what is missing too', async () => {
    serve()
    const { user } = open({
      content: saveOf('product', 101, 102, { id: 104, uri: 'hat' }),
      options: { save: 'uri' },
    })
    await says('3 products 1 missing. 2 have new data. Open to update.')
    await heard('1 missing. 2 have new data. Open to update.')
    await user.click(button('Remove Product 104'))
    // Any change writes the copies.
    await says('2 products Open to change them or add more')
  })

  it('says one next to a missing one', async () => {
    serve()
    open({ content: saveOf('product', 101, 104), options: { save: 'uri' } })
    await says('2 products 1 missing. 1 has new data. Open to update.')
  })

  it('says several of a type', async () => {
    serve()
    open({
      content: saveOf('category', 1, 2),
      options: { types: 'category', save: 'uri' },
    })
    await says(
      '2 categories 2 categories have new data in Centra. Open to update.',
    )
  })

  it('isn’t there while an item has no answer', async () => {
    serve().answer = never
    open({ content: saveOf('product', 101), options: { save: 'uri' } })
    await wait()
    expect(header()).toHaveAccessibleName(/Open to change/)
  })

  it('goes away until an item that arrives has its answer', async () => {
    const network = serve()
    const { change } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    network.answer = never
    change({ content: saveOf('product', 101, 501) })
    await says('2 products Open to change them or add more')
  })

  it('is there again after the picker, and isn’t said twice', async () => {
    serve()
    const { user } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await heard(/has new data/)
    await user.click(header())
    await screen.findByRole('main')
    document.querySelector('#announcements')?.remove()
    await user.click(button('Done'))
    await says('1 product 1 product has new data in Centra. Open to update.')
    await wait()
    expect(announced()).toBe('')
  })

  it.each<[string, RegExp, Record<string, string>]>([
    [
      'a broken limit',
      /Pick at least 2 products\.$/,
      { save: 'uri', min: '2' },
    ],
    ['a wrong save', /The option save is wrong/, { save: 'price' }],
    ['another wrong option', /The option min is/, { save: 'uri', min: 'x' }],
  ])('leaves its place to %s', async (_, text, options) => {
    serve()
    open({ content: saveOf('product', { id: 101, uri: 'old' }), options })
    await waitFor(() => expect(shown()[0]).toMatch(/^Example shirt/))
    await wait()
    expect(document.querySelector('[data-slot=field]')?.textContent).toMatch(
      text,
    )
    expect(document.body.textContent).not.toContain('new data')
  })

  it('leaves the picker to be opened', async () => {
    serve()
    const { user, saved } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    await user.click(header())
    expect(await screen.findByRole('main')).toBeVisible()
    expect(saved).toEqual([])
  })
})

describe('the line of the modal', () => {
  it('says what is old from the start, once, and writes nothing', async () => {
    serve()
    const { user, saved } = open({
      content: saveOf('product', 101, 102, { id: 104, uri: 'hat' }),
      options: { save: 'uri' },
    })
    await heard('1 missing. 2 have new data. Open to update.')
    await user.click(header())
    document.querySelector('#announcements')?.remove()
    await screen.findByRole('main')
    expect(line()).toHaveTextContent('2 products have new data in Centra.')
    expect(button('Update')).toHaveAccessibleDescription(
      '2 products have new data in Centra.',
    )
    // Where only the results are seen.
    expect(button(/^3 picked/)).toHaveAccessibleName(
      '3 picked, 2 to update, show the selection',
    )
    await wait()
    expect(announced()).toBe('')
    expect(saved).toEqual([])
  })

  it.each<[string, object[], Record<string, string>]>([
    ['every copy is the same', [SHIRT], EVERY_COPY],
    ['there is no save', [{ id: 101, uri: 'old' }], {}],
    ['nothing is picked', [], EVERY_COPY],
    ['the only item is missing', [{ id: 104, uri: 'old' }], EVERY_COPY],
  ])('isn’t there when %s', async (_, items, options) => {
    serve()
    const { user } = open({ content: saveOf('product', ...items), options })
    await waitFor(() => expect(header()).toBeEnabled())
    if (items.length > 0) await arrived()
    await user.click(header())
    await screen.findByRole('main')
    await wait()
    expect(line()).toBeNull()
    expect(button(/^\d picked/)).toHaveAccessibleName(
      `${items.length} picked, show the selection`,
    )
  })

  it.each([
    ['old', 'old', '1 product has new data in Centra.'],
    ['right', 'example-shirt-blue', 'No new data in Centra.'],
  ])('has its place before the data, when it is %s', async (_, uri, says) => {
    const network = serve()
    const { answer } = network
    const held = Promise.withResolvers<void>()
    network.answer = async (request) => {
      await held.promise
      return answer(request)
    }
    const { user } = open({
      content: saveOf('product', { id: 101, uri }),
      options: { save: 'uri' },
    })
    await user.click(header())
    await screen.findByRole('main')
    expect(line()).toHaveTextContent('Checking for new data…')
    expect(updateButton()).toBeNull()
    held.resolve()
    await lineSays(says)
    if (uri === 'old') await heard(says)
  })

  it('isn’t there when the connection doesn’t have the type', async () => {
    const network = serve()
    const { answer } = network
    network.answer = async (request) =>
      request.url.includes('/brands')
        ? Response.json({ error: { code: 'unsupported' } }, { status: 501 })
        : answer(request)
    const { user } = open({
      content: saveOf('brand', 1),
      options: { types: 'product,brand', save: 'uri' },
    })
    await says(/This API has no brands\. Pick something else\.$/)
    await user.click(header())
    await screen.findByRole('main')
    await wait()
    expect(line()).toBeNull()
  })

  it('is heard when it arrives with a limit that is broken', async () => {
    const network = serve()
    const { answer } = network
    const held = Promise.withResolvers<void>()
    network.answer = async (request) => {
      await held.promise
      return answer(request)
    }
    const { user } = open({
      content: saveOf('product', 101),
      options: { save: 'uri', min: '2' },
    })
    await user.click(header())
    await lineSays('Checking for new data…')
    held.resolve()
    await heard('1 product has new data in Centra.')
  })

  it('is also there with a limit that is broken', async () => {
    serve()
    const { user, saved } = open({
      content: saveOf('product', 101),
      options: { save: 'uri', min: '2' },
    })
    await arrived()
    await says(/Pick at least 2 products\.$/)
    await user.click(header())
    await lineSays('1 product has new data in Centra.')
    expect(screen.getByText(/Pick 1 more\./)).toBeVisible()
    await user.click(button('Update'))
    await lineSays(UPDATED)
    expect(saved).toHaveLength(1)
  })

  it('stays when a change has written the copies, goes with the last item, and is back with a new one', async () => {
    serve()
    const { user, saved } = await openLine({
      content: saveOf('product', 101, 102),
      options: { save: 'uri' },
    })
    await user.click(button(/^Remove Example trousers/))
    await lineSays('No new data in Centra.')
    expect(updateButton()).toBeNull()
    expect(saved).toEqual([
      saveOf('product', { id: 101, uri: 'example-shirt-blue' }),
    ])
    await user.click(button(/^Remove Example shirt/))
    expect(line()).toBeNull()
    await user.click(await screen.findByRole('checkbox', { name: /outfit/ }))
    await lineSays('No new data in Centra.')
  })

  it('comes with fresh data', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = open({
      content: saveOf('product', { id: 101, uri: 'example-shirt-blue' }),
      options: { save: 'uri' },
    })
    await arrived()
    await user.click(header())
    await screen.findByRole('main')
    await screen.findByRole('list', { name: 'Products' })
    expect(line()).toBeNull()
    change('example-shirt-blue', 'newest')
    await user.click(button(/^Get fresh data/))
    await lineSays('1 product has new data in Centra.')
    expect(saved).toEqual([])
  })

  it('has a way to try again when the items couldn’t be loaded', async () => {
    const network = serve()
    const { answer } = network
    const held = Promise.withResolvers<void>()
    network.answer = async (request) => {
      await held.promise
      return noAnswer(request)
    }
    const { user } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await user.click(header())
    await lineSays('Checking for new data…')
    held.resolve()
    await lineSays('The proxy stopped answering.')
    network.answer = answer
    const again = line()?.querySelector('button')
    if (!again) throw new Error('There is no "Try again"')
    await user.click(again)
    await lineSays('1 product has new data in Centra.')
    expect(button('Update')).toBeEnabled()
  })
})

describe('updating the copies', () => {
  it('asks Centra again, and writes them in one change', async () => {
    const network = serve()
    const { user, saved } = await openLine(
      {
        content: saveOf(
          'product',
          { id: 102, uri: 'old' },
          { id: 104, uri: 'hat', name: 'Old hat' },
          { ...SHIRT, name: 'Old' },
        ),
        options: EVERY_COPY,
      },
      '2 products have new data in Centra.',
    )
    const before = network.asked.length
    await user.click(button('Update'))
    await lineSays(UPDATED)
    await heard(UPDATED)
    expect(heading()).toHaveFocus()
    expect(updateButton()).toBeNull()
    const written = saveOf(
      'product',
      {
        id: 102,
        uri: expect.stringContaining('example-trousers'),
        name: 'Example trousers',
        productNumber: 'EX-102',
      },
      { id: 104, uri: 'hat', name: 'Old hat' },
      SHIRT,
    )
    expect(saved).toEqual([written])
    const asked = network.asked.slice(before).map(({ url }) => url)
    const items = asked.filter((url) => url.includes('ids='))
    expect(items).toHaveLength(1)
    expect(items[0]).toContain('fresh=true')

    // The field is loaded again, with nothing to say.
    await user.click(button('Done'))
    await says(/^3 products 1 missing, maybe inactive/)
    expect(saved).toEqual([written])
  })

  it('writes what Centra has now, and not what the proxy remembers', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = await openLine({
      content: saveOf('product', { id: 101, uri: 'oldest' }),
      options: { save: 'uri' },
    })
    change('example-shirt-blue', 'newest')
    await user.click(button('Update'))
    await lineSays(UPDATED)
    expect(saved).toEqual([saveOf('product', { id: 101, uri: 'newest' })])
  })

  it('writes nothing when what the proxy remembered was older', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = await openLine({
      content: saveOf('product', { id: 101, uri: 'newest' }),
      options: { save: 'uri' },
    })
    change('example-shirt-blue', 'newest')
    await user.click(button('Update'))
    await lineSays('No new data in Centra.')
    await heard('No new data in Centra.')
    expect(heading()).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('writes nothing when the old item is now missing', async () => {
    const network = serve()
    const { answer } = network
    const { user, saved } = await openLine({
      content: saveOf('product', { id: 101, uri: 'old' }),
      options: { save: 'uri' },
    })
    network.answer = async (request) =>
      request.url.includes('/products?')
        ? Response.json({ items: [] })
        : answer(request)
    await user.click(button('Update'))
    await lineSays('No new data in Centra.')
    await heard('No new data in Centra.')
    expect(screen.getByText('1 product, 1 missing')).toBeVisible()
    expect(heading()).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('says it until the selection changes', async () => {
    serve()
    const { user } = await openLine({
      content: saveOf('product', 101, 102),
      options: { save: 'uri' },
    })
    await user.click(button('Update'))
    await lineSays(UPDATED)
    await user.click(button(/^Remove Example shirt/))
    await lineSays('No new data in Centra.')
  })

  it('does nothing with a second press, and keeps the focus meanwhile', async () => {
    const network = serve()
    const { user, saved } = await openLine({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    const { go } = holdFresh(network)
    const before = network.asked.length
    await user.click(button('Update'))
    await heard('Updating…')
    const updating = button('Updating…')
    expect(updating).toHaveAttribute('aria-disabled', 'true')
    expect(updating).toHaveFocus()
    expect(line()).toHaveTextContent('1 product has new data in Centra.')
    await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
    const once = network.asked.length
    await user.click(updating)
    await user.keyboard('{Enter}')
    await wait()
    expect(network.asked).toHaveLength(once)
    go()
    await lineSays(UPDATED)
    expect(saved).toHaveLength(1)
  })

  it('that fails changes nothing, and works after trying again', async () => {
    const network = serve()
    const { answer } = network
    const { user, saved } = await openLine({
      content: saveOf('product', { id: 101, uri: 'old' }),
      options: { save: 'uri' },
    })
    network.answer = noAnswer
    await user.click(button('Update'))
    await lineSays('The proxy stopped answering.')
    await heard(/No proxy answers/)
    expect(button('Try again')).toHaveFocus()
    expect(shown()[0]).toMatch(/^Example shirt/)
    expect(saved).toEqual([])

    // The same button updates.
    await user.keyboard('{Enter}')
    await heard('Updating…')
    await lineSays('The proxy stopped answering.')
    expect(saved).toEqual([])
    network.answer = answer
    await user.click(button('Try again'))
    await lineSays(UPDATED)
    expect(heading()).toHaveFocus()
    expect(saved).toEqual([
      saveOf('product', { id: 101, uri: 'example-shirt-blue' }),
    ])
  })

  it('works after a failure when the modal had already asked for an item', async () => {
    const network = serve()
    const { answer } = network
    const { user, change, saved } = await openLine({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    change({ content: saveOf('product', 101, 102) })
    await lineSays('2 products have new data in Centra.')
    network.answer = noAnswer
    await user.click(button('Update'))
    await lineSays('The proxy stopped answering.')
    network.answer = answer
    await user.click(button('Try again'))
    await lineSays(UPDATED)
    expect(saved).toHaveLength(1)
  })

  it('that fails is said in the field too, and leaves the notice', async () => {
    const network = serve()
    const { answer } = network
    const { user } = await openLine({
      content: saveOf('product', { id: 101, uri: 'old' }),
      options: { save: 'uri' },
    })
    network.answer = noAnswer
    await user.click(button('Update'))
    await lineSays('The proxy stopped answering.')
    await user.click(button('Done'))
    await says(/^1 product No proxy answers.*Try again$/)
    network.answer = answer
    await user.click(header())
    await says('1 product 1 product has new data in Centra. Open to update.')
    await heard('1 product has new data in Centra. Open to update.')
  })

  it('has no button when only a developer can correct it', async () => {
    const network = serve()
    const { answer } = network
    const { user, saved } = await openLine({
      content: saveOf('product', { id: 101, uri: 'old' }),
      options: { save: 'uri' },
    })
    network.answer = async (request) =>
      request.url.includes('ids=')
        ? Response.json({ error: { code: 'misconfigured' } }, { status: 500 })
        : answer(request)
    await user.click(button('Update'))
    await lineSays('Wrong proxy setup. Ask your developer.')
    expect(line()?.querySelector('button')).toBeNull()
    expect(heading()).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('says it when the connection no longer has the type', async () => {
    const network = serve()
    const { answer } = network
    const { user, change, saved } = await openLine(
      {
        content: saveOf('brand', 1, 2),
        options: { types: 'product,brand', save: 'uri' },
      },
      '2 brands have new data in Centra.',
    )
    network.answer = async (request) =>
      request.url.includes('/brands')
        ? Response.json({ error: { code: 'unsupported' } }, { status: 501 })
        : answer(request)
    await user.click(button('Update'))
    await lineSays('This API has no brands. Pick something else.')
    await heard(/This API has no brands/)
    expect(updateButton()).toBeNull()
    change({ content: saveOf('brand', 1) })
    await waitFor(() => expect(rows()).toHaveLength(1))
    await lineSays('This API has no brands. Pick something else.')
    expect(saved).toEqual([])
  })

  it.each([
    ['before', { brands: false }, undefined],
    ['with it', undefined, { brands: false }],
  ])('knows what the connection said %s', async (_, before, after) => {
    const network = serve()
    const { answer } = network
    let supports = before
    network.answer = async (request) => {
      if (!request.url.endsWith('/health')) return answer(request)
      return supports
        ? Response.json({ ok: true, supports })
        : new Response('', { status: 500 })
    }
    const { user } = await openLine({
      content: saveOf('product', 101),
      options: { types: 'product,category,brand,collection', save: 'uri' },
    })
    supports = after
    await user.click(button('Update'))
    await lineSays(UPDATED)
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent)
    expect(tabs).toEqual(['Products', 'Categories', 'Collections'])
  })

  it.each<[string, () => void]>([
    ['nothing has it', () => (document.activeElement as HTMLElement).blur()],
    [
      'Storyblok has it',
      () => {
        vi.spyOn(document, 'hasFocus').mockReturnValue(false)
      },
    ],
  ])('doesn’t take the focus when %s', async (_, leave) => {
    const network = serve()
    const { user } = await openLine({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    const { go } = holdFresh(network)
    await user.click(button('Update'))
    leave()
    go()
    await lineSays(UPDATED)
    expect(heading()).not.toHaveFocus()
  })

  it('leaves the focus where the editor took it', async () => {
    const network = serve()
    const { user } = await openLine({
      content: saveOf('product', 101, 102),
      options: { save: 'uri' },
    })
    const { go } = holdFresh(network)
    await user.click(button('Update'))
    button(/^Move Example shirt/).focus()
    go()
    await lineSays(UPDATED)
    expect(button(/^Move Example shirt/)).toHaveFocus()
  })
})

describe('what changes while the copies are updated', () => {
  const A = { id: 101, uri: 'example-shirt-blue' }
  const OPTIONS = { proxyUrl: PROXY, updates: 'off', save: 'uri' }
  const isUpdating = () =>
    waitFor(() => expect(button('Updating…')).toBeVisible())
  /** Pressed, and waiting for Centra, which has something newer by then. */
  const press = async (...items: (number | object)[]) => {
    const { centra, change } = changingCentra()
    const network = serve({ centra })
    const page = await openLine({
      content: saveOf('product', ...items),
      options: { save: 'uri' },
    })
    const { answer } = network
    const { go } = holdFresh(network)
    change('example-shirt-blue', 'newest')
    await page.user.click(button('Update'))
    /** Centra answers again, after `go(noAnswer)`. */
    const comeBack = () => {
      network.answer = answer
    }
    return { ...page, go, comeBack, network }
  }

  it('stays removed', async () => {
    const { user, saved, go } = await press(101, 102)
    await user.click(button(/^Remove Example trousers/))
    expect(saved).toEqual([saveOf('product', A)])
    // It still works, and the removal has written the copies that were known.
    expect(line()).toHaveTextContent('Getting fresh data…')
    expect(button('Updating…')).toBeVisible()
    go()
    await lineSays(UPDATED)
    expect(updateButton()).toBeNull()
    expect(saved).toEqual([
      saveOf('product', A),
      saveOf('product', { id: 101, uri: 'newest' }),
    ])
    expect(rows()).toHaveLength(1)
  })

  it('stays removed when the update fails, and "Try again" updates', async () => {
    const { user, saved, go, comeBack } = await press(101, 102)
    await user.click(button(/^Remove Example trousers/))
    go(noAnswer)
    await lineSays('The proxy stopped answering.')
    // The removal has written the copies that were known.
    expect(saved).toEqual([saveOf('product', A)])
    comeBack()
    await user.click(button('Try again'))
    await lineSays(UPDATED)
    expect(saved).toEqual([
      saveOf('product', A),
      saveOf('product', { id: 101, uri: 'newest' }),
    ])
  })

  it('stays picked, with the copies that were known', async () => {
    const { user, saved, go } = await press(101)
    await user.click(await screen.findByRole('checkbox', { name: /outfit/ }))
    await waitFor(() => expect(rows()).toHaveLength(2))
    go()
    await lineSays(UPDATED)
    const outfit = { id: 501, uri: expect.stringContaining('example-outfit') }
    expect(saved).toEqual([
      saveOf('product', A, outfit),
      saveOf('product', { id: 101, uri: 'newest' }, outfit),
    ])
  })

  it('says nothing more when nothing is picked any more', async () => {
    const { user, saved, go } = await press(101)
    await user.click(button(/^Remove Example shirt/))
    expect(line()).toBeNull()
    go()
    await wait(600)
    expect(line()).toBeNull()
    expect(saved).toEqual([saveOf('product')])
  })

  it('writes nothing in a story that has no selection any more', async () => {
    const { change, saved, go } = await press(101)
    change({ content: '' })
    await waitFor(() => expect(line()).toBeNull())
    go()
    await wait(600)
    expect(announced()).toBe('Updating…')
    expect(saved).toEqual([])
  })

  it('stays where it was moved, with its own copy', async () => {
    const { change, saved, go } = await press(101)
    // As when another editor saves. Its copy can be newer than the proxy's answer.
    const picked = { id: 501, uri: 'mine', name: 'Mine' }
    change({ content: saveOf('product', picked, 101) })
    await waitFor(() => expect(rows()).toHaveLength(2))
    await waitFor(() => expect(row(1)).toHaveTextContent('Example outfit'))
    go()
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved).toEqual([
      saveOf('product', picked, { id: 101, uri: 'newest' }),
    ])
    expect(row(1)).toHaveTextContent('Example outfit')
    // Another update asks for it too.
    await lineSays('1 product has new data in Centra.')
    expect(button('Update')).toBeEnabled()
  })

  it('arrives after a failure, and "Try again" updates before it is loaded', async () => {
    const { user, change, saved, go, comeBack, network } = await press(101)
    go(noAnswer)
    await lineSays('The proxy stopped answering.')
    comeBack()
    const again = holdFresh(network)
    const { answer } = network
    const loaded = Promise.withResolvers<void>()
    network.answer = async (request) => {
      if (request.url.includes('ids=501')) await loaded.promise
      return answer(request)
    }
    await user.click(button('Try again'))
    const picked = { id: 501, uri: 'mine' }
    change({ content: saveOf('product', picked, 101) })
    await waitFor(() => expect(network.asked.at(-1)?.url).toContain('ids=501'))
    again.go()
    await lineSays('Checking for new data…')
    await heard(UPDATED)
    expect(saved).toEqual([
      saveOf('product', picked, { id: 101, uri: 'newest' }),
    ])
    loaded.resolve()
    await lineSays('1 product has new data in Centra.')
  })

  it.each<[string, object[]]>([
    ['nothing is picked any more', []],
    ['another item is there instead', [{ id: 501, uri: 'mine' }]],
    [
      'an item arrived that wasn’t asked for',
      [
        { id: 101, uri: 'newest' },
        { id: 501, uri: 'mine' },
      ],
    ],
  ])('doesn’t say that nothing is new when %s', async (_, items) => {
    const { change, saved, go } = await press(101)
    change({ content: saveOf('product', ...items) })
    await waitFor(() => expect(rows()).toHaveLength(items.length))
    // What arrived has its answer, so nothing else is said later.
    await wait(200)
    go()
    await wait(600)
    // It ended.
    expect(screen.queryByRole('button', { name: 'Updating…' })).toBeNull()
    expect(announced()).not.toContain('No new data')
    expect(saved).toEqual([])
  })

  it('is the option save, and the new one is used', async () => {
    const { change, saved, go } = await press({ id: 101, uri: 'newest' })
    change({ options: { ...OPTIONS, save: 'uri,name' } })
    go()
    await lineSays(UPDATED)
    expect(saved).toEqual([
      saveOf('product', { id: 101, uri: 'newest', name: 'Example shirt' }),
    ])
  })

  it.each<[string, Record<string, string>]>([
    ['gone', {}],
    ['wrong', { save: 'price' }],
  ])(
    'is the option save, and nothing is compared when it is %s',
    async (_, save) => {
      const { change, saved, go } = await press({ id: 101, uri: 'newest' })
      change({ options: { proxyUrl: PROXY, updates: 'off', ...save } })
      await waitFor(() => expect(line()).toBeNull())
      go()
      await wait(600)
      expect(announced()).not.toContain('No new data')
      expect(saved).toEqual([])
    },
  )

  it('is an item that can’t be loaded, and nothing is written', async () => {
    const { user, change, saved, go, network } = await press(101)
    const { answer } = network
    network.answer = noAnswer
    change({ content: saveOf('product', 101, 501) })
    await heard(/No proxy answers/)
    go()
    await lineSays('The proxy stopped answering.')
    await wait(600)
    expect(saved).toEqual([])
    // Something was never read, so that comes first.
    network.answer = answer
    await user.click(button('Try again'))
    await lineSays('2 products have new data in Centra.')
    expect(saved).toEqual([])
  })

  it('writes nothing in another language of the story', async () => {
    const { change, saved, go } = await press(101)
    change({
      language: 'sv',
      content: saveOf('product', { id: 101, uri: 'sv' }, 102),
    })
    await lineSays('2 products have new data in Centra.')
    // Nothing of this language is being updated.
    expect(button('Update')).toBeEnabled()
    go()
    await wait(600)
    await lineSays('2 products have new data in Centra.')
    expect(saved).toEqual([])
  })

  it('has no "Updating…" in another language with the right copies', async () => {
    const { change, saved, go } = await press(101)
    change({ language: 'sv', content: saveOf('product', A) })
    await lineSays('No new data in Centra.')
    expect(updateButton()).toBeNull()
    // Back in the language where it was pressed, it still works.
    change({ language: 'default', content: saveOf('product', 101) })
    await isUpdating()
    go()
    await lineSays(UPDATED)
    expect(saved).toEqual([saveOf('product', { id: 101, uri: 'newest' })])
  })

  it('leaves the update of the other language', async () => {
    const { user, change, saved, go, network } = await press(101)
    change({
      language: 'sv',
      content: saveOf('product', { id: 101, uri: 'sv' }),
    })
    await waitFor(() => expect(button('Update')).toBeEnabled())
    const other = holdFresh(network)
    await user.click(button('Update'))
    // Both wait, each one in its language.
    change({ language: 'default', content: saveOf('product', 101, 102) })
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(button('Updating…')).toBeVisible()
    change({
      language: 'sv',
      content: saveOf('product', { id: 101, uri: 'sv' }),
    })
    await waitFor(() => expect(rows()).toHaveLength(1))
    go()
    await wait(600)
    expect(button('Updating…')).toBeVisible()
    expect(saved).toEqual([])
    other.go()
    await lineSays(UPDATED)
    expect(saved).toEqual([saveOf('product', { id: 101, uri: 'newest' })])
  })

  it('writes nothing with the options of another store', async () => {
    const { change, saved, go } = await press(101)
    change({
      options: {
        ...OPTIONS,
        proxyUrl: 'https://proxy.example.com/centra',
        environment: 'qa',
      },
    })
    await waitFor(() => expect(button('Update')).toBeEnabled())
    go()
    await wait(600)
    expect(saved).toEqual([])
  })

  it('writes nothing before the other store answers', async () => {
    const { change, saved, go, network } = await press(101)
    network.answer = never
    change({ options: { ...OPTIONS, environment: 'qa' } })
    await lineSays('Checking for new data…')
    go()
    await wait(600)
    expect(saved).toEqual([])
  })

  it('leaves the update of the other store', async () => {
    const { user, change, saved, go, network } = await press(101)
    change({ options: { ...OPTIONS, environment: 'qa' } })
    await waitFor(() => expect(button('Update')).toBeEnabled())
    const other = holdFresh(network)
    await user.click(button('Update'))
    go()
    await wait(600)
    expect(button('Updating…')).toBeVisible()
    expect(saved).toEqual([])
    other.go()
    await lineSays(UPDATED)
    expect(saved).toHaveLength(1)
  })

  it('writes and says nothing when the store is back and has no answer yet', async () => {
    const { change, saved, go, network } = await press(101)
    change({ options: { ...OPTIONS, environment: 'qa' } })
    await waitFor(() => expect(button('Update')).toBeEnabled())
    network.answer = never
    change({ options: OPTIONS })
    // It is the store where it was pressed.
    await lineSays('Getting fresh data…')
    go()
    await lineSays('Checking for new data…')
    await wait(600)
    expect(announced()).not.toContain('No new data')
    expect(saved).toEqual([])
  })
})
