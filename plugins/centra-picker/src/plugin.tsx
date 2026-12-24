import type {
  FieldPluginActions,
  FieldPluginData,
} from '@storyblok/field-plugin'
import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Toaster } from 'ui/components/sonner'
import { useModal } from 'ui/hooks/use-modal'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { announce } from 'ui/lib/announce'
import { version } from '../package.json'
import { withCopies } from './catalogue'
import { Field } from './field'
import { limitOf } from './limits'
import { Modal } from './modal'
import { readOptions } from './options'
import type { SavedProblem, Selection } from './saved-selection'
import { useCatalogue } from './use-catalogue'
import { useSelection } from './use-selection'

const NOTHING: Selection = { items: [] }

const SAVED_PROBLEMS: Record<SavedProblem, string> = {
  unreadable:
    'What is saved here can’t be read, and stays as it is. Ask your developer to check it.',
  newer:
    'A newer version of this plugin saved it. Ask your developer to update it.',
}

type Props = {
  data: Pick<
    FieldPluginData<unknown>,
    'content' | 'isModalOpen' | 'options' | 'storyId' | 'storyLang' | 'token'
  >
  actions: Pick<
    FieldPluginActions<unknown>,
    'requestUserContext' | 'setContent' | 'setModalOpen'
  >
}

/**
 * The field, or the modal: each one is a page of its own. ADR 8 says how to keep
 * something, such as an undo, when one takes the place of the other.
 */
export function Plugin({ data, actions }: Props) {
  const { isModalOpen } = data
  const { field, openModal, closeModal } = useModal({
    isModalOpen,
    setModalOpen: actions.setModalOpen,
  })
  const { options, problem: wrongOption } = readOptions(data.options)
  const { saved, hasNotices, reorder, remove, add, changeType } = useSelection({
    content: data.content,
    language: data.storyLang,
    isInModal: isModalOpen,
    setContent: actions.setContent,
    // Only called when something changes, with what is known by then.
    withCopies: (selection) =>
      withCopies(selection, options.save, (id) =>
        catalogue.findNow(selection.type, id),
      ),
  })
  const isReadable = typeof saved === 'object'
  const selection = isReadable ? saved : NOTHING
  const problem = isReadable ? wrongOption : SAVED_PROBLEMS[saved]
  // The button has nothing that takes the focus then, so it could go unnoticed.
  useEffect(() => {
    if (problem) announce(problem)
  }, [problem])
  const catalogue = useCatalogue(
    isReadable ? options : { ...options, proxyUrl: undefined },
    selection,
    data.token,
  )
  const count = selection.items.length
  const [onlyType, ...otherTypes] = catalogue.offered
  const limit = limitOf(
    count,
    count > 0 ? selection.type : otherTypes.length > 0 ? undefined : onlyType,
    options,
  )
  // What the field had when it opened is read with it. This is for a change.
  const limitText = limit?.text
  // Of a type that isn't supported, nothing more can be picked.
  const { canBeRead } = catalogue
  const saidLimit = useRef(limitText)
  useEffect(() => {
    const isNew = limitText !== saidLimit.current
    if (limitText && isNew && canBeRead) announce(limitText)
    saidLimit.current = limitText
  }, [limitText, canBeRead])
  const newVersion = useNewVersion({
    plugin: 'centra-picker',
    version,
    updates: options.updates ? undefined : 'off',
    storyId: data.storyId,
    requestUserContext: actions.requestUserContext,
  })

  const rows = selection.items.map((item) => ({
    id: item.id,
    saved: item,
    item: catalogue.find(item.id),
  }))

  const isQa = options.environment === 'qa'
  if (isModalOpen) {
    return (
      <>
        <Modal
          // Another proxy or environment has other items, and other data of them.
          key={catalogue.source}
          ask={catalogue.ask}
          catalogue={catalogue}
          options={options}
          problem={problem}
          type={selection.type}
          rows={rows}
          limit={limit}
          onAdd={add}
          onRemove={remove}
          onReorder={reorder}
          onChangeType={changeType}
          isQa={isQa}
          version={version}
          newVersion={newVersion}
          onClose={closeModal}
        />
        <Toaster position="bottom-right" />
      </>
    )
  }

  const removeRow = (id: number, name: string) => {
    const hadFocus = document.activeElement !== document.body
    flushSync(() => remove(id, name))
    // The list gives it to the next item, unless none can take it.
    if (hadFocus && document.activeElement === document.body) {
      field.current?.focus()
    }
  }
  return (
    <>
      <Field
        ref={field}
        rows={isReadable ? rows : undefined}
        type={selection.type}
        offered={catalogue.offered}
        typeProblem={catalogue.typeProblem}
        limit={limit}
        hasPrice={options.priceList !== undefined}
        isLoading={catalogue.isLoading}
        hasNotices={hasNotices}
        isQa={isQa}
        problem={problem}
        proxyProblem={catalogue.problem}
        isTrying={catalogue.isTrying}
        onRetry={catalogue.retry}
        onOpen={openModal}
        onReorder={reorder}
        onRemove={removeRow}
      />
      {/* In the place under the list, which has room for one. */}
      <Toaster
        visibleToasts={1}
        position="bottom-right"
        offset={{ bottom: 4, right: 0 }}
        mobileOffset={{ bottom: 4, left: 0, right: 0 }}
      />
    </>
  )
}
