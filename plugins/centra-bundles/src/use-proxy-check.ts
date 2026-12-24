import { useEffect, useMemo, useRef, useState } from 'react'
import { announce } from 'ui/lib/announce'
import { leave, leftByPrevious } from 'ui/lib/previous-page'
import { type AskProxy, connect, type ProxyProblem } from 'ui/lib/proxy'
import { demoProxy } from './demo/proxy'
import type { Options } from './options'
import { checkProxy, PROXY_PROBLEMS } from './proxy'

/** Long enough to see that something was tried when the answer is immediate. */
const SHORTEST_TRY = 400

const PREVIOUS = 'proxy'

type Address = Pick<Options, 'proxyUrl' | 'environment'>

/** What the page before was told by the same proxy, so that it isn't asked again. */
const previousAnswer = (address: Address) => {
  const left = Object(leftByPrevious(PREVIOUS))
  const isSame =
    left.proxyUrl === address.proxyUrl &&
    left.environment === address.environment
  if (!isSame) return undefined
  const { problem } = left
  if (problem === null) return { problem: undefined }
  return typeof problem === 'string' && Object.hasOwn(PROXY_PROBLEMS, problem)
    ? { problem: problem as ProxyProblem }
    : undefined
}

/**
 * Asks the proxy when the field opens, and when its address changes. Without one
 * nothing is asked: the options say why. The modal takes the answer of the field,
 * and the field takes it back.
 */
export const useProxyCheck = (
  { proxyUrl, environment }: Address,
  token: string | undefined,
) => {
  const latestToken = useRef(token)
  useEffect(() => {
    latestToken.current = token
  }, [token])

  const proxy = useMemo(
    () =>
      proxyUrl === undefined
        ? undefined
        : connect(
            { proxyUrl, environment },
            () => latestToken.current,
            demoProxy,
          ),
    [proxyUrl, environment],
  )

  // With the proxy that it is of, because an answer of an old address can come
  // after the new one is there.
  const [checked, setChecked] = useState<
    | {
        proxy: AskProxy
        problem?: ProxyProblem
      }
    | undefined
  >(() => {
    const answer = previousAnswer({ proxyUrl, environment })
    return proxy && answer && { proxy, ...answer }
  })
  const [tried, setTried] = useState<AskProxy>()
  const problem = checked?.proxy === proxy ? checked?.problem : undefined
  const isTrying = proxy !== undefined && tried === proxy
  const latestProxy = useRef(proxy)
  const known = useRef(checked?.proxy)

  useEffect(() => {
    const isAnswered = proxy !== undefined && checked?.proxy === proxy
    leave(
      PREVIOUS,
      isAnswered
        ? { proxyUrl, environment, problem: checked.problem ?? null }
        : undefined,
    )
  }, [proxy, proxyUrl, environment, checked])

  useEffect(() => {
    latestProxy.current = proxy
    if (!proxy || known.current === proxy) return
    let isCurrent = true
    const check = async () => {
      const problem = await checkProxy(proxy)
      if (!isCurrent) return
      setChecked({ proxy, problem })
      if (problem) announce(PROXY_PROBLEMS[problem])
    }
    check()
    return () => {
      isCurrent = false
    }
  }, [proxy])

  const retry = async () => {
    if (!proxy || isTrying) return
    setTried(() => proxy)
    announce('Trying…')
    const [problem] = await Promise.all([
      checkProxy(proxy),
      new Promise((resolve) => setTimeout(resolve, SHORTEST_TRY)),
    ])
    if (latestProxy.current !== proxy) return
    setTried(undefined)
    setChecked({ proxy, problem })
    announce(problem ? PROXY_PROBLEMS[problem] : 'It works again')
  }

  return {
    /** The proxy itself, for what else is asked to it. */
    ask: proxy,
    problem: problem && PROXY_PROBLEMS[problem],
    isTrying,
    retry,
  }
}
