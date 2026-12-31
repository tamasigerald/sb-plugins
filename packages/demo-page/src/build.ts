// What the build does with the list of plugins: the HTML of each one, so that it
// is there before any script, and its compiled file.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import { linesOf, writeData } from './data.ts'
import {
  type DemoPlugin,
  FIRST_OPEN,
  fileOf,
  PLUGINS,
  REPOSITORY,
  readmeOf,
  SITE,
} from './plugins.ts'
import { Loading } from './store/loading.tsx'
import { TASKS } from './tasks.ts'

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

// lucide's chevron-right, ISC License
const ARROW =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg>'

// lucide's x, ISC License
const CROSS =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>'

// lucide's file-braces, ISC License
const JSON_FILE =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1" /></svg>'

// lucide's copy and check, ISC License
const COPY =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></svg>'
const CHECK =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>'

/** As showData in src/main.ts does it. */
const dataHtml = (value: unknown) =>
  linesOf(writeData(value))
    .map(({ indent, parts }) => {
      const html = parts.map(({ text, kind }) =>
        kind
          ? `<span class="${kind}">${escapeHtml(text)}</span>`
          : escapeHtml(text),
      )
      return `<span class="line" style="--indent: ${indent}">${html.join('')}</span>`
    })
    .join('')

/** The JSON of a plugin, in its box. src/main.ts keeps it as the story is. */
const codeHtml = (id: string, start: unknown) => `<div class="code">
            <div class="bar">
              <p>${JSON_FILE}JSON</p>
              <span role="status"></span>
              <button type="button" class="copy">
                <span>${COPY}Copy<span class="unseen"> the data of ${id}</span></span>
                <span aria-hidden="true">${CHECK}Copied</span>
              </button>
            </div>
            <pre data-of="${id}" role="group" aria-label="Data of ${id} in the story" tabindex="0">${dataHtml(start)}</pre>
          </div>`

/** The first table when the page opens. test/look.test.ts checks its drawing. */
const FIRST_PICTURE =
  '<img class="now" src="/tables/ink.svg" alt="" width="88" height="88" loading="lazy" />'

const startOf = (id: string) => PLUGINS.find((one) => one.id === id)?.start

/** The card with its first task. src/card.ts does the rest. */
const tasksHtml = () => {
  const [first] = TASKS
  if (!first) return ''
  return `
        <section class="tasks" aria-label="What each plugin solves">
          <div class="top">
          <span class="handle"></span>
          <div class="steps">${TASKS.map(
            ({ name }, index) => `
            <button type="button"${index === 0 ? ' aria-current="step"' : ''}>
              <span class="number">${index + 1}</span>${name}<span class="unseen" hidden>, done</span>
            </button>`,
          ).join('')}
          </div>
          <button type="button" class="close" aria-label="Close the tasks">${CROSS}</button>
          </div>
          <div class="task" tabindex="-1">
            ${FIRST_PICTURE}
            <div class="words">
              <p class="task-name">
                <span>${first.id}</span>
                <a href="${readmeOf(first.id)}#install-it" aria-label="Install ${first.id}">Install</a>
              </p>
              <p class="says"><span>${first.problem(startOf(first.id))}</span> <span>Change it as an editor does.</span></p>
            </div>
            <div class="compare" role="group" aria-label="The store" hidden>
              <button type="button" value="before">Before</button>
              <button type="button" value="after">After</button>
            </div>
            <button type="button" class="go">Try it</button>
            <a class="install task-install" href="${REPOSITORY}#install" hidden>Install from GitHub</a>
          </div>
          <ul class="results" role="list" hidden>${TASKS.map(
            ({ id, result }) => `
            <li>
              <span class="result-name">${id}</span>
              <a href="${readmeOf(id)}#install-it" aria-label="Install ${id}">Install</a>
              <span class="result">${result}</span>
              <details class="data" name="results">
                <summary>${ARROW}Data in the story<span class="unseen"> of ${id}</span></summary>
                ${codeHtml(id, startOf(id))}
              </details>
            </li>`,
          ).join('')}
          </ul>
        </section>`
}

const htmlOf = ({
  id,
  does,
  hasModal,
  height,
  touchHeight,
  start,
}: DemoPlugin) => {
  const readme = readmeOf(id)
  const open = id === FIRST_OPEN ? ' data-open' : ''
  const modal = `<div class="place modal" data-plugin="${id}" data-place="modal"${open}></div>`
  return `
      <section class="plugin" aria-labelledby="${id}">
        <div class="name">
          <h2 id="${id}">${id}</h2>
          <a href="${readme}#install-it" aria-label="Install ${id}">Install</a>
        </div>
        <p>${does}</p>
        <div
          class="place field"
          data-plugin="${id}"
          data-place="field"${open}
          style="--height: ${height}; --touch-height: ${touchHeight ?? height}"
        ></div>
        ${hasModal ? modal : ''}
        <details class="data">
          <summary>${ARROW}Data in the story<span class="unseen"> of ${id}</span></summary>
          ${codeHtml(id, start)}
          <a href="${readme}#read-it-in-a-store" aria-label="How a store reads it, ${id}">How a store reads it</a>
        </details>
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

/** What a search and a shared link say of the page. */
const DESCRIPTION =
  'Order bundles, pick products and place them on an image, without leaving the story. Try the plugins here, with invented products and without an account.'

const listPlugins: Plugin = {
  name: 'demo-page:list',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replaceAll('%REPOSITORY%', REPOSITORY)
        .replaceAll('%SITE%', SITE)
        .replaceAll('%DESCRIPTION%', DESCRIPTION)
        .replace('<!-- tasks -->', tasksHtml)
        .replace('<!-- plugins -->', () => PLUGINS.map(htmlOf).join(''))
        .replace('<!-- store -->', () =>
          renderToStaticMarkup(createElement(Loading)),
        ),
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

/** What Vercel's documentation gives for a page without a framework. */
const VISITS_QUEUE =
  'window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };'

/** Only the page has it: a plugin runs in the Storyblok of other people. */
const countVisits: Plugin = {
  name: 'demo-page:visits',
  apply: 'build',
  transformIndexHtml: (_, { path }) => {
    // Vercel serves the script, so another server would answer with an error.
    if (path !== '/index.html' || !process.env.VERCEL) return
    const src = '/_vercel/insights/script.js'
    return [
      { tag: 'script', children: VISITS_QUEUE, injectTo: 'head' },
      { tag: 'script', attrs: { defer: true, src }, injectTo: 'head' },
    ]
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
  countVisits,
  addCompiledFiles,
]
