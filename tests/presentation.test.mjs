import test from 'node:test'
import assert from 'node:assert/strict'
import { clockTime, dayHeading, dayOf, sessionSpan, sessions } from '../src/captures.ts'

const drop = (id, captured_at) => ({ id, captured_at, raw_text: id, text: id, source: 'web', input_type: 'text' })

test('days and clock times follow Europe/Istanbul, not the browser zone', () => {
  // 22:30 UTC on the 8th is already 01:30 on the 9th in Istanbul (UTC+3).
  assert.equal(dayOf('2026-12-08T22:30:00.000Z'), '2026-12-09')
  assert.equal(clockTime('2026-12-08T22:30:00.000Z'), '01:30')
  assert.equal(clockTime('2026-12-09T09:05:00.000Z'), '12:05')
})

test('day headings say Today, Yesterday, then the weekday with the full date', () => {
  const now = Date.parse('2026-12-09T10:00:00Z')
  assert.deepEqual(dayHeading('2026-12-09T08:00:00Z', now), { key: '2026-12-09', title: 'Today', detail: '9 December 2026' })
  assert.equal(dayHeading('2026-12-08T08:00:00Z', now).title, 'Yesterday')
  assert.deepEqual(dayHeading('2026-12-07T08:00:00Z', now), { key: '2026-12-07', title: 'Monday', detail: '7 December 2026' })
})

test('a session shows its first and last minute, or one time when they match', () => {
  const group = sessions([drop('a', '2026-12-09T09:00:10Z'), drop('b', '2026-12-09T09:08:00Z'), drop('c', '2026-12-09T09:08:30Z')])[0]
  assert.equal(group.length, 3)
  assert.equal(sessionSpan(group), '12:00–12:08')
  assert.equal(sessionSpan([drop('d', '2026-12-09T09:08:00Z')]), '12:08')
})

test('micro-sessions keep separate day headings at Istanbul midnight', () => {
  const yesterday = drop('a', '2026-12-08T20:59:00Z')
  const today = drop('b', '2026-12-08T21:01:00Z')
  assert.deepEqual(sessions([yesterday, today]), [[today], [yesterday]])
})
