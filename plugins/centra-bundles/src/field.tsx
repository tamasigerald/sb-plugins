import type { ComponentProps } from 'react'
import { FieldButton } from 'ui/components/field-button'
import { LayersIcon } from 'ui/lib/icons'

type Props = Omit<
  ComponentProps<typeof FieldButton>,
  'icon' | 'title' | 'description' | 'contentProblem' | 'className'
> & {
  /** How many bundles have an order, or that nobody can tell. */
  count: number | 'unknown'
}

const titleOf = (count: Props['count'], hasError: boolean) => {
  if (count === 'unknown') return 'Bundle orders'
  // With an error, pressing the field doesn't open the modal.
  if (count === 0)
    return hasError ? 'No custom orders' : 'Order the first bundle'
  return `${count} custom order${count === 1 ? '' : 's'}`
}

/** The whole field is one button. */
export function Field({ count, ...props }: Props) {
  return (
    <FieldButton
      icon={<LayersIcon />}
      title={titleOf(
        count,
        (props.problem ?? props.proxyProblem) !== undefined,
      )}
      description={
        count === 0
          ? 'Choose which products shoppers see first'
          : 'Open to change them or add more'
      }
      {...props}
    />
  )
}
