import { useCallback, useEffect, useRef, useState } from 'react'
import { accessDemo, type Change } from './demoStore'
import type { DemoSession } from './demoSession'

export function useDemo() {
  const [session, setSession] = useState<DemoSession>()
  const [storageError, setStorageError] = useState('')
  const [expiryNotice, setExpiryNotice] = useState('')
  const lastSession = useRef<DemoSession>(undefined)
  const channel = useRef<BroadcastChannel>(null)

  const apply = useCallback((result: Awaited<ReturnType<typeof accessDemo>>, beforeRender?: () => void) => {
    const next = result.session
    const previous = lastSession.current
    if (result.expired || (previous && next.id !== previous.id && next.reason === 'expiry')) {
      setExpiryNotice(next.id)
    } else if (next.reason !== 'expiry') {
      setExpiryNotice('')
    }
    beforeRender?.()
    lastSession.current = next
    setSession(next)
    setStorageError('')
    if (result.changed) channel.current?.postMessage('changed')
  }, [])

  const refresh = useCallback(async () => {
    try { apply(await accessDemo()) }
    catch { setStorageError('Browser storage is unavailable. Allow site data and try again.') }
  }, [apply])

  const mutate = useCallback(async (sessionId: string, change: Change, beforeRender?: () => void) => {
    const result = await accessDemo({ sessionId, change })
    apply(result, result.applied ? beforeRender : undefined)
    if (!result.applied) throw new Error('The demo session changed. Try again in the new session.')
  }, [apply])

  useEffect(() => {
    if (typeof BroadcastChannel === 'function') {
      channel.current = new BroadcastChannel('lopix.dropi-demo.session')
      channel.current.onmessage = () => { void refresh() }
    }
    const resume = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', resume)
    void refresh()
    return () => {
      channel.current?.close()
      channel.current = null
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('focus', resume)
    }
  }, [refresh])

  const expiresAt = session?.expiresAt
  useEffect(() => {
    if (expiresAt === undefined) return
    let timer: number
    function check(deadline: number) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) void refresh()
      else timer = window.setTimeout(() => check(deadline), remaining)
    }
    check(expiresAt)
    return () => window.clearTimeout(timer)
  }, [expiresAt, refresh])

  useEffect(() => {
    if (!expiryNotice) return
    const timer = window.setTimeout(() => setExpiryNotice(''), 7500)
    return () => window.clearTimeout(timer)
  }, [expiryNotice])

  return { session, storageError, expiryNotice, refresh, mutate }
}
