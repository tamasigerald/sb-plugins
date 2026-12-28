import type {
  FieldPluginActions,
  FieldPluginData,
} from '@storyblok/field-plugin'
import { useEffect, useRef } from 'react'
import { Toaster } from 'ui/components/sonner'
import { demoProxy } from 'ui/demo/proxy'
import { useCatalogue } from 'ui/hooks/use-catalogue'
import { useModal } from 'ui/hooks/use-modal'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { useSavedCopies } from 'ui/hooks/use-saved-copies'
import { announce } from 'ui/lib/announce'
import { withCopies } from 'ui/lib/catalogue'
import { DEMO } from 'ui/lib/centra-options'
import { labelOf } from 'ui/lib/item-rows'
import type { ItemType } from 'ui/lib/item-types'
import { SAVED_PROBLEMS } from 'ui/lib/saved-items'
import { version } from '../package.json'
import { EmptyField, LookField } from './field'
import { Modal } from './modal'
import { readOptions } from './options'
import { BROKEN_IMAGE, NOT_AN_IMAGE } from './summary'
import { useImageChoice } from './use-image-choice'
import { useLook } from './use-look'
import { useOpenedAt } from './use-opened-at'

const PRODUCT: ItemType[] = ['product']

type Props = {
  data: Pick<
    FieldPluginData<unknown>,
    'content' | 'isModalOpen' | 'options' | 'storyId' | 'storyLang' | 'token'
  >
  actions: Pick<
    FieldPluginActions<unknown>,
    'requestUserContext' | 'selectAsset' | 'setContent' | 'setModalOpen'
  >
}

/**
 * The field, or the modal: each one is a page of its own. ADR 8 says how to keep
 * something, such as an undo, when one takes the place of the other.
 */
export function Plugin({ data, actions }: Props) {
  const { isModalOpen, storyLang: language } = data
  const openedAt = useOpenedAt()
  const { field, openModal, closeModal } = useModal({
    isModalOpen,
    setModalOpen: actions.setModalOpen,
  })
  const { options, problem: wrongOption } = readOptions(data.options)
  const {
    saved,
    copies: savedCopies,
    hasNotices,
    setImage,
    ...changes
  } = useLook({
    content: data.content,
    language,
    view: options.view,
    isDemo: options.proxyUrl === DEMO,
    isInModal: isModalOpen,
    setContent: actions.setContent,
    // Only called when something changes, with what is known by then.
    withCopies: (items) =>
      withCopies({ type: 'product', items }, options.save, (id) =>
        catalogue.findNow('product', id),
      ),
  })
  const isReadable = typeof saved === 'object'
  const look = isReadable ? saved : null
  const products = look?.products ?? []
  const problem = isReadable ? wrongOption : SAVED_PROBLEMS[saved]
  // Nothing there takes the focus because of it, so it could go unnoticed.
  useEffect(() => {
    if (problem) announce(problem)
  }, [problem])
  const catalogue = useCatalogue(
    {
      ...options,
      proxyUrl: isReadable ? options.proxyUrl : undefined,
      types: PRODUCT,
    },
    { type: 'product', items: products },
    data.token,
    demoProxy,
  )
  const copies = useSavedCopies({
    story: savedCopies,
    language,
    save: options.save,
    catalogue,
  })
  const { asked, isRefused, choose, answer } = useImageChoice({
    selectAsset: actions.selectAsset,
    look: saved,
    language,
    setImage,
  })
  const newVersion = useNewVersion({
    plugin: 'centra-hotspots',
    version,
    updates: options.updates ? undefined : 'off',
    storyId: data.storyId,
    requestUserContext: actions.requestUserContext,
  })
  const change = useRef<HTMLButtonElement>(null)
  const question = useRef<HTMLFieldSetElement>(null)

  const isQa = options.environment === 'qa'
  if (isModalOpen) {
    return (
      <>
        <Modal
          ask={catalogue.ask}
          catalogue={catalogue}
          options={options}
          look={look && { ...look, view: options.view ?? look.view }}
          changes={changes}
          openedAt={openedAt}
          problem={problem}
          isQa={isQa}
          version={version}
          newVersion={newVersion}
          onClose={closeModal}
        />
        <Toaster position="bottom-right" />
      </>
    )
  }

  const chooseImage = async () => {
    const outcome = await choose()
    if (outcome === 'refused') announce(NOT_AN_IMAGE)
    if (outcome === 'changed') announce('Image changed')
    // The button that was pressed is gone, so what took its place has the focus.
    if (outcome === 'asked') question.current?.focus()
    if (outcome === 'added') {
      field.current?.focus()
      announce('Image added')
    }
  }
  const status = {
    isQa,
    problem,
    proxyProblem: catalogue.problem,
    // After an error, the update has no other button.
    isTrying: catalogue.isTrying || copies.isUpdating,
    onRetry:
      copies.isUpdating || (copies.hasFailed && copies.areAnswered)
        ? copies.update
        : catalogue.retry,
    isRefused,
    onChoose: chooseImage,
  }
  return (
    <>
      {look ? (
        <LookField
          look={{ ...look, view: options.view ?? look.view }}
          asked={asked}
          missing={
            products.filter(({ id }) => catalogue.find(id) === null).length
          }
          copies={copies}
          onUpdateGone={() => field.current?.focus()}
          max={options.max}
          labelOf={(id) =>
            labelOf('product', {
              id,
              saved: products.find((one) => one.id === id) ?? { id },
              item: catalogue.find(id),
            })
          }
          editRef={field}
          changeRef={change}
          questionRef={question}
          onEdit={openModal}
          onAnswer={(points) => {
            answer(points)
            change.current?.focus()
            // The notice says that they are removed.
            if (points === 'keep') announce('Image changed, with its points')
          }}
          onBrokenImage={() => announce(BROKEN_IMAGE)}
          openedAt={openedAt}
          {...status}
        />
      ) : (
        <EmptyField
          ref={field}
          isUnreadable={!isReadable}
          {...status}
        />
      )}
      {hasNotices && <div className="h-14 pointer-coarse:h-18" />}
      {/* In the place under the box, which has room for one. */}
      <Toaster
        visibleToasts={1}
        position="bottom-right"
        offset={{ bottom: 4, right: 0 }}
        mobileOffset={{ bottom: 4, left: 0, right: 0 }}
      />
    </>
  )
}
