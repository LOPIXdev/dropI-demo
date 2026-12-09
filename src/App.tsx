import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { today } from './captures'
import { remainingTime } from './demoSession'
import { Icon, Lockup } from './Icon'
import { useDemo } from './useDemo'
import { Workspace } from './Workspace'

function DemoControls({ expiresAt, reset }: { expiresAt: number, reset: () => Promise<void> }) {
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  async function confirmReset() {
    setBusy(true)
    setError('')
    try { await reset() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not reset the demo. Please try again.') }
    finally { setBusy(false) }
  }

  return <div className="rail-meta">
    <div className="demo-status">
      <span className="demo-label">Interactive demo</span>
      <span className="demo-clock" role="timer"><span className="sr-only">Time remaining </span>{remainingTime(expiresAt, now)}</span>
    </div>
    <button className="quiet reset-button" onClick={() => {
      setError('')
      dialog.current?.showModal()
      cancel.current?.focus()
    }}><Icon name="retry" size={16}/>Reset demo</button>
    <dialog className="sheet-dialog" ref={dialog} aria-labelledby="reset-title" aria-describedby="reset-description" onCancel={event => { if (busy) event.preventDefault() }}>
      <h2 id="reset-title">Reset this demo?</h2>
      <p id="reset-description">Your temporary drops and edits will be removed. The five example drops will be restored.</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="solid" onClick={confirmReset} disabled={busy}>{busy ? 'Resetting…' : 'Confirm reset'}</button>
        <button className="quiet" ref={cancel} disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
      </div>
    </dialog>
  </div>
}

export function App() {
  const { session, storageError, expiryNotice, refresh, mutate } = useDemo()
  const date = today()
  const previousSession = useRef<string | undefined>(undefined)
  const sessionId = session?.id
  useLayoutEffect(() => {
    if (previousSession.current && previousSession.current !== sessionId) window.scrollTo(0, 0)
    previousSession.current = sessionId
  }, [sessionId])

  return <div className="app">
    <div className="frame">
      <aside className="rail">
        <div className="rail-brand"><Lockup height={54}/></div>
        <div className="datebox" aria-label={`${date.weekday} ${date.day} ${date.month}`}>
          <span className="date-num">{date.day}</span>
          <span className="date-name">{date.weekday}</span>
          <span className="date-month">{date.month}</span>
        </div>
        {session && <DemoControls key={session.id} expiresAt={session.expiresAt} reset={() => mutate(session.id, { kind: 'reset' })}/>}
      </aside>
      <main>
        <h1 className="prompt">Drop a <em>thought</em>.</h1>
        <p className="prompt-sub">Before it slips away.</p>
        {storageError && <div className="notice has-error"><p role="alert">{storageError}</p><button className="quiet" onClick={() => void refresh()}>Try again</button></div>}
        <div role="status">{expiryNotice && <p className="notice expiry-notice">Your demo session expired and was reset.</p>}</div>
        {session
          ? <Workspace key={session.id} session={session} mutate={mutate}/>
          : !storageError && <div className="skeleton" role="status" aria-label="Opening your demo"><i/><i/><i/></div>}
        <footer>
          <p className="demo-help">Your drops stay in this browser and reset after one hour.</p>
          <p className="colophon"><a href="https://github.com/LOPIXdev/dropI">DropI · Drop Idea</a> — a LOPIX sub-product</p>
        </footer>
      </main>
    </div>
  </div>
}
