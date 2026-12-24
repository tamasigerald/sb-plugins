import type {
  FieldPluginActions,
  FieldPluginData,
} from '@storyblok/field-plugin'
import { useEffect, useMemo } from 'react'
import { Alert, AlertDescription } from 'ui/components/alert'
import { Toaster } from 'ui/components/sonner'
import { VersionLine } from 'ui/components/version-line'
import { useNewVersion } from 'ui/hooks/use-new-version'
import { announce } from 'ui/lib/announce'
import { TriangleAlertIcon } from 'ui/lib/icons'
import { version } from '../package.json'
import { Field, FieldFrame } from './field'
import { readOptions } from './options'
import { readSavedTexts, type SavedProblem, toSave } from './saved-texts'

const SAVED_PROBLEMS: Record<SavedProblem, string> = {
  unreadable:
    'What is saved here can’t be read, and stays as it is. Ask your developer to check it.',
  newer:
    'A newer version of this plugin saved these texts. Ask your developer to update it.',
}

/** Under the field. A notice is higher on a touch screen, because of its button. */
const VERSION_LINE = 'mt-1.5 pointer-coarse:mt-6.5'

type Props = {
  data: Pick<
    FieldPluginData<unknown>,
    'content' | 'options' | 'storyId' | 'storyLang'
  >
  actions: Pick<
    FieldPluginActions<unknown>,
    'requestUserContext' | 'setContent'
  >
}

export function Plugin({ data, actions }: Props) {
  const { options, problem: wrongOption } = readOptions(data.options)
  const saved = useMemo(() => readSavedTexts(data.content), [data.content])
  const isReadable = typeof saved === 'object'
  const savedProblem = isReadable ? undefined : SAVED_PROBLEMS[saved]
  const problem = savedProblem ?? wrongOption
  // The field says a wrong option itself, with what isn't saved.
  useEffect(() => {
    if (savedProblem) announce(savedProblem)
  }, [savedProblem])
  const newVersion = useNewVersion({
    plugin: 'string-list',
    version,
    updates: options.updates ? undefined : 'off',
    storyId: data.storyId,
    requestUserContext: actions.requestUserContext,
  })

  return (
    <>
      <div className="grid gap-2">
        {problem && (
          <Alert variant="error">
            <TriangleAlertIcon aria-hidden />
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        )}
        {isReadable && (
          <Field
            // Rows that aren't saved must not end up in another language.
            key={data.storyLang}
            saved={saved}
            limits={options}
            blockSaving={options.blockSaving}
            wrongOption={wrongOption}
            onSave={(list) => actions.setContent(toSave(list))}
          />
        )}
      </div>
      <VersionLine
        className={VERSION_LINE}
        version={version}
        newVersion={newVersion}
      />
      {/* Over the version line, which has room for one. */}
      <Toaster
        visibleToasts={1}
        position="bottom-right"
        offset={{ bottom: 4, right: 0 }}
        mobileOffset={{ bottom: 4, left: 0, right: 0 }}
      />
    </>
  )
}

/** The plugin before Storyblok answers, as high as an empty one. */
export function PluginFrame() {
  return (
    <>
      <FieldFrame />
      <VersionLine
        className={VERSION_LINE}
        version={version}
      />
    </>
  )
}
