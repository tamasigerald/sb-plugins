import { useEffect, useMemo, useRef, useState } from 'react'
import { announce } from 'ui/lib/announce'
import type { Options } from './options'
import {
  type AskProxy,
  checkProxy,
  connect,
  PROXY_PROBLEMS,
  type ProxyProblem,
} from './proxy'

/** Long enough to see that something was tried when the answer is immediate. */
const SHORTEST_TRY = 400

/**
 * Asks the proxy when the field opens, and when its address changes. Without one
 * nothing is asked: the options say why.
 */
export const useProxyCheck = (
  { proxyUrl, environment }: Pick<Options, 'proxyUrl' | 'environment'>,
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
        : connect({ proxyUrl, environment }, () => latestToken.current),
    [proxyUrl, environment],
  )

  // With the proxy that it is of, because an answer of an old address can come
  // after the new one is there.
  const [checked, setChecked] = useState<{
    proxy: AskProxy
    problem?: ProxyProblem
  }>()
  const [tried, setTried] = useState<AskProxy>()
  const problem = checked?.proxy === proxy ? checked?.problem : undefined
  const isTrying = proxy !== undefined && tried === proxy
  const latestProxy = useRef(proxy)

  useEffect(() => {
    latestProxy.current = proxy
    if (!proxy) return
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

  return { problem: problem && PROXY_PROBLEMS[problem], isTrying, retry }
}
