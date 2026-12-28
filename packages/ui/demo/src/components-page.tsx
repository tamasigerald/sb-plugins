import { type ComponentProps, type ReactNode, useRef, useState } from 'react'
import { Button } from '#components/button'
import { FieldButton } from '#components/field-button'
import {
  MissingMark,
  MissingReason,
  NewMark,
  NotSoldIn,
  QaMark,
} from '#components/marks'
import { ModalFrame } from '#components/modal-frame'
import { Placeholder } from '#components/placeholder'
import { ProductRow } from '#components/product-row'
import { Search } from '#components/search'
import { SectionHeader } from '#components/section-header'
import {
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { EmptyState, ErrorState } from '#components/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/tabs'
import { VersionLine } from '#components/version-line'
import { LayersIcon } from '#lib/icons'
import { PROXY_PROBLEMS } from '#lib/proxy'
import { toast } from '#lib/toast'
import { cn } from '#lib/utils'
import { summaryOf } from './data'
import { useDemo } from './demo-context'
import {
  FIELD_ROWS,
  HARD_PRODUCTS,
  type HardProduct,
  HUNDREDS,
  VERSIONS,
} from './hard-cases'
import { Picking } from './picking'

type PartProps = {
  title: string
  about: string
  children: ReactNode
}

/** One component: its name and what is hard about it, next to the real thing. */
function Part({ title, about, children }: PartProps) {
  return (
    <section
      aria-label={title}
      className="grid gap-3 border-b px-4 py-8 last:border-b-0 @max-sm:has-data-[slot=box]:border-b-0 @max-sm:has-data-[slot=box]:pb-0 @4xl:grid-cols-[13rem_minmax(0,1fr)] @4xl:gap-8"
    >
      <div>
        <h2 className="font-medium text-base">{title}</h2>
        <p className="max-w-[60ch] text-pretty text-muted-foreground">
          {about}
        </p>
      </div>
      <div className="grid min-w-0 grid-cols-1 content-start gap-3">
        {children}
      </div>
    </section>
  )
}

function Box({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      data-slot="box"
      className={cn(
        // On a phone, as wide as the list of a plugin is there.
        '@container overflow-hidden rounded-lg border @max-sm:-mx-4 @max-sm:rounded-none @max-sm:border-x-0',
        className,
      )}
    >
      {children}
    </div>
  )
}

const labelOf = ({ name, detail }: HardProduct) =>
  detail ? `${name}, ${detail}` : name

function Sorting() {
  const [products, setProducts] = useState(HUNDREDS)

  const reorder = (ids: number[]) => {
    const byId = new Map(products.map((product) => [product.id, product]))
    setProducts(ids.flatMap((id) => byId.get(id) ?? []))
  }
  const remove = (id: number) => {
    toast(`Product ${id} removed`, {
      action: { label: 'Undo', onClick: () => setProducts(products) },
    })
    setProducts(products.filter((product) => product.id !== id))
  }

  return (
    <Box className="flex h-[32rem] flex-col">
      <SectionHeader
        title="Products"
        summary={summaryOf(products.map(({ mark }) => mark))}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SortableList
          items={products}
          labelOf={labelOf}
          onReorder={reorder}
          aria-label="Products"
        >
          {({ id, ...product }) => (
            <>
              <SortableHandle />
              <SortablePosition />
              <ProductRow {...product}>
                {product.mark === 'missing' && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Remove ${product.name}`}
                    onClick={() => remove(id)}
                  >
                    Remove
                  </Button>
                )}
              </ProductRow>
            </>
          )}
        </SortableList>
      </div>
    </Box>
  )
}

function Searching() {
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const words = query.trim().toLowerCase()
  const found = HARD_PRODUCTS.filter((product) =>
    labelOf(product).toLowerCase().includes(words),
  )
  return (
    <>
      <Search
        ref={field}
        label="Search products"
        value={query}
        onValueChange={setQuery}
      />
      <Box>
        {found.length > 0 ? (
          <ul>
            {found.map(({ id, ...product }) => (
              <li
                key={id}
                className="flex min-h-14 items-center border-b px-4 py-1.5 last:border-b-0 @3xl:px-6"
              >
                <ProductRow {...product} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No product matches"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQuery('')
                  // This button goes away, and the focus would go with it.
                  field.current?.focus()
                }}
              >
                Clear search
              </Button>
            }
          >
            Try another word, or a product number.
          </EmptyState>
        )}
      </Box>
    </>
  )
}

/** A column of the editor, as narrow as it can be. */
function InField({
  isDark,
  children,
}: {
  isDark?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        '@container in-field w-[300px] max-w-full rounded-lg border bg-page px-3 text-foreground',
        isDark && 'dark',
      )}
    >
      {children}
    </div>
  )
}

/** One with orders, and what is different in this case. */
function FieldButtonCase(
  props: Partial<ComponentProps<typeof FieldButton>> & { isDark?: boolean },
) {
  const { isDark, ...button } = props
  return (
    <InField isDark={isDark}>
      <div className="py-3">
        <FieldButton
          icon={<LayersIcon />}
          title="12 custom orders"
          description="Open to change them or add more"
          isQa={false}
          isTrying={false}
          onRetry={() => toast('This page has no server to ask')}
          onOpen={() => toast('This page has no modal to open')}
          {...button}
        />
      </div>
    </InField>
  )
}

/** Every component that the plugins share, with what is hard for each. */
export function ComponentsPage() {
  const { closeModal } = useDemo()
  const noServer = () => toast('This page has no server to ask')
  return (
    <ModalFrame
      title="Shared components"
      mark={<QaMark />}
      onClose={closeModal}
      footer={
        <VersionLine
          version="0.1.0"
          newVersion={VERSIONS.breaking}
        />
      }
    >
      <div className="min-w-0 flex-1 overflow-y-auto">
        <Part
          title="Sortable list"
          about="Hundreds of products. The first ones have long names, no picture, or are missing."
        >
          <Sorting />
        </Part>
        <Part
          title="Search and product row"
          about="The same products without an order, as a picker shows them."
        >
          <Searching />
        </Part>
        <Part
          title="Picker"
          about="Only of products, so without a choice of type, and of 5 at most. Where both sides don’t fit, a button opens the selection."
        >
          <Box className="flex h-[36rem] flex-col">
            <div className="flex min-h-0 flex-1">
              <Picking />
            </div>
          </Box>
        </Part>
        <Part
          title="Field button"
          about="In a field of 300 px. It is as high with an error as without it, and higher in QA. A wrong option leaves nothing to press."
        >
          <div className="flex flex-wrap items-start gap-3">
            <FieldButtonCase />
            <FieldButtonCase contentProblem="Pick 2 more. 1 missing, maybe inactive or not sold here." />
            <FieldButtonCase
              description="1 missing. 2 have new data in Centra."
              onUpdate={noServer}
            />
            <FieldButtonCase
              isQa
              description="12 categories have new data in Centra."
              onUpdate={noServer}
              isUpdating
            />
            <FieldButtonCase
              isDark
              proxyProblem={PROXY_PROBLEMS.down}
            />
            <FieldButtonCase
              isQa
              proxyProblem={PROXY_PROBLEMS.token}
            />
            <FieldButtonCase problem="The option environment is wrong. Ask your developer to write production or qa." />
          </div>
        </Part>
        <Part
          title="Rows of a field"
          about="Without a picture, and without why an item is missing, which the button over the list says once."
        >
          <InField>
            <ul>
              {FIELD_ROWS.map(({ id, ...row }) => (
                <li
                  key={id}
                  className="flex min-h-14 items-center border-b py-1.5 last:border-b-0"
                >
                  <ProductRow
                    {...row}
                    hasReason={false}
                  />
                </li>
              ))}
            </ul>
          </InField>
        </Part>
        <Part
          title="Marks"
          about="What a product or a plugin can be, and why a product can be missing."
        >
          <div className="flex flex-wrap items-center gap-2">
            <NewMark />
            <MissingMark />
            <QaMark />
          </div>
          <p className="max-w-[60ch] text-muted-foreground text-xs">
            <MissingReason />
          </p>
          <NotSoldIn markets={['Norway', 'Switzerland']} />
        </Part>
        <Part
          title="Tabs"
          about="In the width of the list, where the names don’t fit. The last one can’t be opened."
        >
          <Tabs
            defaultValue="products"
            className="@sm:max-w-80"
          >
            <TabsList
              aria-label="Types"
              className="@max-sm:-mx-4 @max-sm:scroll-px-4 @max-sm:px-4"
            >
              <TabsTrigger value="products">Products</TabsTrigger>
              <TabsTrigger value="categories">
                Categories and subcategories
              </TabsTrigger>
              <TabsTrigger value="collections">
                Seasonal collections
              </TabsTrigger>
              <TabsTrigger
                value="brands"
                disabled
              >
                Brands
              </TabsTrigger>
            </TabsList>
            <TabsContent value="products">Products are open.</TabsContent>
            <TabsContent value="categories">Categories are open.</TabsContent>
            <TabsContent value="collections">Collections are open.</TabsContent>
          </Tabs>
        </Part>
        <Part
          title="Placeholder"
          about="Products that are loading, in the place where they will be."
        >
          <Box>
            <SectionHeader />
            <Placeholder
              label="Getting the products…"
              count={4}
              className="-mb-px"
            />
          </Box>
        </Part>
        <Part
          title="Empty state"
          about="What belongs here, and the next step."
        >
          <Box>
            <EmptyState
              title="This bundle has no products yet"
              action={
                <Button
                  variant="outline"
                  onClick={noServer}
                >
                  Get fresh data
                </Button>
              }
            >
              Add products to its sections in Centra. They appear here, ready to
              order.
            </EmptyState>
          </Box>
        </Part>
        <Part
          title="Error state"
          about="What happened, who can fix it, and what is safe."
        >
          <Box>
            <ErrorState
              title="The products can’t be loaded"
              onRetry={noServer}
            >
              The proxy doesn’t answer. Try again in a minute, or tell your
              developer. The order you saved is safe.
            </ErrorState>
          </Box>
        </Part>
        <Part
          title="Version line"
          about="In a field of 300 px, in both themes. The last line of this modal has one too."
        >
          <div className="flex flex-wrap gap-3">
            <InField>
              <VersionLine version="0.1.0" />
            </InField>
            {[VERSIONS.patch, VERSIONS.long, VERSIONS.breaking].map(
              (newVersion) => (
                <InField
                  key={newVersion?.version}
                  isDark={newVersion === VERSIONS.breaking}
                >
                  <VersionLine
                    version="0.1.0"
                    newVersion={newVersion}
                  />
                </InField>
              ),
            )}
          </div>
        </Part>
      </div>
    </ModalFrame>
  )
}
