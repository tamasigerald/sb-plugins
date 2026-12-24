/** A notice, such as one with "Undo". It needs a `Toaster` in the plugin. */
export { toast } from 'sonner'

/**
 * The classes of a notice in a field, where it goes under the list. It is low,
 * and one is shown at a time, so the keyboard can't go to those behind it.
 */
export const FIELD_NOTICE = {
  toast: 'px-3! py-1.5! shadow-raised! data-[visible=false]:invisible',
  content: 'min-w-0',
  title: 'truncate',
}
