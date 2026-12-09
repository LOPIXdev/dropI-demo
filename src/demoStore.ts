import { validText, type Capture } from './captures'
import { isSession, startSession, type DemoSession } from './demoSession'

const DATABASE = 'lopix.dropi-demo'
const STORE = 'session'
const KEY = 'active'

export type Change =
  | { kind: 'create', drop: Capture }
  | { kind: 'edit', id: string, text: string }
  | { kind: 'delete', id: string }
  | { kind: 'reset' }

type Result = {
  session: DemoSession
  changed: boolean
  expired: boolean
  applied: boolean
}

let connection: Promise<IDBDatabase> | undefined
function openDatabase() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const close = () => { db.close(); connection = undefined }
      db.onversionchange = close
      db.onclose = close
      resolve(db)
    }
  }).catch(error => { connection = undefined; throw error })
  return connection
}

function updateRecords(session: DemoSession, change: Exclude<Change, { kind: 'reset' }>, now: number) {
  const records = session.records
  if (change.kind === 'create') {
    if (!validText(change.drop.text)) throw new Error('Enter a thought of up to 10,000 characters.')
    if (records.some(item => item.id === change.drop.id)) throw new Error('This drop is already in your inbox.')
    return [{ ...change.drop, received_at: new Date(now).toISOString(), sample: false }, ...records]
  }
  if (!records.some(item => item.id === change.id)) throw new Error('This drop was removed in another tab.')
  if (change.kind === 'delete') return records.filter(item => item.id !== change.id)
  if (!validText(change.text)) throw new Error('Enter a thought of up to 10,000 characters.')
  return records.map(item => item.id === change.id ? { ...item, text: change.text } : item)
}

// Keep renewal and each mutation in one read/write transaction. Transactions on this store
// serialize across tabs, so an operation from the old session cannot update its replacement.
export async function accessDemo(operation?: { sessionId: string, change: Change }): Promise<Result> {
  const db = await openDatabase().catch(() => { throw new Error('Could not open browser storage for the demo.') })
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    const store = transaction.objectStore(STORE)
    const read = store.get(KEY)
    let result: Result
    let failure: unknown

    read.onsuccess = () => {
      try {
        const now = Date.now()
        const saved: unknown = read.result
        const valid = isSession(saved)
        const expired = valid && saved.expiresAt <= now
        let session = !valid || expired ? startSession(now, expired ? 'expiry' : 'initial') : saved
        const applied = operation?.sessionId === session.id
        if (applied && operation) {
          session = operation.change.kind === 'reset'
            ? startSession(now, 'reset')
            : { ...session, records: updateRecords(session, operation.change, now) }
        }
        const changed = !valid || expired || applied
        if (changed) store.put(session, KEY)
        result = { session, changed, expired, applied }
      } catch (error) {
        failure = error instanceof DOMException ? undefined : error
        transaction.abort()
      }
    }
    transaction.oncomplete = () => resolve(result)
    transaction.onabort = () => reject(failure ?? new Error(operation?.change.kind === 'create'
      ? 'Could not save to browser storage. Your draft is still here.'
      : 'Could not update the demo in browser storage. Please try again.'))
  })
}
