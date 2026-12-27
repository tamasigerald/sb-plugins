export type Product = { id: number | string; name: string; uri: string }

type Props = { id: string; label: string; products: Product[] }

const TOUCH = {
  display: 'inline-flex',
  alignItems: 'center',
  minWidth: 44,
  minHeight: 44,
}

/** What a button with this ID as its `popoverTarget` opens. Put it right after the button. */
export function LookProducts({ id, label, products }: Props) {
  return (
    <div
      id={id}
      popover="auto"
      style={{ boxSizing: 'border-box', maxHeight: '100%' }}
    >
      <ul aria-label={label}>
        {products.map(({ id, name, uri }) => (
          <li key={id}>
            <a
              href={`/${uri}`}
              style={TOUCH}
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
      <button
        type="button"
        popoverTarget={id}
        popoverTargetAction="hide"
        style={{ ...TOUCH, cursor: 'pointer' }}
      >
        Close
      </button>
    </div>
  )
}
