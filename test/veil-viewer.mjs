/* global render, preview */
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
mkdirSync('.local', { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1450, height: 990 } })
const errors = []
page.setDefaultTimeout(3200)
page.on('pageerror', (e) => errors.push(e.stack))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push('External request ' + r.url())
})
try {
  const link = pathToFileURL(process.argv[2] || 'dist/veil-paired.html').href
  await page.goto(link)
  await page.waitForSelector('#main h1')
  const { cases, sets } = await page.evaluate(() => ({
    cases: window.VEIL.runs.map((r) => ({
      id: r.id,
      batch: r.batch,
      agent: r.agent,
      steps: r.steps.length,
      subs: r.submissions.length,
      staged: r.steps.findIndex((s) => s.candidate),
      unknown: r.steps.some((s) => s.incomplete),
    })),
    sets: window.VEIL.batches.map((b) => ({ id: b.id, agents: Object.keys(b.scores) })),
  }))
  assert.ok(cases.length >= 24)
  const go = async (hash) => {
    await page.evaluate((h) => {
      location.hash = h
      render()
    }, hash)
    const body = await page.locator('#main').innerText()
    assert.doesNotMatch(body, /Unable to open|undefined|NaN/)
    assert.deepEqual(errors, [])
    return body
  }
  for (const b of sets) {
    const overview = await go('#/?set=' + b.id)
    if (b.agents.some((k) => k.startsWith('realizing-intent'))) assert.match(overview, /Realizing Intent/)
    await go('#/calibration?set=' + b.id)
    for (const a of b.agents) await go('#/a/' + a + '?set=' + b.id)
  }
  for (const r of cases) {
    const url = '#/r/' + r.id + '?set=' + r.batch
    const body = await go(url)
    assert.ok(body.includes(r.id) && body.includes('Step ' + r.steps + ' of ' + r.steps), r.id)
    if (r.unknown) assert.match(body, /Incomplete provider/)
    await page.evaluate((k) => preview(k), r.id)
    await page.locator('#modal[open]').waitFor()
    await page.evaluate(() => document.querySelector('#modal').close())
    if (!r.subs && r.staged >= 0) {
      const staged = await go(url + '&step=' + r.staged)
      assert.match(staged, /draft/i)
      assert.match(await page.locator('.source').innerText(), /def handle\(/)
    }
    assert.deepEqual(errors, [])
  }
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Disabled', 'SecurityError')
      },
    })
  })
  await page.goto(link)
  await page.reload()
  await page.locator('[data-do="new"]').click()
  await page.locator('#runform button').click()
  await page.locator('#volatile').waitFor()
  assert.equal(await page.evaluate(() => window.VEIL.runs.length), cases.length + 8)
  await page.reload()
  await page.waitForSelector('#main h1')
  assert.equal(await page.evaluate(() => window.VEIL.runs.length), cases.length)
  assert.deepEqual(errors, [])
  console.log(
    cases.length +
      ' episode routes and previews, ' +
      sets.length +
      ' cohort tables, agent details and calibration pages passed offline.',
  )
} catch (error) {
  await page.screenshot({ path: '.local/veil-debug.png' })
  console.error(page.url(), errors.slice(0, 2))
  throw error
} finally {
  await browser.close()
}
