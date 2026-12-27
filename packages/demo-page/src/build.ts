// What the build does with the list of plugins: the HTML of each one, so that it
// is there before any script, and its compiled file.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { type DemoPlugin, FIRST_OPEN, fileOf, PLUGINS } from './plugins.ts'

const REPOSITORY = 'https://github.com/tamasigerald/sb-plugins'

const htmlOf = ({ id, does, hasModal, height, touchHeight }: DemoPlugin) => {
  const open = id === FIRST_OPEN ? ' data-open' : ''
  const modal = `<div class="place modal" data-plugin="${id}" data-place="modal"${open}></div>`
  return `
      <section class="plugin" aria-labelledby="${id}">
        <div class="name">
          <h2 id="${id}">${id}</h2>
          <a href="${REPOSITORY}/tree/main/plugins/${id}#readme" aria-label="README of ${id}">README</a>
        </div>
        <p>${does}</p>
        <div
          class="place field"
          data-plugin="${id}"
          data-place="field"${open}
          style="--height: ${height}; --touch-height: ${touchHeight ?? height}"
        ></div>
        ${hasModal ? modal : ''}
      </section>`
}

const compiled = (id: string) => {
  const file = join(
    import.meta.dirname,
    '../../../plugins',
    id,
    'dist/index.js',
  )
  if (!existsSync(file)) {
    throw new Error(
      `${id} isn't built. It has to be in the dependencies of packages/demo-page, and "bun run build:all" there builds it before the page.`,
    )
  }
  return readFileSync(file)
}

/** The letters of the page. Its CSS would ask for them later. */
const FONT = /roboto-latin-wght-normal.*\.woff2$/

const listPlugins: Plugin = {
  name: 'demo-page:list',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replaceAll('%REPOSITORY%', REPOSITORY)
        .replace('<!-- plugins -->', () => PLUGINS.map(htmlOf).join('')),
  },
}

const preloadFont: Plugin = {
  name: 'demo-page:font',
  apply: 'build',
  transformIndexHtml: (_, { path, bundle = {} }) => {
    const file = Object.keys(bundle).find((name) => FONT.test(name))
    if (path !== '/index.html' || !file) return
    const attrs = {
      rel: 'preload',
      href: `/${file}`,
      as: 'font',
      type: 'font/woff2',
      crossorigin: true,
    }
    return [{ tag: 'link', attrs, injectTo: 'head' }]
  },
}

const addCompiledFiles: Plugin = {
  name: 'demo-page:files',
  configureServer: ({ middlewares }) => {
    middlewares.use((request, response, next) => {
      const plugin = PLUGINS.find(({ id }) => fileOf(id) === request.url)
      if (!plugin) return next()
      response.setHeader('Content-Type', 'text/javascript')
      response.end(compiled(plugin.id))
    })
  },
  generateBundle() {
    for (const { id } of PLUGINS) {
      const fileName = fileOf(id).slice(1)
      this.emitFile({ type: 'asset', fileName, source: compiled(id) })
    }
  },
}

export const demoPlugins = (): Plugin[] => [
  listPlugins,
  preloadFont,
  addCompiledFiles,
]
