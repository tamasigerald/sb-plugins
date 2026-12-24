import type {
  FieldPluginActions,
  FieldPluginData,
} from '@storyblok/field-plugin'
import { useEffect, useMemo, useRef } from 'react'
import { Toaster } from 'ui/components/sonner'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { announce } from 'ui/lib/announce'
import { useEditorTheme } from 'ui/lib/theme'
import { version } from '../package.json'
import { Field } from './field'
import { Modal } from './modal'
import { readOptions } from './options'
import { readSavedOrders, type SavedProblem } from './saved-orders'
import { useProxyCheck } from './use-proxy-check'

const SAVED_PROBLEMS: Record<SavedProblem, string> = {
  unreadable:
    'What is saved here can’t be read, and stays as it is. Ask your developer to check it.',
  newer:
    'A newer version of this plugin saved them. Ask your developer to update it.',
}

type Props = {
  data: Pick<
    FieldPluginData<unknown>,
    'content' | 'isModalOpen' | 'options' | 'storyId' | 'token'
  >
  actions: Pick<
    FieldPluginActions<unknown>,
    'requestUserContext' | 'setModalOpen'
  >
}

/**
 * The field, or the modal: Storyblok makes the same page bigger. What has to
 * survive opening and closing it, such as a notice with "Undo", is here.
 */
export function Plugin({ data, actions }: Props) {
  const { isModalOpen } = data
  useEditorTheme(isModalOpen)
  const { options, problem } = readOptions(data.options)
  const saved = useMemo(() => readSavedOrders(data.content), [data.content])
  const isReadable = typeof saved === 'object'
  const fieldProblem =
    problem ?? (isReadable ? undefined : SAVED_PROBLEMS[saved])
  // The field has nothing that takes the focus then, so it could go unnoticed.
  useEffect(() => {
    if (fieldProblem) announce(fieldProblem)
  }, [fieldProblem])
  const proxy = useProxyCheck(
    fieldProblem ? { ...options, proxyUrl: undefined } : options,
    data.token,
  )
  const newVersion = useNewVersion({
    plugin: 'centra-bundles',
    version,
    updates: options.updates ? undefined : 'off',
    storyId: data.storyId,
    requestUserContext: actions.requestUserContext,
  })

  const field = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(isModalOpen)
  useEffect(() => {
    if (wasOpen.current && !isModalOpen) field.current?.focus()
    wasOpen.current = isModalOpen
  }, [isModalOpen])

  const isQa = options.environment === 'qa'
  return (
    <>
      {isModalOpen ? (
        <Modal
          isQa={isQa}
          version={version}
          newVersion={newVersion}
          onClose={() => actions.setModalOpen(false)}
        />
      ) : (
        <Field
          ref={field}
          count={isReadable ? saved.bundles.length : 'unknown'}
          isQa={isQa}
          problem={fieldProblem}
          proxyProblem={proxy.problem}
          isTrying={proxy.isTrying}
          onRetry={proxy.retry}
          onOpen={() => actions.setModalOpen(true)}
        />
      )}
      <Toaster position="bottom-right" />
    </>
  )
}
