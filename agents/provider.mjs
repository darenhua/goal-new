// Installed coding clients are strictly opt-in. Each role gets a fresh context.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensure, oneOf } from '../lib/records.mjs'

export const clients = ['claude', 'codex']
export function available() {
  return Object.fromEntries(
    clients.map((client) => {
      const r = spawnSync(client, ['--version'], { encoding: 'utf8', timeout: 5000, cwd: tmpdir() })
      return [client, r.status === 0 ? r.stdout.trim().slice(0, 100) : null]
    }),
  )
}

export function subprocess(bin, args, input, { timeout = 90000, signal, cwd, limit = 1600000, env } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('Stopped by operator'))
    const child = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
    let stdout = '',
      stderr = '',
      failure = ''
    function kill(why) {
      failure = why
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL')
      } catch {}
    }
    const stop = () => kill('Stopped by operator')
    const timer = setTimeout(() => kill('Time allowance exhausted'), Math.max(1, timeout))
    signal?.addEventListener('abort', stop, { once: true })
    child.on('error', (err) => {
      failure = err.code === 'ENOENT' ? bin + ' is not installed' : 'Could not launch ' + bin
    })
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (stdout.length + chunk.length > limit) kill('Response was too large')
      else stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 8192) stderr += chunk
    })
    child.stdin.on('error', () => {})
    child.stdin.end(input)
    child.once('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      if (failure) reject(new Error(failure))
      else resolve({ stdout, stderr, code })
    })
  })
}

function unavailable(text, client) {
  if (/login|log in|credential|authenticat|unauthorized|token expired|not logged|sign in/i.test(text))
    return client + ' needs a valid local sign-in.'
  if (
    /rate.limit|usage.limit|quota|spending limit|exceeded your|hit your limit|out of extra usage/i.test(text)
  )
    return client + ' reached the account usage limit.'
  if (/budget/i.test(text)) return client + ' reached the session cost cap.'
  if (/model.*(access|unavailable|found|support)/i.test(text))
    return client + ' cannot use that model. Confirm the selected account and model.'
  return client + ' did not return a usable response. Verify the client and its account locally.'
}

export function parseAnswer(raw) {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    const data = JSON.parse(text)
    ensure(data && typeof data === 'object' && !Array.isArray(data), 'Expected an object')
    return data
  } catch {
    throw new Error('The model returned malformed JSON. No proposed files were applied.')
  }
}
export async function invoke({ client, model = '', prompt, signal, timeout, usd = 0.45 }) {
  oneOf(client, clients, 'client')
  ensure(
    typeof model === 'string' && (!model || /^[A-Za-z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(model)),
    'Invalid model name',
  )
  ensure(
    typeof prompt === 'string' && Buffer.byteLength(prompt) < 180000,
    'Select less source or a smaller set of contributions',
  )
  const cwd = mkdtempSync(join(tmpdir(), 'intent-turn-'))
  const env = Object.fromEntries(
    [
      'PATH',
      'HOME',
      'USER',
      'LOGNAME',
      'LANG',
      'LC_ALL',
      'TMPDIR',
      'CODEX_HOME',
      'CLAUDE_CONFIG_DIR',
      'XDG_CONFIG_HOME',
      'XDG_RUNTIME_DIR',
      'SSL_CERT_FILE',
      'SSL_CERT_DIR',
      'HTTPS_PROXY',
      'NO_PROXY',
    ]
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]]),
  )
  const common = { cwd, signal, timeout, env }
  try {
    if (client === 'claude') {
      const reply = await subprocess(
        'claude',
        [
          '-p',
          '--restricted',
          '--strict-mcp-config',
          '--mcp-config',
          '{"mcpServers":{}}',
          '--tools',
          '',
          '--permission-prompts',
          'none',
          '--no-session-persistence',
          '--disable-slash-commands',
          '--output-format',
          'json',
          '--max-budget-usd',
          String(usd),
          '--model',
          model || 'haiku',
        ],
        prompt,
        common,
      )
      let row
      try {
        row = JSON.parse(reply.stdout)
      } catch {}
      if (!row || row.is_error || reply.code !== 0 || typeof row.result !== 'string') {
        const u = row?.usage
        const issue = new Error(unavailable((row?.result ?? '') + reply.stderr, client))
        if (u)
          issue.usage = {
            input: u.input_tokens || 0,
            cacheRead: u.cache_read_input_tokens || 0,
            cacheWrite: u.cache_creation_input_tokens || 0,
            output: u.output_tokens || 0,
          }
        issue.usd = row?.total_cost_usd ?? null
        throw issue
      }
      const u = row.usage ?? {}
      return {
        client,
        model: Object.keys(row.modelUsage ?? {})[0] || model || 'haiku',
        text: row.result,
        usd: row.total_cost_usd ?? null,
        usage: {
          input: u.input_tokens || 0,
          cacheRead: u.cache_read_input_tokens || 0,
          cacheWrite: u.cache_creation_input_tokens || 0,
          output: u.output_tokens || 0,
        },
      }
    }
    const args = [
      'exec',
      '--skip-git-repo-check',
      '--ephemeral',
      '--ignore-user-config',
      '--ignore-rules',
      '--sandbox',
      'read-only',
      '--color',
      'never',
      '--json',
      ...['shell_tool', 'unified_exec', 'plugins', 'apps', 'multi_agent', 'hooks'].flatMap((k) => [
        '--disable',
        k,
      ]),
      '-c',
      'web_search="disabled"',
      '-c',
      'model_reasoning_effort="low"',
      ...(model ? ['--model', model] : []),
      '-',
    ]
    const reply = await subprocess('codex', args, prompt, common)
    const events = reply.stdout.split('\n').flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
    const answer = events.findLast((e) => e.item?.type === 'agent_message' && e.type === 'item.completed')
    const u = events.findLast((e) => e.type === 'turn.completed')?.usage
    if (reply.code !== 0 || !answer || !u) throw new Error(unavailable(reply.stdout + reply.stderr, client))
    ensure(
      !events.some((e) => ['command_execution', 'file_change', 'mcp_tool_call'].includes(e.item?.type)),
      'The client tried to use an external tool',
    )
    return {
      client,
      model: model || 'Codex default',
      text: answer.item.text,
      usd: null,
      usage: {
        input: Math.max(0, u.input_tokens - (u.cached_input_tokens || 0)),
        cacheRead: u.cached_input_tokens || 0,
        cacheWrite: 0,
        output: u.output_tokens,
      },
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

export const tokens = (row) => Object.values(row.usage).reduce((a, b) => a + b, 0)
