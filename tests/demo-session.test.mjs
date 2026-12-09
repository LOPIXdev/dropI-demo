import assert from 'node:assert/strict'
import test from 'node:test'
import { dayOf, sessions } from '../src/captures.ts'
import { isSession, remainingTime, SESSION_MS, startSession } from '../src/demoSession.ts'

test('five fresh samples follow Istanbul dates even at midnight', () => {
  const now = Date.parse('2026-12-08T21:00:00.000Z')
  const session = startSession(now, 'initial')
  assert.ok(isSession(session))
  assert.equal(session.createdAt, now)
  assert.equal(session.expiresAt, now + 3_600_000)
  assert.deepEqual(session.records.map(row => dayOf(row.captured_at)), [
    '2026-12-09', '2026-12-09', '2026-12-08', '2026-12-01', '2026-11-23',
  ])
  assert.deepEqual(sessions(session.records).map(group => group.length), [2, 1, 1, 1])
  assert.ok(session.records.every(row => row.sample && row.raw_text === row.text && Date.parse(row.captured_at) <= now))
  const replacement = startSession(now + SESSION_MS, 'expiry')
  assert.notEqual(replacement.id, session.id)
  assert.ok(replacement.records.every(row => !session.records.some(old => old.id === row.id)))
})

test('a persisted empty Inbox is valid and malformed records or deadlines are rejected', () => {
  const session = startSession(Date.now(), 'initial')
  assert.ok(isSession({ ...session, records: [] }))
  assert.equal(isSession({ ...session, expiresAt: session.expiresAt + 1 }), false)
  assert.equal(isSession({ ...session, records: [session.records[0], session.records[0]] }), false)
  assert.equal(isSession({ ...session, records: [{ ...session.records[0], captured_at: 'Invalid' }] }), false)
})

test('the countdown follows the absolute deadline', () => {
  const expiry = 3_600_000
  assert.equal(remainingTime(expiry, 0), '60:00')
  assert.equal(remainingTime(expiry, 18_000), '59:42')
  assert.equal(remainingTime(expiry, expiry - 1), '0:01')
  assert.equal(remainingTime(expiry, expiry + 1), '0:00')
})
