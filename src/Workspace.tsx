import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sessions } from './captures'
import { Composer } from './Composer'
import type { DemoSession } from './demoSession'
import type { Change } from './demoStore'
import { ArchiveHead, Inbox, Pool } from './Inbox'
import { clearMotion, prefersReducedMotion } from './motion'

type Props = {
  session: DemoSession
  mutate: (id: string, change: Change, beforeRender?: () => void) => Promise<void>
}

export function Workspace({ session, mutate }: Props) {
  const [actionError, setActionError] = useState('')
  const [composerAway, setComposerAway] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const edits = useRef(new Map<string, string>())
  const items = session.records

  useLayoutEffect(() => clearMotion, [])
  useEffect(() => {
    const target = stage.current
    if (!target || !('IntersectionObserver' in window)) return
    const watcher = new IntersectionObserver(([entry]) => setComposerAway(!entry.isIntersecting))
    watcher.observe(target)
    return () => watcher.disconnect()
  }, [])

  async function change(operation: Change, beforeRender?: () => void) {
    await mutate(session.id, operation, beforeRender)
    setActionError('')
  }

  function compose() {
    document.getElementById('thought')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }

  const text = sessions(items).flat().map(item => item.text).join('\n\n')
  return <>
    <div ref={stage}><Composer save={(drop, onSaved) => change({ kind: 'create', drop }, onSaved)}/></div>
    {actionError && <div className="notice has-error"><p role="alert">{actionError}</p></div>}
    <section className="archive" aria-labelledby="archive-title">
      <ArchiveHead count={items.length} text={items.length ? text : undefined}/>
      <div className="timeline">
        <Pool/>
        {items.length
          ? <Inbox drops={items} edits={edits.current}
              edit={(item, value) => change({ kind: 'edit', id: item.id, text: value })}
              remove={item => change({ kind: 'delete', id: item.id })}
              onError={cause => setActionError(cause instanceof Error ? cause.message : 'Could not update this drop.')}/>
          : <div className="empty"><h3>Your inbox is empty</h3><p>Whatever you drop above lands here, newest first.</p></div>}
      </div>
    </section>
    {composerAway && <button className="compose-fab" onClick={compose}><span className="drip" aria-hidden="true"/>Drop a thought</button>}
  </>
}
