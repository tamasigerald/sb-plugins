import { useId } from 'react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '#components/alert'
import { Button } from '#components/button'
import { Input } from '#components/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/tabs'
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon } from '#lib/icons'
import { useDemo } from './demo-context'
import { DATA_STATES, FIELD_STATES } from './states'

type ChoiceProps<Value extends string> = {
  label: string
  options: Record<Value, string>
  value: Value
  onChange: (value: Value) => void
}

function Choice<Value extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<Value>) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <label
        htmlFor={id}
        className="font-medium"
      >
        {label}
      </label>
      <Select
        items={options}
        value={value}
        onValueChange={(next: Value | null) => next && onChange(next)}
      >
        <SelectTrigger
          id={id}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries<string>(options).map(([option, text]) => (
            <SelectItem
              key={option}
              value={option}
            >
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function States() {
  const { states, changeStates } = useDemo()
  return (
    <>
      <Choice
        label="Field"
        options={FIELD_STATES}
        value={states.field}
        onChange={(field) => changeStates({ field })}
      />
      <Choice
        label="List of bundles"
        options={DATA_STATES}
        value={states.list}
        onChange={(list) => changeStates({ list })}
      />
      <Choice
        label="Open bundle"
        options={DATA_STATES}
        value={states.bundle}
        onChange={(bundle) => changeStates({ bundle })}
      />
      <Choice
        label="Environment"
        options={{ production: 'Production', qa: 'QA' }}
        value={states.qa ? 'qa' : 'production'}
        onChange={(environment) => changeStates({ qa: environment === 'qa' })}
      />
    </>
  )
}

function Controls() {
  const { openModal } = useDemo()
  const id = useId()
  return (
    <>
      <div className="grid gap-2">
        <label
          htmlFor={`${id}-text`}
          className="font-medium"
        >
          Text
        </label>
        <Input
          id={`${id}-text`}
          placeholder="Compare it with a native text field"
        />
      </div>
      <div className="grid gap-2">
        <label
          htmlFor={`${id}-wrong`}
          className="font-medium"
        >
          Text with an error
        </label>
        <Input
          id={`${id}-wrong`}
          defaultValue="Too long"
          aria-invalid
          aria-describedby={`${id}-error`}
        />
        <p
          id={`${id}-error`}
          className="text-destructive text-xs"
        >
          Use 5 characters or fewer.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button>Save</Button>
        <Button variant="outline">Cancel</Button>
        <Button variant="ghost">Skip</Button>
        <Button variant="destructive">Delete</Button>
        <Button disabled>Disabled</Button>
      </div>
      <Button
        variant="link"
        className="justify-self-start px-0"
        onClick={() => openModal('components')}
      >
        Open every shared component
      </Button>
    </>
  )
}

function Alerts() {
  return (
    <>
      <Alert variant="info">
        <InfoIcon aria-hidden />
        <AlertTitle>Prices are hidden</AlertTitle>
        <AlertDescription>
          Your developer can choose a price list.
        </AlertDescription>
      </Alert>
      <Alert variant="success">
        <CircleCheckIcon aria-hidden />
        <AlertTitle>Everything is up to date</AlertTitle>
        <AlertDescription>The list was read a minute ago.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden />
        <AlertTitle>One product is missing</AlertTitle>
        <AlertDescription>The store skips it.</AlertDescription>
      </Alert>
      <Alert variant="error">
        <TriangleAlertIcon aria-hidden />
        <AlertTitle>Centra doesn’t answer</AlertTitle>
        <AlertDescription>Your order is safe.</AlertDescription>
        <AlertAction>
          <Button
            size="sm"
            variant="outline"
          >
            Try again
          </Button>
        </AlertAction>
      </Alert>
    </>
  )
}

/** Below the field: its states, and the controls to compare with native ones. */
export function DemoTools() {
  return (
    <Tabs defaultValue="states">
      <TabsList aria-label="Demo">
        <TabsTrigger value="states">States</TabsTrigger>
        <TabsTrigger value="controls">Controls</TabsTrigger>
        <TabsTrigger value="alerts">Alerts</TabsTrigger>
      </TabsList>
      <TabsContent
        value="states"
        className="grid gap-4"
      >
        <States />
      </TabsContent>
      <TabsContent
        value="controls"
        className="grid gap-4"
      >
        <Controls />
      </TabsContent>
      <TabsContent
        value="alerts"
        className="grid gap-3"
      >
        <Alerts />
      </TabsContent>
    </Tabs>
  )
}
