import { savedItems } from './picked-items'

/** The links of a menu, for a field with `save` set to `uri,name`. */
export function SavedLinks({ selection }: { selection: unknown }) {
  const categories = savedItems(selection, 'category').filter(({ uri }) => uri)
  return categories.map(({ id, uri, name }) => (
    <a
      key={id}
      href={`/${uri}`}
    >
      {name}
    </a>
  ))
}
