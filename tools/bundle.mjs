/** Self-contained manual workspace. No requests, credentials, client binaries or user data. */
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const base = fileURLToPath(new URL('../', import.meta.url))
process.chdir(base)
const library = {}
for (const file of [
  ...readdirSync('examples')
    .filter((k) => k.endsWith('.json'))
    .map((k) => 'examples/' + k),
  'eval/scores.json',
]) {
  library[file.slice(0, -5)] = JSON.parse(readFileSync(file, 'utf8'))
}
const traceCount = Object.keys(library).length - 1
for (const name of ['journey-live', 'practice-live', 'counter-live', 'clarify-live']) {
  const path = 'evidence/runs/' + name
  library[path] = JSON.parse(readFileSync(path + '.json', 'utf8'))
}
const embedded = (v) => JSON.stringify(v).replaceAll('<', '\\u003c')
// Both routes open the same physical file. A transient blob URL can lose
// the origin required for browser simulations and becomes invalid on close.
function mountViewer(markup) {
  const { document, DOMParser } = globalThis
  const doc = new DOMParser().parseFromString(markup, 'text/html')
  document.head.replaceWith(doc.head)
  document.body.replaceWith(doc.body)
  for (const old of [...document.scripts]) {
    const script = document.createElement('script')
    script.textContent = old.textContent
    old.replaceWith(script)
  }
}
const js = (
  await build({
    entryPoints: ['ui/app.mjs'],
    bundle: true,
    platform: 'browser',
    minify: true,
    write: false,
    format: 'iife',
  })
).outputFiles[0].text
const css = readFileSync('ui/style.css', 'utf8').replace(
  /url\(["']\.\/(.+?\.woff2)["']\)/g,
  (_, font) => "url('data:font/woff2;base64," + readFileSync('ui/' + font).toString('base64') + "')",
)
const html = readFileSync('ui/index.html', 'utf8')
  .replace('__SESSION__', 'offline')
  .replace('<link rel="stylesheet" href="/ui/style.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="/ui/app.mjs"></script>',
    () =>
      '<script>if(location.hash.startsWith("#/")){(' +
      mountViewer.toString() +
      ')(' +
      embedded(readFileSync('dist/veil-paired.html', 'utf8')) +
      ')}else{window.INTENT_DATA=' +
      embedded(library) +
      ';' +
      js.replace(/<\/script/gi, '<\\/script') +
      '}</script>',
  )
mkdirSync('dist', { recursive: true })
writeFileSync('dist/Realizing-Intent.html', html)
console.log('Portable workspace ·', traceCount, 'traces,', Buffer.byteLength(html), 'bytes')
