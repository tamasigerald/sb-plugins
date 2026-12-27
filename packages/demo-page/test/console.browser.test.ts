import { expect, test } from 'vitest'
import { openPage } from './open-page.ts'

/** Everything that a visitor sees in the console, from before the page loads. */
const readConsole = async () => {
  const errors: string[] = []
  const messages: { type: string; text: string }[] = []
  const { page, settled } = await openPage({
    prepare: async (page) => {
      page.on('pageerror', ({ message }) => errors.push(message))
      page.on('console', async (message) => {
        const type = message.type()
        messages.push({ type, text: await message.args()[0]?.jsonValue() })
      })
    },
  })
  await settled()
  return { page, errors, messages }
}

test('the console has who made the page and where its code is, and nothing else', async () => {
  const { errors, messages } = await readConsole()
  expect(errors).toEqual([])
  expect(messages).toEqual([
    {
      type: 'log',
      text: `%cGerald Tamasi%c
Senior Frontend Engineer, Headless Commerce
https://tamasigerald.com

Curious how it works? https://github.com/tamasigerald/sb-plugins`,
    },
  ])
})

test('another error of a plugin is still in the console', async () => {
  const { page, errors } = await readConsole()
  const plugin = page.frames().find((one) => one.url().includes('string-list'))
  await plugin?.evaluate(() => {
    setTimeout(() => {
      throw new Error('Not the usual one')
    })
  })
  await expect.poll(() => errors).toEqual(['Not the usual one'])
})
