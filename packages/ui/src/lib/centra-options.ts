/** The options that every plugin for Centra has, as #3 describes them. */
export type CentraOptions = {
  /** Where the proxy is, without a slash at the end. `demo` shows an invented store. */
  proxyUrl?: string
  environment: 'production' | 'qa'
  /** `brand`, `collection`, `category` or the name of a custom attribute. */
  show: string[]
  /** The ID of the price list whose prices are shown. */
  priceList?: number
  /** Whether space admins are told about new versions. */
  updates: boolean
}

export type ProxyAddress = Required<
  Pick<CentraOptions, 'proxyUrl' | 'environment'>
>

export const DEMO = 'demo'

/** What the proxy accepts in one request. */
const MOST_ATTRIBUTES = 20
const ATTRIBUTE = /^[\w.-]{1,100}$/
const MOST_ID = 2 ** 31 - 1

/** What `show` adds of a product, apart from its custom attributes. */
export const DETAILS = ['brand', 'collection', 'category']
const LOCAL = ['localhost', '127.0.0.1', '[::1]']

/** How every explanation of a wrong option goes on. */
export const FIX = 'Ask your developer to set it to'
const WRONG = {
  noProxyUrl: `The option proxyUrl is missing. ${FIX} the proxy’s URL, or to demo.`,
  proxyUrl: `The option proxyUrl is wrong. ${FIX} a URL with https://, without ? or #, or to demo.`,
  proxyUrlOfQa: `The option proxyUrl is wrong. ${FIX} the proxy’s URL without /qa, and the option environment to qa.`,
  environment: `The option environment is wrong. ${FIX} production or qa.`,
  show: `The option show is wrong. ${FIX} brand, collection, category or up to ${MOST_ATTRIBUTES} names of custom attributes, separated by commas.`,
  priceList: `The option pricelist is wrong. ${FIX} the ID of a price list, which is a number.`,
  updates: `The option updates is wrong. ${FIX} off, or leave it empty.`,
}

/**
 * The editor's token goes to this address, so it has to be encrypted, except
 * for a proxy on this computer.
 */
const readProxyUrl = (text: string) => {
  if (text.toLowerCase() === DEMO) return DEMO
  if (!URL.canParse(text)) return undefined
  const url = new URL(text)
  const isSafe =
    url.protocol === 'https:' ||
    (url.protocol === 'http:' && LOCAL.includes(url.hostname))
  // A "?" or "#" with nothing after it is in the text, but not in the URL.
  const isPlain = !url.username && !url.password && !/[?#]/.test(text)
  return isSafe && isPlain
    ? `${url.origin}${url.pathname}`.replace(/\/+$/, '')
    : undefined
}

/** The proxy's address of QA. Its products would be shown without the QA mark. */
const isOfQa = (proxyUrl: string) =>
  proxyUrl !== DEMO && new URL(proxyUrl).pathname.endsWith('/qa')

const readShow = (text: string) => {
  const names = text
    .split(',')
    .map((name) => name.trim())
    .map((name) => DETAILS.find((one) => one === name.toLowerCase()) ?? name)
  const attributes = names.filter((name) => !DETAILS.includes(name))
  return names.every((name) => ATTRIBUTE.test(name)) &&
    attributes.length <= MOST_ATTRIBUTES
    ? [...new Set(names)]
    : undefined
}

const readId = (text: string) =>
  /^[1-9]\d{0,9}$/.test(text) && Number(text) <= MOST_ID
    ? Number(text)
    : undefined

/** The option that is wrong, and what an editor is told. */
export type OptionProblem = { name: string; text: string }

/**
 * Storyblok checks nothing of what an installer writes. An option without text
 * is one that nobody filled in, because Storyblok adds the names by itself.
 */
export const createReader = (written: Record<string, string>) => {
  const problems: OptionProblem[] = []
  return {
    /** Each wrong option, in the order in which they were read. */
    problems,
    /** The value of an option, or `undefined` when it is missing or wrong. */
    read: <Value>(
      name: string,
      wrong: string,
      toValue: (text: string) => Value | undefined,
    ) => {
      const text = written[name]?.trim()
      if (!text) return undefined
      const value = toValue(text)
      if (value === undefined) problems.push({ name, text: wrong })
      return value
    },
  }
}

const oneOf =
  <Value extends string>(...values: Value[]) =>
  (text: string) =>
    values.find((value) => value === text.toLowerCase())

export const readCentraOptions = (
  written: Record<string, string>,
): { options: CentraOptions; problems: OptionProblem[] } => {
  const { read, problems } = createReader(written)

  const address = read('proxyUrl', WRONG.proxyUrl, readProxyUrl)
  const proxyUrl = address && isOfQa(address) ? undefined : address
  const proxyProblem =
    (proxyUrl !== address && WRONG.proxyUrlOfQa) ||
    (!written.proxyUrl?.trim() && WRONG.noProxyUrl)
  if (proxyProblem) problems.push({ name: 'proxyUrl', text: proxyProblem })
  const environment = read(
    'environment',
    WRONG.environment,
    oneOf('production', 'qa'),
  )
  const show = read('show', WRONG.show, readShow)
  const priceList = read('pricelist', WRONG.priceList, readId)
  read('updates', WRONG.updates, oneOf('off'))

  return {
    options: {
      proxyUrl,
      environment: environment ?? 'production',
      show: show ?? [],
      priceList,
      // Someone who wrote anything there didn't want GitHub to be asked.
      updates: !written.updates?.trim(),
    },
    problems,
  }
}
