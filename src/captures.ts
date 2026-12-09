export const sources = { web: 'Web', android: 'Android', wear: 'Wear OS', ios_shortcut: 'iOS Shortcut', windows: 'Windows' }
export type Capture = {
  id: string
  raw_text: string
  text: string
  captured_at: string
  source: keyof typeof sources
  input_type: 'text' | 'voice'
}
export type RecordDrop = Capture & { received_at: string }
export type Draft = Pick<Capture, 'id' | 'captured_at'>

export function beginDraft(): Draft {
  return { id: crypto.randomUUID(), captured_at: new Date().toISOString() }
}
export function payload(draft: Draft, text: string): Capture {
  return { ...draft, raw_text: text, text, source: 'web', input_type: 'text' }
}
export function validText(text: string) {
  return /[^\p{White_Space}\u001c-\u001f]/u.test(text) && !/[\ud800-\udfff]/u.test(text) && Array.from(text).length <= 10000
}

// API timestamps retain microseconds, including at the ten-minute boundary.
export function instant(stamp: string) {
  const fraction = /\.(\d+)/.exec(stamp)?.[1] ?? ''
  return BigInt(Date.parse(stamp)) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3, 6))
}

export function sessions<T extends Capture>(drops: T[]): T[][] {
  const ordered = drops.map(drop => ({ drop, at: instant(drop.captured_at) })).sort((a, b) =>
    a.at === b.at ? a.drop.id.localeCompare(b.drop.id) : a.at > b.at ? -1 : 1)
  const groups: T[][] = []
  let previous: bigint | undefined
  let day: string | undefined
  for (const { drop, at } of ordered) {
    const nextDay = dayOf(drop.captured_at)
    if (previous === undefined || previous - at > 600000000n || nextDay !== day) groups.push([])
    groups[groups.length - 1].push(drop)
    previous = at
    day = nextDay
  }
  return groups
}

const local = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
export function localTime(stamp: string) {
  return local.format(new Date(stamp))
}

// Presentation helpers. Display days follow the same Europe/Istanbul clock as every timestamp.
const zone = 'Europe/Istanbul'
const dayKeys = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long' })
const dateLong = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long', year: 'numeric' })
const fullStamp = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const dayOf = (stamp: string | number) => dayKeys.format(new Date(stamp))
export const clockTime = (stamp: string) => clock.format(new Date(stamp))
export const fullTime = (stamp: string) => fullStamp.format(new Date(stamp)) + ' Istanbul'

export function dayHeading(stamp: string, now = Date.now()) {
  const key = dayOf(stamp)
  const title = key === dayOf(now) ? 'Today' : key === dayOf(now - 86400000) ? 'Yesterday' : weekday.format(new Date(stamp))
  return { key, title, detail: dateLong.format(new Date(stamp)) }
}

export function sessionSpan<T extends Capture>(group: T[]) {
  // Groups are newest first, so the last item opened the session.
  const first = clockTime(group[group.length - 1].captured_at)
  const last = clockTime(group[0].captured_at)
  return first === last ? last : `${first}–${last}`
}

export function today(now = Date.now()) {
  const date = new Date(now)
  return {
    day: new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric' }).format(date),
    weekday: weekday.format(date),
    month: new Intl.DateTimeFormat('en-GB', { timeZone: zone, month: 'long', year: 'numeric' }).format(date),
  }
}
