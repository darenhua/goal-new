import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { failedClient, labFixture } from './client-fixture.mjs'
import { start } from './harness.mjs'
import { replay } from '../lib/core.mjs'
import { summary } from '../lib/views.mjs'

const tmp = mkdtempSync(join(tmpdir(), 'local-lab-ui-'))
const { browser, page, open, tap, tab, form, input, see, act, q, submit, text, finish } = await start({
  benchmarkEnv: labFixture(tmp),
})
try {
  await open()
  await tab('lab')
  await tap('lab-tab', 'local')
  await see('No local evaluations yet')
  await tap('evaluation-plan')
  await input('agent-policy').selectOption('alternatives')
  await input('service').selectOption('49')
  await input('paired').check()
  await submit('Approve provider usage')
  await see('2 episodes')
  await see('separate $1.00 client limit')
  assert.equal(await input('approved').isChecked(), false)
  await form.locator('[type=submit]').click()
  assert.equal(await form.isVisible(), true)
  await tap('evaluation-edit')
  await see('Set up a coding trial')
  assert.equal(await input('agent-policy').inputValue(), 'alternatives')
  assert.equal(await input('service').inputValue(), '49')
  await tap('close')
  assert.equal(await act('evaluation-detail').count(), 0)
  await tap('evaluation-plan')
  assert.equal(await input('agent-policy').inputValue(), 'team')
  await submit('Approve provider usage')
  await input('approved').check()
  await submit()
  await act('evaluation-detail').waitFor({ timeout: 40000 })
  await page.reload()
  await tap('evaluation-detail')
  await see('Saved evaluation')
  await see('Submitted service.py')
  const down = page.waitForEvent('download')
  await tap('evaluation-html')
  const viewer = await down
  assert.match(readFileSync(await viewer.path(), 'utf8'), /fixture-only/)
  const file = join(tmp, 'trial.html')
  await viewer.saveAs(file)
  const check = await browser.newPage()
  await check.goto(pathToFileURL(file).href)
  await check.locator('#main h1').waitFor()
  assert.equal(await check.evaluate(() => window.VEIL.runs.length), 1)
  await check.close()
  await tap('evaluation-project')
  await see('Results Sheet')
  const exported = page.waitForEvent('download')
  await tap('export')
  const trace = JSON.parse(readFileSync(await (await exported).path()))
  assert.equal(summary(replay(trace.commands)).improvements, 0)
  await tab('lab')
  await tap('lab-tab', 'local')
  await tap('evaluation-calibrate')
  await submit()
  await page.getByText('AB|C · 5/8', { exact: true }).first().waitFor({ timeout: 60000 })
  assert.match(await text('#evaluation-panel'), /ABC · 7\/8/)
  assert.equal(await q('[data-act=evaluation-detail]').count(), 2)
  await page.setViewportSize({ width: 390, height: 840 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)
  await tap('evaluation-detail')
  await see('24 of 24 episodes saved')
  assert.equal(await q('#panel .modal-body > details').count(), 24)
  await tap('close')
  failedClient(tmp)
  await tap('evaluation-plan')
  await submit('Approve provider usage')
  await input('approved').check()
  await submit()
  await page.getByText('Team · No submission', { exact: true }).first().waitFor({ timeout: 40000 })
  await see('One episode had no HTTP submission')
  const partial = q('#evaluation-panel .brief-row').first()
  assert.match(await partial.innerText(), /partial/i)
  assert.doesNotMatch(await partial.innerText(), /0\/1/)
  assert.equal(await partial.locator('[data-act=evaluation-recover]').count(), 1)
  await partial.locator('[data-act=evaluation-detail]').click()
  await see('Incomplete accounting')
  assert.equal(await act('evaluation-project').count(), 0)
  console.log(
    'Fresh fixture-agent grade, paired approval guard, persisted viewer and project import, 24 HTTP controls and failed-client display passed',
  )
} catch (error) {
  console.error((await text()).slice(-900))
  throw error
} finally {
  await finish()
  rmSync(tmp, { recursive: true, force: true })
}
