import bundles from '../../../plugins/centra-bundles/field-plugin.config.json' with {
  type: 'json',
}
import hotspots from '../../../plugins/centra-hotspots/field-plugin.config.json' with {
  type: 'json',
}
import picker from '../../../plugins/centra-picker/field-plugin.config.json' with {
  type: 'json',
}
import stringList from '../../../plugins/string-list/field-plugin.config.json' with {
  type: 'json',
}

export const REPOSITORY = 'https://github.com/tamasigerald/sb-plugins'

export const readmeOf = (id: string) =>
  `${REPOSITORY}/blob/main/plugins/${id}/README.md`

/** Where the page is. A shared link needs whole addresses. */
export const SITE = 'https://sb-plugins.tamasigerald.com'

export type DemoPlugin = {
  /** Its folder in `plugins/`. */
  id: string
  /** What an editor does with it. */
  does: string
  hasModal: boolean
  /** What opens its modal, as a selector, where it isn't the field's first button. */
  opener?: string
  options: { name: string; value: string }[]
  /** What its field has when the page opens, which the page also shows as data. */
  start: unknown
  /**
   * How high its field is with that content, in CSS, so that nothing moves when
   * the plugin arrives. `--width` is how wide it is.
   */
  height: string
  /** The same where the buttons are for a finger. */
  touchHeight?: string
}

/** The ones that the plugin has where it is developed, with some changed. */
const optionsOf = (
  { options }: { options: DemoPlugin['options'] },
  changes: Record<string, string> = {},
) => {
  // The page asks nobody for a new version.
  const all: Record<string, string> = { ...changes, updates: 'off' }
  return options.map(({ name, value }) => ({ name, value: all[name] ?? value }))
}

/**
 * The plugins of the page, in its order. The first one with a modal has it open
 * from the start, where it fits next to the fields. One entry adds a plugin, which also has to be in the
 * `dependencies` of `package.json`, so that it is built before the page.
 */
export const PLUGINS: DemoPlugin[] = [
  {
    id: 'centra-bundles',
    does: 'Editors choose the order of the products inside a Centra bundle.',
    hasModal: true,
    options: optionsOf(bundles),
    height: '86px',
    start: {
      format: 1,
      bundles: [
        // The one that its modal opens first.
        {
          id: 501,
          sections: [
            { id: 5010, products: [4203, 4201, 4200, 4202, 4204] },
            {
              id: 5011,
              products: [4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108],
            },
            { id: 5012, products: [4300, 4301, 4302, 4303] },
          ],
        },
        // Changed in Centra after it was ordered: 4508 and 4409 are new, and 4599
        // is missing.
        {
          id: 502,
          sections: [
            { id: 5020, products: [4505, 4503, 4599, 4504, 4506, 4507] },
            { id: 5021, products: [4403, 4404, 4405, 4406, 4407, 4408] },
          ],
        },
        {
          id: 509,
          sections: [
            { id: 5090, products: [5006, 5004, 5005, 5007, 5008, 5009] },
            { id: 5091, products: [4308, 4309, 4310, 4311, 4312] },
          ],
        },
        {
          id: 504,
          sections: [
            {
              id: 5040,
              products: [4811, 4809, 4810, 4812, 4813, 4814, 4815, 4816],
            },
            { id: 5041, products: [4904, 4905, 4906, 4907, 4908, 4909] },
          ],
        },
      ],
    },
  },
  {
    id: 'centra-picker',
    does: 'Editors pick products, categories, brands or collections from Centra, and put them in order.',
    hasModal: true,
    options: optionsOf(picker, { types: 'product,category,brand,collection' }),
    height: '363px',
    start: {
      format: 1,
      type: 'product',
      items: [{ id: 4408 }, { id: 4318 }, { id: 4601 }, { id: 4100 }],
    },
  },
  {
    id: 'centra-hotspots',
    does: 'Editors link an image to the products that appear in it, as a list or as points on the image.',
    hasModal: true,
    // "Edit look", after "Change image". Its text follows what the look has.
    opener: 'button[aria-describedby]',
    options: optionsOf(hotspots),
    // An image of 4:3 inside a border, over what the look has.
    height: 'round((var(--width) - 2px) * 0.75 + 118px, 1px)',
    touchHeight: 'round((var(--width) - 2px) * 0.75 + 130px, 1px)',
    // The one that its demo mode shows, whose image is a whole drawing and not an
    // address. The images of "Change image" have the IDs 1 and 2.
    start: {
      format: 1,
      view: 'points',
      image: { id: 3, filename: `${SITE}/looks/day.svg` },
      products: [{ id: 4301 }, { id: 4200 }, { id: 5002 }, { id: 4107 }],
      points: [
        { x: 57, y: 43, products: [4301] },
        { x: 79, y: 62, products: [4200, 5002] },
      ],
    },
  },
  {
    id: 'string-list',
    does: 'Editors write a list of short texts, such as the selling points of a product, and put it in order.',
    hasModal: false,
    options: optionsOf(stringList),
    height: '335px',
    touchHeight: '383px',
    // Short enough for one line each on the narrowest phone.
    start: {
      format: 1,
      texts: [
        'Free delivery',
        'Returns for 30 days',
        'Repairs for life',
        'Made in small runs',
      ],
    },
  },
]

/** The one whose modal is open when the page opens, except in one column. */
export const FIRST_OPEN = PLUGINS.find(({ hasModal }) => hasModal)?.id

/** The ones that the page also shows as a shopper sees them, in `src/store/`. */
export const IN_STORE = ['centra-bundles', 'centra-picker', 'centra-hotspots']

/** Where the page has the compiled file of a plugin. */
export const fileOf = (id: string) => `/plugins/${id}.js`
