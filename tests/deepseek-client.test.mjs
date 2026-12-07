import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readProfiles } from '../server/chat-config.mjs'
import { requestCharacterReply } from '../server/deepseek-client.mjs'

const profile = readProfiles().rust
const base = { apiKey: 'test-key', profile, affinity: 35, conversation: [{ speaker: 'player', text: 'こんにちは' }] }

test('provider errors keep their user-facing messages', async () => {
  for (const [status, expected] of [[401, 'APIキー'], [402, '残高'], [429, '混み合って'], [500, '返事を受け取れませんでした']]) {
    const result = await requestCharacterReply({ ...base, request: async () => ({ ok: false, status }) })
    assert.ok(result.error.includes(expected), `status ${status}`)
  }
})

test('invalid provider JSON is rejected rather than returned as a reply', async () => {
  for (const content of ['not json', '{"text":""}', '{"text":42}']) {
    const result = await requestCharacterReply({ ...base, request: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) }) })
    assert.ok(result.error)
  }
})
