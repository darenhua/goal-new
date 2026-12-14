import { chromium } from 'playwright-core'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { makeServer } from '../local/server.mjs'
import assert from 'node:assert/strict'
export async function start(options = {}) {
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const dir = mkdtempSync(join(tmpdir(), 'intent-browser-'))
  const server = makeServer({ dir, ...options })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: true,
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, acceptDownloads: true })
  const errors = []
  page.setDefaultTimeout(4500)
  page.on('pageerror', (err) => errors.push(err.stack))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const act = (act, v) => {
    const selector = '[data-act="' + act + '"]' + (v !== undefined ? '[data-value="' + v + '"]' : '')
    return page
      .locator('body:not(:has(dialog[open])) ' + selector + ',dialog[open] ' + selector)
      .filter({ visible: true })
      .first()
  }
  const form = page.locator('#panel[open]')
  const input = (name) => form.locator('[name="' + name + '"]')
  const enter = (name, text) => input(name).fill(text)
  async function submit(heading = null) {
    const before = await form.locator('h2').first().textContent()
    await form.locator('button[type=submit]').click()
    await page
      .waitForFunction(
        ({ before, heading }) => {
          const d = document.querySelector('#panel[open]')
          return heading
            ? d?.querySelector('h2')?.textContent === heading &&
                !d.querySelector('button[type=submit]')?.disabled
            : !d || d.querySelector('h2')?.textContent !== before
        },
        { before, heading },
        { timeout: 6000 },
      )
      .catch(async (err) => {
        console.error(
          'Form failed',
          before,
          await form
            .locator('#form-error')
            .textContent()
            .catch(() => ''),
          await form.locator(':invalid').evaluateAll((ns) => ns.map((n) => n.name)),
        )
        throw err
      })
  }
  const tap = (what, v) => act(what, v).click()
  const tab = (t) => tap('tab', t)
  const q = (s) => page.locator(s)
  const text = async (s) => q(s ?? 'body').innerText()
  const see = async (word) => page.getByText(word, { exact: false }).first().waitFor({ state: 'visible' })
  async function open(baseUrl = base) {
    await page.goto(baseUrl)
    await q('h1').first().waitFor()
  }
  const finish = async () => {
    if (errors.length) console.error('Browser errors', errors.slice(0, 6))
    await browser.close()
    await server.stopJobs()
    await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
    assert.deepEqual(errors, [])
  }
  return {
    base,
    browser,
    page,
    dir,
    server,
    act,
    tap,
    input,
    form,
    enter,
    submit,
    tab,
    q,
    text,
    see,
    open,
    finish,
  }
}
