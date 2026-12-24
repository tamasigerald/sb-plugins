import type {
  FieldPluginActions,
  FieldPluginData,
} from '@storyblok/field-plugin'
import { useEffect } from 'react'
import { Toaster } from 'ui/components/sonner'
import { useModal } from 'ui/hooks/use-modal'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { announce } from 'ui/lib/announce'
import { version } from '../package.json'
import { Field } from './field'
import { Modal } from './modal'
import { readOptions } from './options'
import type { SavedProblem } from './saved-orders'
import { useOrders } from './use-orders'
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
  const { options, problem } = readOptions(data.options)
  const { saved, changes } = useOrders(data.content, actions.setContent)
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

  const isQa = options.environment === 'qa'
  return (
    <>
      {isModalOpen ? (
        <Modal
          // Another proxy or environment has other bundles.
          key={`${options.environment} ${options.proxyUrl}`}
          isQa={isQa}
          version={version}
          newVersion={newVersion}
          ask={proxy.ask}
          problem={fieldProblem}
          orders={isReadable ? saved.bundles : []}
          changes={changes}
          show={options.show}
          priceList={options.priceList}
          onClose={closeModal}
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
          onOpen={openModal}
        />
      )}
      <Toaster position="bottom-right" />
    </>
  )
}
