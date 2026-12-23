import { Button } from '#components/button'

type Props = {
  title: string
  text: string
  action: string
  onAction: () => void
}

/** An empty or an error state: what happened, and the button that helps. */
export function Message({ title, text, action, onAction }: Props) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
      <h3 className="font-medium text-base">{title}</h3>
      <p className="max-w-[44ch] text-pretty text-muted-foreground">{text}</p>
      <Button
        variant="outline"
        className="mt-3"
        onClick={onAction}
      >
        {action}
      </Button>
    </div>
  )
}
