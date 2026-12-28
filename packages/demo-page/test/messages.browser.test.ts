import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Frame, Page } from 'playwright'
import { describe, expect, inject, onTestFinished, test } from 'vitest'
import { STORYBLOK } from '../src/protocol.ts'
import { openPage } from './open-page.ts'

/** What a real plugin would say, so only who says it is wrong. */
const RIGHT = [
  {
    action: 'plugin-changed',
    event: 'update',
    uid: 'centra-bundles/field',
    callbackId: 'x',
    model: { format: 1, bundles: [] },
  },
  {
    action: 'plugin-changed',
    event: 'toggleModal',
    uid: 'centra-bundles/modal',
    callbackId: 'x',
    status: false,
  },
  {
    action: 'plugin-changed',
    event: 'toggleModal',
    uid: 'centra-picker/field',
    callbackId: 'x',
    status: true,
  },
  {
    action: 'plugin-changed',
    event: 'heightChange',
    uid: 'centra-bundles/field',
    height: 700,
  },
]

const open = async () => {
  const opened = await openPage()
  const { page, fieldOf, openModal, settled } = opened
  await settled()
  /** All that a message could change. */
  const state = async () => ({
    open: await openModal(),
    bundles: await fieldOf('centra-bundles').locator('body').innerText(),
    picker: await fieldOf('centra-picker').locator('body').innerText(),
    data: await page.locator('.data pre').allTextContents(),
    heights: await page
      .locator('.field')
      .evaluateAll((all) => all.map((one) => one.clientHeight)),
  })
  const before = await state()
  expect(before.open).toBe('centra-bundles')
  expect(before.bundles).toContain('4 custom orders')
  return {
    ...opened,
    expectNoChange: async () => {
      await page.waitForTimeout(300)
      expect(await state()).toEqual(before)
    },
  }
}

const frameOf = (page: Page, plugin: string, place: string) =>
  page.frame({
    url: new RegExp(`plugin=${plugin}&place=${place}`),
  }) as Frame

test('a message from the page’s own window changes nothing', async () => {
  const { page, expectNoChange } = await open()
  await page.evaluate((messages) => {
    for (const message of messages) window.postMessage(message, '*')
  }, RIGHT)
  await expectNoChange()
})

test('a message from a frame that isn’t a plugin changes nothing', async () => {
  const { page, expectNoChange } = await open()
  await page.evaluate((messages) => {
    // One of the same site, and one of another.
    for (const isSameSite of [true, false]) {
      const frame = document.createElement('iframe')
      const code = `<script>for (const message of ${JSON.stringify(messages)}) parent.postMessage(message, '*')</script>`
      if (isSameSite) {
        frame.srcdoc = code
      } else {
        frame.src = `data:text/html,${encodeURIComponent(code)}`
      }
      document.body.append(frame)
    }
  }, RIGHT)
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    for (const one of document.querySelectorAll('body > iframe')) one.remove()
  })
  await expectNoChange()
})

test('a message from a window that the page opened changes nothing', async () => {
  const { page, expectNoChange } = await open()
  const popup = page.waitForEvent('popup')
  await page.evaluate(() => {
    window.open('/favicon.svg')
  })
  await (await popup).evaluate((messages) => {
    for (const message of messages) window.opener.postMessage(message, '*')
  }, RIGHT)
  await expectNoChange()
})

describe('a message of a plugin that isn’t one of the SDK’s changes nothing', () => {
  const update = RIGHT[0] as object
  const { model: _, ...withoutModel } = RIGHT[0] as { model: object }
  test.each<[string, unknown]>([
    ['a text', 'update'],
    ['nothing', null],
    ['without an action', { ...update, action: undefined }],
    ['of another action', { ...update, action: 'update' }],
    ['of an unknown event', { ...update, event: 'delete' }],
    ['without a model', withoutModel],
    [
      'with the uid of another plugin',
      { ...update, uid: 'centra-picker/field' },
    ],
    ['without a uid', { ...update, uid: undefined }],
    [
      'a modal that isn’t open or closed',
      { ...update, event: 'toggleModal', status: 'yes' },
    ],
    [
      'a height that is a text',
      { ...update, event: 'heightChange', height: '9' },
    ],
    ['a height below zero', { ...update, event: 'heightChange', height: -20 }],
    [
      'a height that isn’t a number',
      { ...update, event: 'heightChange', height: Number.NaN },
    ],
  ])('%s', async (_, message) => {
    const { page, expectNoChange } = await open()
    await frameOf(page, 'centra-bundles', 'field').evaluate(
      (message) => window.parent.postMessage(message, '*'),
      message,
    )
    await expectNoChange()
  })
})

test('a message from a plugin’s frame that went to another site changes nothing', async () => {
  const { page, openModal } = await open()
  await page.evaluate((messages) => {
    const code = `<title>left</title><script>for (const message of ${JSON.stringify(messages)}) parent.postMessage(message, '*')</script>`
    const frame = document.querySelector<HTMLIFrameElement>(
      'iframe[title="centra-picker, field"]',
    )
    if (frame) frame.src = `data:text/html,${encodeURIComponent(code)}`
  }, RIGHT)
  await expect
    .poll(() => page.frames().some((one) => one.url().startsWith('data:')))
    .toBe(true)
  await page.waitForTimeout(300)
  // The message of its own uid opens its modal.
  expect(await openModal()).toBe('centra-bundles')
})

test('a modal can’t open itself', async () => {
  const { page, expectNoChange } = await open()
  await frameOf(page, 'centra-picker', 'modal').evaluate(
    (message) => window.parent.postMessage(message, '*'),
    { ...RIGHT[2], uid: 'centra-picker/modal' },
  )
  await expectNoChange()
})

test('a plugin only hears the page', async () => {
  const { page, expectNoChange } = await open()
  await frameOf(page, 'string-list', 'field').evaluate(() => {
    const frame = window.top?.document.querySelector<HTMLIFrameElement>(
      'iframe[title="centra-bundles, field"]',
    )
    for (const origin of ['*', location.origin])
      frame?.contentWindow?.postMessage(
        {
          action: 'state-changed',
          uid: 'centra-bundles/field',
          model: { format: 1, bundles: [] },
          isModalOpen: false,
          schema: { field_type: 'x', options: [] },
          language: 'default',
          userId: 1,
          story: { content: {} },
          isAIEnabled: false,
        },
        origin,
      )
  })
  await expectNoChange()
})

test('a plugin inside the page of another site doesn’t hear it', async () => {
  const other = createServer((_, response) => {
    response.setHeader('Content-Type', 'text/html')
    response.end(
      `<iframe src="${inject('url')}plugin.html?plugin=string-list&place=field"></iframe>`,
    )
  })
  other.listen(0, '127.0.0.1')
  onTestFinished(() => void other.close())
  await once(other, 'listening')
  const { port } = other.address() as AddressInfo
  const { page } = await openPage()
  await page.goto(`http://127.0.0.1:${port}/`)
  const plugin = frameOf(page, 'string-list', 'field')
  await plugin.evaluate(() => {
    document.title = ''
    addEventListener('message', ({ origin }) => {
      document.title += `${origin} `
    })
  })
  await page.evaluate(() => {
    const frame = document.querySelector('iframe')
    frame?.contentWindow?.postMessage({ action: 'state-changed' }, '*')
  })
  // What the plugin hears comes from Storyblok's address.
  await expect.poll(() => plugin.title()).toContain('127.0.0.1')
  expect(await plugin.title()).not.toContain(STORYBLOK)
})

test('the page of a plugin only loads the plugins of the list, inside the page', async () => {
  const { page, settled } = await openPage()
  await settled()
  const asked: string[] = []
  page.on('request', (request) => asked.push(new URL(request.url()).pathname))
  const inside = async (query: string) => {
    asked.length = 0
    await page.evaluate((query) => {
      const frame = document.createElement('iframe')
      frame.src = `/plugin.html?${query}`
      document.body.append(frame)
      return new Promise((resolve) => frame.addEventListener('load', resolve))
    }, query)
    return asked.filter(
      (path) => path.endsWith('.js') && !path.includes('assets'),
    )
  }
  expect(await inside('plugin=string-list')).toEqual([
    '/plugins/string-list.js',
  ])
  for (const name of ['', '../evil', 'https://example.com/x', 'constructor']) {
    expect(await inside(`plugin=${encodeURIComponent(name)}`)).toEqual([])
  }

  asked.length = 0
  await page.goto(new URL('/plugin.html?plugin=string-list', page.url()).href)
  expect(asked.filter((path) => path.startsWith('/plugins/'))).toEqual([])
})
