import { createInterface } from 'node:readline'
import { Invalid, ensure } from '../lib/records.mjs'
import { perform, tools } from './handoff.mjs'
const versions = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']
export function rpc(settings, msg) {
  const { id, method, params = {} } = msg
  const meta = { jsonrpc: '2.0', id: id ?? null }
  if (!Object.hasOwn(msg, 'id')) return null
  try {
    ensure(msg.jsonrpc === '2.0' && typeof method === 'string', 'Invalid request')
    let result
    if (method === 'initialize')
      result = {
        protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'realizing-intent', version: '0.8.0' },
      }
    else if (method === 'ping') result = {}
    else if (method === 'tools/list') result = { tools: settings.project ? tools : tools.slice(0, 1) }
    else if (method === 'tools/call') {
      try {
        const output = perform(settings, params.name, params.arguments)
        result = { content: [{ type: 'text', text: JSON.stringify(output) }] }
      } catch (e) {
        const message = e instanceof Invalid ? e.message : 'Local workspace unable to process request.'
        result = { content: [{ type: 'text', text: message }], isError: true }
      }
    } else return { ...meta, error: { code: -32601, message: 'Method not found' } }
    return { ...meta, result }
  } catch {
    return { ...meta, error: { code: -32602, message: 'Invalid request' } }
  }
}
export async function stdio(settings, input = process.stdin, output = process.stdout) {
  if (settings.project) settings.store.load(settings.project)
  const lines = createInterface({ input, crlfDelay: Infinity, terminal: false })
  for await (const line of lines) {
    try {
      ensure(Buffer.byteLength(line) <= 65536, 'Message too large')
      const response = rpc(settings, JSON.parse(line))
      if (response) output.write(JSON.stringify(response) + '\n')
    } catch {
      output.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Invalid JSON message' },
        }) + '\n',
      )
    }
  }
}
