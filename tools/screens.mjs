/** Capture the built-in synthetic projects in a fresh, throwaway workspace. */
import { mkdirSync } from 'node:fs'
import { start } from '../test/harness.mjs'
const { open, finish, page, tab, tap, see } = await start({
  provider: async () => {
    throw Error('No dispatch from documentation')
  },
})
mkdirSync('docs/images', { recursive: true })
const capture = async (name, height = 1080) => {
  await page.setViewportSize({ width: 1440, height })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.screenshot({ path: 'docs/images/' + name + '.png', animations: 'disabled' })
}
try {
  await open()
  await see('Scripted judgments')
  await capture('workspace', 1130)
  await tap('lineage')
  await see('Shared across 2 versions')
  await capture('contributions', 990)
  await tap('close')
  await tab('review')
  await see('Still applicable')
  await capture('review', 1240)
  await tap('node', 'app')
  await tap('compare-bets')
  await see('What carried forward')
  await capture('comparison', 1070)
  await tap('close')
  await tap('checkpoint', '0')
  for (let i = 1; i <= 3; i++) await tap('checkpoint', String(i))
  await see('A deeper requirement')
  await capture('correction')
  await tap('now')
  await tap('node', 'app')
  await tab('queue')
  await see('2 assignments')
  await capture('queue')
  await tab('lab')
  await see('Matched HTTP services')
  await tap('cohort', 'validation')
  await see('Incomplete accounting withheld')
  await capture('evaluation', 1200)
  await tap('lab-tab', 'theory')
  await see('62.5%')
  await capture('recovery')
} finally {
  await finish()
}
