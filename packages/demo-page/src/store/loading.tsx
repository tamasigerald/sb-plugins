/** Each one is as wide as its text, which nobody reads. */
const PRODUCTS = [
  'Tove stoneware mug',
  'Lyra reading lamp',
  'Linn cushion cover',
  'Alder dining chair',
]
const SECTIONS = [
  { name: 'Alder extendable table Ink', products: 5 },
  { name: 'Alder dining chair Oat', products: 9 },
  { name: 'Kupol table lamp Oat', products: 4 },
]

function Bone({ children }: { children: string }) {
  return (
    <span>
      <span className="bone">{children}</span>
    </span>
  )
}

function Pictures({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: they never change
      key={index}
      className="picture bone"
    />
  ))
}

function Over({ children }: { children: string }) {
  return (
    <div className="over">
      <Bone>{children}</Bone>
    </div>
  )
}

/** The shape of the store. The build writes it, so it has no script. */
export function Loading() {
  return (
    <>
      <p className="unseen">The store is loading.</p>
      <div aria-hidden="true">
        <div
          className="part"
          id="part-centra-bundles"
        >
          <Over>centra-bundles</Over>
          <div className="bundle">
            <div
              className="set"
              data-count="3"
            >
              <Pictures count={3} />
            </div>
            <div className="title">
              <Bone>Dining room for six</Bone>
            </div>
            <p>
              <Bone>€1,207.00</Bone>
            </p>
            {SECTIONS.map(({ name, products }) => (
              <div
                key={name}
                className="choice"
              >
                <Bone>{name}</Bone>
                <div className="products">
                  <Pictures count={products} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div
          className="part"
          id="part-centra-picker"
        >
          <Over>centra-picker</Over>
          <div className="picked">
            <div className="title">
              <Bone>Our favourites</Bone>
            </div>
            <ul>
              {PRODUCTS.map((name) => (
                <li key={name}>
                  <Pictures count={1} />
                  <Bone>{name}</Bone>
                  <Bone>Charcoal</Bone>
                  <Bone>€18.00</Bone>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div
          className="part"
          id="part-centra-hotspots"
        >
          <Over>centra-hotspots</Over>
          <div className="look">
            <span className="bone look-image" />
          </div>
        </div>
      </div>
    </>
  )
}
