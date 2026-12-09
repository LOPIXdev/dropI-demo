import { dayOf, sources, validText, type RecordDrop } from './captures.ts'

export const SESSION_MS = 60 * 60 * 1000
const DAY_MS = 24 * SESSION_MS
const VERSION = 1
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const samples = [
  ["Demo dropped idea: Don't forget to check the visa appointment tonight.", 'wear', 'voice'],
  ["Demo dropped idea: Fix DayMote's mobile notebook animation this weekend.", 'web', 'text'],
  ['Demo dropped idea: Try recording a short demo video showing how ideas travel between devices.', 'android', 'voice'],
  ["Demo dropped idea: Explore a quieter layout for the portfolio's project pages.", 'ios_shortcut', 'voice'],
  ['Demo dropped idea: What if capturing an idea took less effort than opening a notes app?', 'web', 'text'],
] as const

export type DemoDrop = RecordDrop & { sample: boolean }
export type DemoSession = {
  id: string
  version: typeof VERSION
  createdAt: number
  expiresAt: number
  reason: 'initial' | 'reset' | 'expiry'
  records: DemoDrop[]
}

export function startSession(now: number, reason: DemoSession['reason']): DemoSession {
  // Istanbul is UTC+03:00. Keep the recent pair together even just after midnight.
  const midnight = Date.parse(dayOf(now) + 'T00:00:00+03:00')
  const times = [now, Math.max(midnight, now - 4 * 60 * 1000), now - DAY_MS, now - 8 * DAY_MS, now - 16 * DAY_MS]
  const ids = samples.map(() => crypto.randomUUID()).sort()
  return {
    id: crypto.randomUUID(),
    version: VERSION,
    createdAt: now,
    expiresAt: now + SESSION_MS,
    reason,
    records: samples.map(([text, source, input_type], index) => {
      const timestamp = new Date(times[index]).toISOString()
      return { id: ids[index], raw_text: text, text, source, input_type, captured_at: timestamp, received_at: timestamp, sample: true }
    }),
  }
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value))
}

function isRecord(value: unknown): value is DemoDrop {
  const record = value as Partial<DemoDrop> | null
  return !!record && typeof record.id === 'string' && UUID.test(record.id)
    && typeof record.text === 'string' && validText(record.text)
    && typeof record.raw_text === 'string' && validText(record.raw_text)
    && !!record.source && Object.hasOwn(sources, record.source)
    && (record.input_type === 'text' || record.input_type === 'voice')
    && timestamp(record.captured_at) && timestamp(record.received_at) && typeof record.sample === 'boolean'
}

export function isSession(value: unknown): value is DemoSession {
  const session = value as Partial<DemoSession> | null
  return !!session && session.version === VERSION && typeof session.id === 'string' && UUID.test(session.id)
    && typeof session.createdAt === 'number' && Number.isSafeInteger(session.createdAt)
    && session.expiresAt === session.createdAt + SESSION_MS
    && (session.reason === 'initial' || session.reason === 'reset' || session.reason === 'expiry')
    && Array.isArray(session.records) && session.records.every(isRecord)
    && new Set(session.records.map(record => record.id)).size === session.records.length
}

export function remainingTime(expiresAt: number, now: number) {
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
