import { join } from 'node:path'
import { mkdirSync, writeFileSync, symlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

export function failedClient(dir) {
  writeFileSync(
    join(dir, 'bin', 'claude'),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo fixture-only; exit 0; fi
echo failed >> "${dir}/failure-count"
exit 1
`,
    { mode: 0o700 },
  )
}

// No real client or user HOME in these tests. Only the generated Python
// reference service is used, with one fixed reading per choice.
export function labFixture(dir) {
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  symlinkSync(process.execPath, join(bin, 'node'))
  const fixed = execFileSync(
    'python3',
    [
      '-B',
      '-c',
      "import sys;sys.path.insert(0,'eval');import run_veil;from veil.tasks import reference;print(reference('drinks',{}))",
    ],
    { encoding: 'utf8' },
  )
  writeFileSync(
    join(bin, 'claude'),
    `#!/usr/bin/env node
if(process.argv.includes('--version')){console.log('fixture only');process.exit(0)}
const input=require('fs').readFileSync(0,'utf8')
const role=input.match(/^You are the (\\w+)/)?.[1]
const answer={
  worker:{summary:'Fixed fixture reading',files:{'service.py':${JSON.stringify(fixed)}}},
  reviewer:{verdict:'pass',reason:'Static test double.'},
  coordinator:{strategy:'Stub syntax only.'}
}[role]
if(!answer)process.exit(1)
console.log(JSON.stringify({result:JSON.stringify(answer),modelUsage:{'fixture-only':{}},usage:{input_tokens:12,output_tokens:6},total_cost_usd:0.003}))
`,
    { mode: 0o700 },
  )
  return {
    HOME: dir,
    PATH: bin + ':/usr/bin:/bin',
    LANG: 'C.UTF-8',
    ...(process.env.VEIL_DIR ? { VEIL_DIR: process.env.VEIL_DIR } : {}),
  }
}
