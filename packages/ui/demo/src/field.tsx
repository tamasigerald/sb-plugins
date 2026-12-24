import type { Ref } from 'react'
import { FieldButton } from '#components/field-button'
import { LayersIcon } from '#lib/icons'
import { plural } from './data'
import { useDemo } from './demo-context'
import { FIELD_ERRORS } from './states'

/** The whole field is one button. Its height is the same with an error. */
export function Field({ ref }: { ref?: Ref<HTMLButtonElement> }) {
  const { orders, states, openModal, retry } = useDemo()
  const count = Object.keys(orders).length
  const error =
    states.field === 'ready' || states.field === 'empty'
      ? undefined
      : FIELD_ERRORS[states.field]

  return (
    <>
      <FieldButton
        ref={ref}
        icon={<LayersIcon />}
        title={count ? plural(count, 'custom order') : 'Order the first bundle'}
        description={
          count
            ? 'Open to change them or add more'
            : 'Choose which products shoppers see first'
        }
        isQa={states.qa}
        proxyProblem={error}
        isTrying={false}
        onRetry={retry}
        onOpen={() => openModal()}
      />
      {/* A screen reader doesn't follow what changes inside a button. */}
      <p
        aria-live="polite"
        className="sr-only"
      >
        {error}
      </p>
    </>
  )
}
