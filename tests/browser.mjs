import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const hour = 3_600_000
const start = Date.parse('2026-12-09T19:58:00Z')
const first = "Demo dropped idea: Don't forget to check the visa appointment tonight."
const second = "Demo dropped idea: Fix DayMote's mobile notebook animation this weekend."
const shots = process.env.DROPI_TEST_SCREENSHOTS === '1'
const browserPath = process.env.DROPI_TEST_BROWSER
const launch = browserPath ? { executablePath: browserPath } : {}
const problems = []
let server, browser

function stored(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('lopix.dropi-demo', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('session')
      const get = tx.objectStore('session').get('active')
      tx.oncomplete = () => { db.close(); resolve(get.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const editor = page => page.getByRole('textbox', { name: 'Your thought' })
const row = (page, text) => page.locator('.entry').filter({ has: page.locator('.drop-text').filter({ hasText: text }) })
const count = (page, number) => page.getByText(number + (number === 1 ? ' drop' : ' drops') + ' · Istanbul time', { exact: true }).waitFor()
const clipboard = page => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n'))

async function capture(page, text) {
  await editor(page).fill(text)
  await editor(page).press('Control+Enter')
  await page.waitForFunction(() => document.querySelector('#thought').value === '')
}

async function edit(page, entry, text) {
  await button(entry, 'Edit').click()
  await page.getByRole('textbox', { name: 'Edit text' }).fill(text)
  await button(page, 'Save changes').click()
}

async function openDelete(entry) {
  await button(entry, 'More actions').click()
  await entry.getByRole('menuitem', { name: 'Delete', exact: true }).click()
}

async function reset(page) {
  await button(page, 'Reset demo').click()
  await page.getByRole('dialog', { name: 'Reset this demo?' }).waitFor()
  await button(page, 'Confirm reset').click()
  await count(page, 5)
}

function fresh(session, previous) {
  assert.equal(session.expiresAt - session.createdAt, hour)
  assert.equal(session.records.length, 5)
  assert.equal(new Set(session.records.map(item => item.id)).size, 5)
  assert.ok(session.records.every(item => item.sample && item.raw_text === item.text))
  if (previous) {
    assert.notEqual(session.id, previous.id)
    assert.ok(session.records.every(item => !previous.records.some(old => old.id === item.id)))
  }
}

async function checkLayout(page, width) {
  const result = await page.evaluate(() => {
    const drop = document.querySelector('.drop-button')
    const reset = document.querySelector('.reset-button')
    const lockup = document.querySelector('.lockup')
    const bounds = [drop, reset].map(control => {
      const { left, right, height } = control.getBoundingClientRect()
      return { left, right, height }
    })
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      bounds,
      coarse: matchMedia('(pointer: coarse)').matches,
      logo: lockup.complete && lockup.naturalWidth > 0,
      overlappingHeader: innerWidth < 1000 && lockup.getBoundingClientRect().right > document.querySelector('.demo-status').getBoundingClientRect().left,
    }
  })
  assert.equal(result.overflow, false, width + ' px has horizontal overflow')
  assert.equal(result.overlappingHeader, false, width + ' px has overlapping header controls')
  assert.equal(result.logo, true)
  assert.ok(result.bounds.every(({ left, right, height }) => left >= 0 && right <= width && height >= (result.coarse ? 44 : 38)))
}

try {
  server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0, strictPort: true } })
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch(launch)
  function watch(context) {
    context.on('request', request => {
      const url = new URL(request.url())
      if (url.origin !== origin || !/^\/(?:$|assets\/|(?:apple-touch-icon|dropi-lockup|dropi-mark|favicon-32|favicon-48)\.png$)/.test(url.pathname)) {
        problems.push('Unexpected request to ' + request.url())
      }
    })
    context.on('response', response => {
      if (!response.ok() && response.status() !== 304) problems.push('HTTP ' + response.status() + ' for ' + response.url())
    })
    context.on('page', page => {
      page.setDefaultTimeout(7000)
      page.on('pageerror', error => problems.push(error.message))
    })
  }

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
  watch(desktop)
  const page = await desktop.newPage()
  await page.clock.install({ time: start })
  await page.goto(origin)
  await count(page, 5)
  assert.equal(await page.title(), 'DropI — Interactive Demo')
  assert.equal(await page.locator('.entry .state').allTextContents().then(labels => labels.every(label => label === 'Sample')), true)
  assert.deepEqual(await page.locator('.cluster').evaluateAll(groups => groups.map(group => group.querySelectorAll('.entry').length)), [2, 1, 1, 1])
  assert.equal(await page.locator('.day').count(), 4)
  assert.equal(await page.getByRole('heading', { name: 'Yesterday', exact: true }).count(), 1)
  const initial = await stored(page)
  fresh(initial)
  assert.deepEqual(initial.records.map(item => [item.source, item.input_type]), [
    ['wear', 'voice'], ['web', 'text'], ['android', 'voice'], ['ios_shortcut', 'voice'], ['web', 'text'],
  ])
  assert.ok(initial.records.every(item => Date.parse(item.captured_at) <= initial.createdAt))
  assert.equal(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(list => list.length)), 0)
  await page.evaluate(() => Promise.all([...document.querySelectorAll('link[rel$="icon"]')].map(async link => {
    const response = await fetch(link.href)
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('Broken icon: ' + link.href)
  })))
  console.log('PASS five samples, source metadata, two-drop group, four Istanbul days, icons and clean startup')

  if (shots) await mkdir('verification', { recursive: true })
  for (const width of [1440, 1280, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await checkLayout(page, width)
    if (shots) await page.screenshot({ path: 'verification/dropi-' + width + '.png' })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const width of [390, 320]) {
    const mobile = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true })
    watch(mobile)
    const phone = await mobile.newPage()
    await phone.clock.install({ time: start })
    await phone.goto(origin)
    await count(phone, 5)
    await checkLayout(phone, width)
    assert.equal(await phone.evaluate(() => document.activeElement?.id), '')
    if (shots) await phone.screenshot({ path: 'verification/dropi-' + width + '.png' })
    await editor(phone).fill('A disposable mobile drop')
    await button(phone, 'Drop it').tap()
    await count(phone, 6)
    assert.equal((await stored(phone)).records[0].text, 'A disposable mobile drop')
    if (width === 390 && shots) {
      await button(phone, 'Reset demo').tap()
      await phone.screenshot({ path: 'verification/dropi-390-reset.png' })
    }
    await mobile.close()
  }
  console.log('PASS 1440, 1280, 768, 390 and 320 px geometry, plus touch capture at both phone widths')

  const trace = await page.evaluateHandle(() => {
    const events = []
    const wrote = new WeakSet()
    const transaction = IDBDatabase.prototype.transaction
    const put = IDBObjectStore.prototype.put
    const animate = Element.prototype.animate
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args)
      tx.addEventListener('complete', () => { if (wrote.has(tx)) events.push('commit') }, { once: true })
      return tx
    }
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      wrote.add(this.transaction)
      return request
    }
    Element.prototype.animate = function (...args) {
      if (this.classList.contains('droplet')) events.push('droplet')
      if (this.classList.contains('ripple')) events.push('ripple')
      return animate.apply(this, args)
    }
    return events
  })
  const restoreWrite = await page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => { throw new DOMException('No space', 'QuotaExceededError') }
    return () => { IDBObjectStore.prototype.put = put }
  })
  const raw = '  A disposable browser thought\n'
  await editor(page).fill(raw)
  await button(page, 'Drop it').click()
  await page.getByRole('alert').getByText('Could not save to browser storage.', { exact: false }).waitFor()
  assert.equal(await editor(page).inputValue(), raw)
  assert.deepEqual(await trace.jsonValue(), [])
  assert.deepEqual(await stored(page), initial)
  await restoreWrite.evaluate(restore => restore())
  await editor(page).press('Control+Enter')
  await count(page, 6)
  await row(page, raw.trim()).getByText('Saved locally', { exact: true }).waitFor()
  assert.deepEqual((await trace.jsonValue()).slice(0, 4), ['commit', 'droplet', 'ripple', 'ripple'])
  assert.equal((await stored(page)).records[0].raw_text, raw)
  for (const text of ['Consecutive drop 1', 'Consecutive drop 2', 'Consecutive drop 3']) await capture(page, text)
  await count(page, 9)
  const populated = await stored(page)
  assert.equal(populated.records.filter(item => !item.sample).length, 4)
  assert.equal(populated.expiresAt, initial.expiresAt)
  await page.reload()
  await count(page, 9)
  assert.deepEqual(await stored(page), populated)
  console.log('PASS failed writes retain drafts, commit precedes droplet and ripples, rapid captures, reload and fixed deadline')

  const editedSample = 'Edited sample with its original kept'
  await edit(page, row(page, first), editedSample)
  await row(page, editedSample).getByText('Original transcript', { exact: true }).click()
  assert.equal(await row(page, editedSample).locator('.original').textContent(), first)
  const long = Array.from({ length: 14 }, (_, i) => 'Disposable line ' + (i + 1) + ' for full-text verification.').join('\n')
  await edit(page, row(page, raw.trim()), long)
  const expanded = row(page, long)
  await button(expanded, 'Show full text').click()
  await button(expanded, 'Show less').waitFor()
  assert.equal(await expanded.locator('.drop-text').textContent(), long)
  await expanded.getByText('Original text', { exact: true }).click()
  assert.equal(await expanded.locator('.original').textContent(), raw)
  await button(expanded, 'Copy').click()
  assert.equal(await clipboard(page), long)
  await button(page, 'Copy inbox').click()
  const displayed = await page.locator('.entry .drop-text').allTextContents()
  assert.equal(await clipboard(page), displayed.join('\n\n'))
  await openDelete(row(page, second))
  await button(row(page, second), 'Cancel').click()
  await count(page, 9)
  await openDelete(row(page, second))
  await button(row(page, second), 'Delete permanently').click()
  await count(page, 8)
  const edited = await stored(page)
  assert.equal(edited.expiresAt, initial.expiresAt)
  await page.reload()
  await count(page, 8)
  assert.equal(await row(page, second).count(), 0)
  assert.deepEqual(await stored(page), edited)
  console.log('PASS sample and visitor edits preserve original text, expansion, clipboard, delete confirmation and reload')

  await page.evaluate(() => {
    localStorage.setItem('unrelated-demo-test', 'keep')
    indexedDB.open('dropi.pending', 1).onupgradeneeded = event => {
      const db = event.target.result
      db.createObjectStore('sentinel').put('keep', 'key')
      db.close()
    }
  })
  await editor(page).fill('Draft left open for reset')
  await button(page, 'Reset demo').click()
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Cancel')
  await page.keyboard.press('Escape')
  assert.equal(await editor(page).inputValue(), 'Draft left open for reset')
  await reset(page)
  const manual = await stored(page)
  fresh(manual, edited)
  assert.equal(manual.reason, 'reset')
  assert.equal(await editor(page).inputValue(), '')
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('unrelated-demo-test')), 'keep')
  assert.equal(await page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('dropi.pending')
    open.onsuccess = () => {
      const db = open.result
      const get = db.transaction('sentinel').objectStore('sentinel').get('key')
      get.onsuccess = () => { db.close(); resolve(get.result) }
    }
  })), 'keep')

  await page.clock.fastForward(18_000)
  assert.match(await page.getByRole('timer').textContent(), /59:4[012]/)
  await capture(page, 'Removed when the open session expires')
  await editor(page).fill('Transient draft during expiry')
  await button(page, 'Reset demo').click()
  assert.equal((await stored(page)).expiresAt, manual.expiresAt)
  await page.clock.fastForward(hour - 18_000 + 1000)
  await count(page, 5)
  await page.getByText('Your demo session expired and was reset.').waitFor()
  const expired = await stored(page)
  fresh(expired, manual)
  assert.equal(expired.reason, 'expiry')
  assert.equal(await editor(page).inputValue(), '')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await page.clock.fastForward(8000)
  await page.getByText('Your demo session expired and was reset.').waitFor({ state: 'hidden' })
  console.log('PASS manual and timed expiry both restore five fresh samples, clear drafts/dialogs and preserve unrelated data')

  await capture(page, 'This old thought must disappear on reopening')
  await page.goto(origin + '/favicon-32.png')
  await page.clock.setSystemTime(expired.expiresAt + 1)
  await page.goto(origin)
  await page.getByText('Your demo session expired and was reset.').waitFor()
  const reopened = await stored(page)
  fresh(reopened, expired)
  await capture(page, 'This old thought must disappear on returning')
  await page.clock.setSystemTime(reopened.expiresAt + 1)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByText('Your demo session expired and was reset.').waitFor()
  const resumed = await stored(page)
  fresh(resumed, reopened)
  assert.equal(await row(page, 'This old thought must disappear on returning').count(), 0)
  console.log('PASS expired storage is replaced on reopening and on visibility resume')

  const peer = await desktop.newPage()
  await peer.goto(origin)
  await count(peer, 5)
  const stale = await desktop.newPage()
  await stale.addInitScript(() => {
    window.BroadcastChannel = undefined
    for (const event of ['pageshow', 'focus']) {
      window.addEventListener(event, current => current.stopImmediatePropagation(), true)
    }
    document.addEventListener('visibilitychange', current => current.stopImmediatePropagation(), true)
  })
  await stale.goto(origin)
  await count(stale, 5)
  await editor(stale).fill('A stale tab must never leak this draft')
  await Promise.all([capture(page, 'Concurrent tab drop A'), capture(peer, 'Concurrent tab drop B')])
  await count(page, 7)
  await count(peer, 7)
  await reset(peer)
  await count(page, 5)
  const shared = await stored(page)
  fresh(shared, resumed)
  await stale.evaluate(() => document.querySelector('form').requestSubmit())
  await stale.waitForFunction(() => document.querySelector('#thought').value === '')
  assert.deepEqual(await stored(stale), shared)
  assert.equal(await stale.locator('.entry').count(), 5)
  await editor(stale).fill('A write at the expired deadline')
  await page.clock.setSystemTime(shared.expiresAt)
  await stale.evaluate(() => document.querySelector('form').requestSubmit())
  await stale.getByText('Your demo session expired and was reset.').waitFor()
  const renewed = await stored(stale)
  fresh(renewed, shared)
  assert.equal(renewed.reason, 'expiry')
  // A tab without BroadcastChannel cannot send notifications. The other tabs catch up on return.
  for (const tab of [page, peer]) await tab.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await page.getByText('Your demo session expired and was reset.').waitFor()
  await peer.getByText('Your demo session expired and was reset.').waitFor()
  await page.clock.fastForward(8000)
  await peer.getByText('Your demo session expired and was reset.').waitFor({ state: 'hidden' })
  await page.clock.setSystemTime(renewed.expiresAt)
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await peer.getByText('Your demo session expired and was reset.').waitFor()
  fresh(await stored(peer), renewed)
  console.log('PASS cross-tab capture, reset and expiry, stale writes after reset and at the exact deadline')

  await peer.emulateMedia({ reducedMotion: 'reduce' })
  await capture(peer, 'Reduced motion still saves drops')
  const reduced = row(peer, 'Reduced motion still saves drops')
  await reduced.waitFor()
  assert.equal(await peer.locator('.droplet, .ripple').count(), 0)
  assert.equal(await reduced.evaluate(element => getComputedStyle(element).animationName), 'none')
  assert.equal((await stored(peer)).records[0].sample, false)

  const denied = await browser.newContext()
  watch(denied)
  await denied.addInitScript(() => {
    const open = indexedDB.open
    indexedDB.open = () => { throw new DOMException('Blocked', 'SecurityError') }
    window.allowDemoStorage = () => { indexedDB.open = open }
  })
  const blocked = await denied.newPage()
  await blocked.goto(origin)
  await blocked.getByRole('alert').getByText('Browser storage is unavailable.', { exact: false }).waitFor()
  assert.equal(await button(blocked, 'Drop it').count(), 0)
  await blocked.evaluate(() => window.allowDemoStorage())
  await button(blocked, 'Try again').click()
  await count(blocked, 5)
  await denied.close()

  const temporaryRoot = await realpath(tmpdir())
  const profile = await mkdtemp(join(temporaryRoot, 'dropi-demo-test-'))
  let persistent
  try {
    persistent = await chromium.launchPersistentContext(profile, launch)
    watch(persistent)
    const firstVisit = await persistent.newPage()
    await firstVisit.clock.install({ time: start })
    await firstVisit.goto(origin)
    await count(firstVisit, 5)
    await capture(firstVisit, 'Disposable thought across a browser restart')
    const beforeClose = await stored(firstVisit)
    await persistent.close()

    persistent = await chromium.launchPersistentContext(profile, launch)
    watch(persistent)
    const nextVisit = await persistent.newPage()
    await nextVisit.clock.install({ time: beforeClose.createdAt + 20_000 })
    await nextVisit.goto(origin)
    await count(nextVisit, 6)
    assert.deepEqual(await stored(nextVisit), beforeClose)
    await persistent.close()

    persistent = await chromium.launchPersistentContext(profile, launch)
    watch(persistent)
    const afterDeadline = await persistent.newPage()
    await afterDeadline.clock.install({ time: beforeClose.expiresAt + 1 })
    await afterDeadline.goto(origin)
    await afterDeadline.getByText('Your demo session expired and was reset.').waitFor()
    fresh(await stored(afterDeadline), beforeClose)
  } finally {
    await persistent?.close()
    if (dirname(await realpath(profile)) === temporaryRoot) await rm(profile, { recursive: true, force: true, maxRetries: 3 })
  }
  console.log('PASS storage access recovery, persistence across browser restarts, and renewal after a closed browser expires')

  assert.deepEqual(problems, [])
  console.log('PASS reduced motion, no page errors and no API or external requests')
  console.log('Production browser suite passed at ' + origin)
} finally {
  await browser?.close()
  await server?.close()
}
