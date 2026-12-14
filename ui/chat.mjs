import { request } from './storage.mjs'
import { ensure, key } from '../lib/records.mjs'
import { $, e, action, note, pre, group } from './common.mjs'
export const chat = {
  async chatSettings() {
    const config = await request('projects/' + this.doc.id + '/chat')
    this.chatConfig = config
    const { command, args } = config.mcpServers['realizing-intent']
    const toml =
      '[mcp_servers.realizing-intent]\ncommand = ' +
      JSON.stringify(command) +
      '\nargs = ' +
      JSON.stringify(args)
    this.modal(
      'Connect a coding chat',
      note(
        '<b>' +
          e(this.doc.name) +
          '</b> · ' +
          e(this.doc.id) +
          '<p>Give a trusted client this local MCP connection. It can read this project’s structure, current criteria, open feedback and work status, and send drafts to your browser.</p>',
      ) +
        '<p>Keep this server running. Add the entry to your client configuration, then reopen the chat.</p>' +
        group(
          'Claude Code · MCP configuration',
          pre(config) + action('chat-download', 'Save JSON', '', 'outline-btn', 'downfile'),
          true,
        ) +
        group('Codex · config.toml', pre(toml)) +
        '<h4>Try the selected Problem</h4>' +
        pre(
          'Use intent_review and intent_status on ' +
            this.p +
            '. Explain what changed and what we can reuse. Propose a clarification on ' +
            key(this.problem) +
            ' if a question remains. Show me the review link.',
        ) +
        '<small>Only share the draft you want saved here. Drafts stay on this machine. The bridge cannot read source files, start clients, grade a candidate, or accept work. Review and submit any change yourself.</small>',
      null,
      '',
      'wide',
    )
  },
  async openHandoff(draft) {
    const title =
      note('From a local coding chat · review before saving. No work has started.') +
      group('Original handoff', pre(draft))
    if (draft.kind === 'project') this.newProject(draft)
    else {
      ensure(
        this.doc.id === draft.project && this.s.version === draft.version,
        'This project changed. Refresh your draft in the chat.',
      )
      if (draft.kind === 'intent') {
        this.addIntent(draft.subject)
        $('[name=mode]').value = 'note'
        $('[name=mode]').dispatchEvent(new Event('change'))
        $('[name=text]').value = draft.message
        $('[name=text]').dispatchEvent(new Event('input', { bubbles: true }))
      } else {
        ensure(this.enabled, 'Start the local server with coding clients enabled to review this assignment.')
        this.assignment(draft.mode, draft.bet)
        const instruction = $('#panel [name=instruction]')
        ensure(instruction, 'The proposed assignment is no longer available')
        instruction.value = draft.instruction
      }
    }
    $('#panel .modal-body').insertAdjacentHTML('afterbegin', title)
    this.dirty = true
  },
}
