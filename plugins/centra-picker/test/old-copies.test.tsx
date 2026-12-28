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

/** What is asked again waits for `go`. */
const holdFresh = (network: ReturnType<typeof serve>) => {
  const held = Promise.withResolvers<void>()
  const { answer } = network
  network.answer = async (request) => {
    if (request.url.includes('fresh=true')) await held.promise
    return answer(request)
  }
  return { go: () => held.resolve() }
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
    await says(`1 ${type} 1 ${type} has new data in Centra.`)
    await heard(`1 ${type} has new data in Centra.`)
    expect(button('Update')).toBeEnabled()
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
    expect(updateButton()).toBeNull()
  })

  it('counts several, and says what is missing too', async () => {
    serve()
    const { user } = open({
      content: saveOf('product', 101, 102, { id: 104, uri: 'hat' }),
      options: { save: 'uri' },
    })
    await says('3 products 1 missing. 2 have new data in Centra.')
    await heard('1 missing. 2 have new data in Centra.')
    await user.click(button('Remove Product 104'))
    // Any change writes the copies.
    await says('2 products Open to change them or add more')
  })

  it('says one next to a missing one', async () => {
    serve()
    open({ content: saveOf('product', 101, 104), options: { save: 'uri' } })
    await says('2 products 1 missing. 1 has new data in Centra.')
  })

  it('says several of a type', async () => {
    serve()
    open({
      content: saveOf('category', 1, 2),
      options: { types: 'category', save: 'uri' },
    })
    await says('2 categories 2 categories have new data in Centra.')
  })

  it('isn’t there while an item has no answer', async () => {
    serve().answer = never
    open({ content: saveOf('product', 101), options: { save: 'uri' } })
    await wait()
    expect(header()).toHaveAccessibleName(/Open to change/)
    expect(updateButton()).toBeNull()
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
    expect(updateButton()).toBeNull()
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
    await says('1 product 1 product has new data in Centra.')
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
    expect(updateButton()).toBeNull()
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

it('says nothing of old copies in the picker', async () => {
  const network = serve()
  const { answer } = network
  network.answer = never
  const { user } = open({
    content: saveOf('product', 101),
    options: { save: 'uri' },
  })
  network.answer = answer
  await user.click(header())
  expect(await screen.findByRole('main')).toBeVisible()
  await screen.findByRole('button', { name: /^Remove Example shirt/ })
  await wait()
  expect(document.body.textContent).not.toContain('new data')
})

describe('updating the copies', () => {
  it('asks Centra again, and writes them in one change', async () => {
    const network = serve()
    const { user, saved } = open({
      content: saveOf(
        'product',
        { id: 102, uri: 'old' },
        { id: 104, uri: 'hat', name: 'Old hat' },
        { ...SHIRT, name: 'Old' },
      ),
      options: EVERY_COPY,
    })
    await says('3 products 1 missing. 2 have new data in Centra.')
    const before = network.asked.length
    await user.click(button('Update'))
    await says(`3 products ${UPDATED}`)
    await heard(UPDATED)
    expect(header()).toHaveFocus()
    expect(updateButton()).toBeNull()
    expect(saved).toEqual([
      saveOf(
        'product',
        {
          id: 102,
          uri: expect.stringContaining('example-trousers'),
          name: 'Example trousers',
          productNumber: 'EX-102',
        },
        { id: 104, uri: 'hat', name: 'Old hat' },
        SHIRT,
      ),
    ])
    const asked = network.asked.slice(before).map(({ url }) => url)
    const items = asked.filter((url) => url.includes('/products?'))
    expect(items).toHaveLength(1)
    expect(items[0]).toContain('fresh=true')
  })

  it('writes what Centra has now, and not what the proxy remembers', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = open({
      content: saveOf('product', { id: 101, uri: 'oldest' }),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    change('example-shirt-blue', 'newest')
    await user.click(button('Update'))
    await says(`1 product ${UPDATED}`)
    expect(saved).toEqual([saveOf('product', { id: 101, uri: 'newest' })])
  })

  it('writes nothing when what the proxy remembered was older', async () => {
    const { centra, change } = changingCentra()
    serve({ centra })
    const { user, saved } = open({
      content: saveOf('product', { id: 101, uri: 'newest' }),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    change('example-shirt-blue', 'newest')
    await user.click(button('Update'))
    await says('1 product Open to change them or add more')
    await heard('The saved data is up to date')
    expect(header()).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('doesn’t say that all is up to date when the old item is now missing', async () => {
    const network = serve()
    const { answer } = network
    const { user, saved } = open({
      content: saveOf('product', { id: 101, uri: 'old' }),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    network.answer = async (request) =>
      request.url.includes('/products?')
        ? Response.json({ items: [] })
        : answer(request)
    await user.click(button('Update'))
    await says(/^1 product 1 missing, maybe inactive/)
    await wait()
    expect(announced()).not.toContain('up to date')
    expect(header()).toHaveFocus()
    expect(saved).toEqual([])
  })

  it('says it until the selection changes', async () => {
    serve()
    const { user } = open({
      content: saveOf('product', 101, 102),
      options: { save: 'uri' },
    })
    await says(/have new data/)
    await user.click(button('Update'))
    await says(`2 products ${UPDATED}`)
    await user.click(button(/^Remove Example shirt/))
    await says('1 product Open to change them or add more')
  })

  it('does nothing with a second press, and keeps the focus meanwhile', async () => {
    const network = serve()
    const { user, saved } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    const { go } = holdFresh(network)
    const before = network.asked.length
    await user.click(button('Update'))
    await heard('Updating…')
    const updating = button('Updating…')
    expect(updating).toHaveAttribute('aria-disabled', 'true')
    expect(updating).toHaveFocus()
    expect(header()).toHaveAccessibleName(/has new data in Centra\.$/)
    await waitFor(() => expect(network.asked.length).toBeGreaterThan(before))
    const once = network.asked.length
    await user.click(updating)
    await user.keyboard('{Enter}')
    await wait()
    expect(network.asked).toHaveLength(once)
    go()
    await says(`1 product ${UPDATED}`)
    expect(saved).toHaveLength(1)
  })

  it('that fails changes nothing, and works after trying again', async () => {
    const network = serve()
    const { answer } = network
    const content = saveOf('product', { id: 101, uri: 'old' })
    const { user, saved } = open({ content, options: { save: 'uri' } })
    await says(/has new data/)
    network.answer = noAnswer
    await user.click(button('Update'))
    await says(/^1 product No proxy answers.*Try again$/)
    await heard(/No proxy answers/)
    expect(header()).toHaveFocus()
    expect(updateButton()).toBeNull()
    expect(shown()[0]).toMatch(/^Example shirt/)
    expect(saved).toEqual([])

    network.answer = answer
    await user.click(header())
    await says('1 product 1 product has new data in Centra.')
    await heard('1 product has new data in Centra.')
    expect(saved).toEqual([])
    await user.click(button('Update'))
    await says(`1 product ${UPDATED}`)
    expect(saved).toEqual([
      saveOf('product', { id: 101, uri: 'example-shirt-blue' }),
    ])
  })

  it('says it when the connection no longer has the type', async () => {
    const network = serve()
    const { answer } = network
    const { user, change, saved } = open({
      content: saveOf('brand', 1, 2),
      options: { types: 'product,brand', save: 'uri' },
    })
    await says('2 brands 2 brands have new data in Centra.')
    network.answer = async (request) =>
      request.url.includes('/brands')
        ? Response.json({ error: { code: 'unsupported' } }, { status: 501 })
        : answer(request)
    await user.click(button('Update'))
    await says(/This API has no brands\. Pick something else\.$/)
    await heard(/This API has no brands/)
    expect(updateButton()).toBeNull()
    change({ content: saveOf('brand', 1) })
    await says(/^1 brand This API has no brands/)
    await wait()
    expect(announced()).not.toContain('new data')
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
    const { user } = open({
      content: saveOf('product', 101),
      options: { types: 'product,category,brand,collection', save: 'uri' },
    })
    await says(/has new data/)
    supports = after
    await user.click(button('Update'))
    await says(`1 product ${UPDATED}`)
    await user.click(button(/^Remove Example shirt/))
    await says(/Choose products, categories or collections$/)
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
    const { user } = open({
      content: saveOf('product', 101),
      options: { save: 'uri' },
    })
    await says(/has new data/)
    const { go } = holdFresh(network)
    await user.click(button('Update'))
    leave()
    go()
    await says(`1 product ${UPDATED}`)
    expect(header()).not.toHaveFocus()
  })

  it('leaves the focus where the editor took it', async () => {
    const network = serve()
    const { user } = open({
      content: saveOf('product', 101, 102),
      options: { save: 'uri' },
    })
    await says(/have new data/)
    const { go } = holdFresh(network)
    await user.click(button('Update'))
    button(/^Move Example shirt/).focus()
    go()
    await says(`2 products ${UPDATED}`)
    expect(button(/^Move Example shirt/)).toHaveFocus()
  })
})

describe('what changes while the copies are updated', () => {
  const A = { id: 101, uri: 'example-shirt-blue' }
  /** Pressed, and waiting for Centra, which has something newer by then. */
  const press = async (...items: (number | object)[]) => {
    const { centra, change } = changingCentra()
    const network = serve({ centra })
    const page = open({
      content: saveOf('product', ...items),
      options: { save: 'uri' },
    })
    await says(/new data/)
    const { go } = holdFresh(network)
    change('example-shirt-blue', 'newest')
    await page.user.click(button('Update'))
    return { ...page, go, network }
  }

  it('stays removed', async () => {
    const { user, saved, go } = await press(101, 102)
    await user.click(button(/^Remove Example trousers/))
    expect(saved).toEqual([saveOf('product', A)])
    // It still works, and the removal has written the copies that were known.
    expect(header()).toHaveAccessibleName(/Open to change them or add more$/)
    expect(button('Updating…')).toBeVisible()
    go()
    await says(`1 product ${UPDATED}`)
    expect(updateButton()).toBeNull()
    expect(saved).toEqual([
      saveOf('product', A),
      saveOf('product', { id: 101, uri: 'newest' }),
    ])
    expect(rows()).toHaveLength(1)
  })

  it('says nothing more when nothing is picked any more', async () => {
    const { user, saved, go } = await press(101)
    await user.click(button(/^Remove Example shirt/))
    await says(/^Pick the first/)
    expect(updateButton()).toBeNull()
    go()
    await wait(600)
    expect(saved).toEqual([saveOf('product')])
  })

  it('writes nothing in a story that has no selection any more', async () => {
    const { change, saved, go } = await press(101)
    change({ content: '' })
    await says(/^Pick the first/)
    go()
    await wait(600)
    expect(announced()).toBe('Updating…')
    expect(saved).toEqual([])
  })

  it('stays picked, and where it was moved', async () => {
    const { change, saved, go } = await press(101)
    // As when another editor saves. Its copy can be newer than the proxy's answer.
    const picked = { id: 501, uri: 'mine', name: 'Mine' }
    change({ content: saveOf('product', picked, 101) })
    await waitFor(() => expect(rows()).toHaveLength(2))
    await waitFor(() => expect(shown()[0]).toMatch(/^Example outfit/))
    go()
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved).toEqual([
      saveOf('product', picked, { id: 101, uri: 'newest' }),
    ])
    expect(row(1)).toHaveTextContent('Example outfit')
    // Another update asks for it too.
    await says('2 products 1 product has new data in Centra.')
    expect(button('Update')).toBeEnabled()
  })

  it.each<[string, object[]]>([
    ['nothing is picked any more', []],
    [
      'an item arrived that wasn’t asked for',
      [
        { id: 101, uri: 'newest' },
        { id: 501, uri: 'mine' },
      ],
    ],
  ])('doesn’t say that all is up to date when %s', async (_, items) => {
    const { change, saved, go } = await press(101)
    change({ content: saveOf('product', ...items) })
    await waitFor(() => expect(rows()).toHaveLength(items.length))
    go()
    await wait(600)
    // It ended.
    expect(screen.queryByRole('button', { name: 'Updating…' })).toBeNull()
    expect(announced()).not.toContain('up to date')
    expect(saved).toEqual([])
  })

  it('is the option save, and the new one is used', async () => {
    const { change, saved, go } = await press({ id: 101, uri: 'newest' })
    change({ options: { proxyUrl: PROXY, updates: 'off', save: 'uri,name' } })
    go()
    await says(`1 product ${UPDATED}`)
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
      await waitFor(() =>
        expect(document.body.textContent).not.toContain('new data'),
      )
      expect(updateButton()).toBeNull()
      go()
      await wait(600)
      expect(announced()).not.toContain('up to date')
      expect(saved).toEqual([])
    },
  )

  it('is an item that can’t be loaded, and nothing is written', async () => {
    const { change, saved, go, network } = await press(101)
    network.answer = noAnswer
    change({ content: saveOf('product', 101, 501) })
    await says(/^2 products No proxy answers.*Try again$/)
    go()
    await wait(600)
    await says(/^2 products No proxy answers.*Try again$/)
    await heard(/No proxy answers/)
    expect(saved).toEqual([])
  })

  it('writes nothing in another language of the story', async () => {
    const { change, saved, go } = await press(101)
    change({
      language: 'sv',
      content: saveOf('product', { id: 101, uri: 'sv' }, 102),
    })
    await says('2 products 2 products have new data in Centra.')
    // Nothing of this language is being updated.
    expect(button('Update')).toBeEnabled()
    go()
    await wait(600)
    await says('2 products 2 products have new data in Centra.')
    expect(saved).toEqual([])
  })

  it('has no "Updating…" in another language with the right copies', async () => {
    const { change, saved, go } = await press(101)
    change({ language: 'sv', content: saveOf('product', A) })
    await says('1 product Open to change them or add more')
    expect(updateButton()).toBeNull()
    // Back in the language where it was pressed, it still works.
    change({ language: 'default', content: saveOf('product', 101) })
    expect(
      await screen.findByRole('button', { name: 'Updating…' }),
    ).toBeVisible()
    go()
    await says(`1 product ${UPDATED}`)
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
    await says(`1 product ${UPDATED}`)
    expect(saved).toEqual([saveOf('product', { id: 101, uri: 'newest' })])
  })

  it('writes nothing with the options of another store', async () => {
    const { change, saved, go } = await press(101)
    change({
      options: {
        proxyUrl: 'https://proxy.example.com/centra',
        updates: 'off',
        environment: 'qa',
        save: 'uri',
      },
    })
    await says(/ QA .*has new data/)
    expect(button('Update')).toBeEnabled()
    go()
    await wait(600)
    expect(saved).toEqual([])
  })

  it('writes nothing before the other store answers', async () => {
    const { change, saved, go, network } = await press(101)
    network.answer = never
    const options = { proxyUrl: PROXY, updates: 'off', save: 'uri' }
    change({ options: { ...options, environment: 'qa' } })
    await says(/ QA Open to change/)
    go()
    await wait(600)
    expect(saved).toEqual([])
  })

  it('leaves the update of the other store', async () => {
    const { user, change, saved, go, network } = await press(101)
    const options = { proxyUrl: PROXY, updates: 'off', save: 'uri' }
    change({ options: { ...options, environment: 'qa' } })
    await says(/ QA .*has new data/)
    const other = holdFresh(network)
    await user.click(button('Update'))
    go()
    await wait(600)
    expect(button('Updating…')).toBeVisible()
    expect(saved).toEqual([])
    other.go()
    await says(/ QA Updated/)
    expect(saved).toHaveLength(1)
  })

  it('writes and says nothing when the store is back and has no answer yet', async () => {
    const { change, saved, go, network } = await press(101)
    const options = { proxyUrl: PROXY, updates: 'off', save: 'uri' }
    change({ options: { ...options, environment: 'qa' } })
    await says(/ QA .*has new data/)
    network.answer = never
    change({ options })
    await says('1 product Open to change them or add more')
    go()
    await wait(600)
    expect(announced()).not.toContain('up to date')
    expect(saved).toEqual([])
  })
})
