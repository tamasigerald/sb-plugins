import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const REPOSITORY = 'https://github.com/tamasigerald/sb-plugins'
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

type PackageJson = {
  packageManager: string
  engines: { node: string }
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

const root = JSON.parse(read('package.json'))

describe.each(readdirSync(join(ROOT, 'starters')))('%s', (name) => {
  const folder = `starters/${name}`
  const { dependencies, devDependencies, ...rest }: PackageJson = JSON.parse(
    read(`${folder}/package.json`),
  )
  const readme = read(`${folder}/README.md`)

  test('has its own lock file, and versions that npm understands', () => {
    const versions = Object.values({ ...dependencies, ...devDependencies })

    expect(existsSync(join(ROOT, folder, 'bun.lock'))).toBe(true)
    expect(versions).not.toHaveLength(0)
    expect(versions.filter((version) => !/^\^\d/.test(version))).toEqual([])
  })

  test('needs only the proxy', () => {
    expect(Object.keys(dependencies)).toEqual(['sb-centra-proxy'])
  })

  // sherif only sees the workspace.
  test('has the versions of the rest of the repository', () => {
    const { catalog } = root.workspaces

    expect(catalog).toMatchObject(devDependencies)
    expect(rest.packageManager).toBe(root.packageManager)
    expect(rest.engines.node).toBe(
      `${read('.node-version').trim().split('.')[0]}.x`,
    )
  })

  test('has no link that breaks when its folder is copied', () => {
    const links = [...readme.matchAll(/\]\(([^)]+)\)/g)].map(([, link]) => link)
    const headings = [...readme.matchAll(/^#+ (.+)$/gm)].map(
      ([, heading = '']) =>
        `#${heading
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .replaceAll(' ', '-')}`,
    )

    expect(links).not.toHaveLength(0)
    expect(
      links.filter(
        (link = '') => !link.startsWith('https://') && !headings.includes(link),
      ),
    ).toEqual([])
  })

  describe('the deploy button', () => {
    const [button = ''] =
      readme.match(/https:\/\/vercel\.com\/new\/clone\?[^)]+/) ?? []
    const parameters = new URLSearchParams(button.split('?')[1])
    const names = parameters.get('env')?.split(',')

    test('copies this folder', () => {
      expect(parameters.get('repository-url')).toBe(
        `${REPOSITORY}/tree/main/${folder}`,
      )
    })

    test('asks for the variables that the proxy requires, and no other', () => {
      const required = [
        ...read('packages/sb-centra-proxy/README.md').matchAll(
          /^\| `(\w+)` \|.*\| Required \|$/gm,
        ),
      ].map(([, variable]) => variable)

      expect(required).toHaveLength(4)
      expect(names).toEqual(required)
    })

    test('fills in only the API, because its address is not secret', () => {
      expect(JSON.parse(parameters.get('envDefaults') ?? '')).toEqual({
        CENTRA_API: 'storefront',
      })
    })

    test('links to the table that says where each value is', () => {
      const [link, anchor] = parameters.get('envLink')?.split('#') ?? []
      const section = readme
        .split('\n## ')
        .find((text) => text.startsWith('The four variables\n'))

      expect(link).toBe(`${REPOSITORY}/blob/main/${folder}/README.md`)
      expect(anchor).toBe('the-four-variables')
      // Vercel shows the link only after a description.
      expect(parameters.get('envDescription')).toBeTruthy()
      for (const name of names ?? []) {
        expect(section).toContain(`| \`${name}\` |`)
      }
    })
  })
})
