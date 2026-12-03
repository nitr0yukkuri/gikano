import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { characterChatMiddleware } from '../server/rust-chat.mjs'

const profiles = JSON.parse(await readFile(new URL('../shared/character-profiles.json', import.meta.url), 'utf8'))
const messages = [{ role: 'user', content: '教えて' }]
async function run({ route = '/api/chat', payload = { characterId: 'rust', messages }, origin = 'http://localhost:5173', output = { text: '答えよ。', affinityDelta: 1, choices: ['もっと教えて', 'うれしい'] } } = {}) {
  let forwarded
  let response
  const req = {
    url: route, method: 'POST', headers: { origin, host: 'localhost:5173', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)) },
  }
  const res = { writeHead(status) { this.status = status }, end(body) { response = { status: this.status, body: JSON.parse(body) } } }
  await characterChatMiddleware('test-key', async (_url, options) => {
    forwarded = JSON.parse(options.body)
    return { ok: true, json: async () => ({ choices: [{ message: { content: typeof output === 'string' ? output : JSON.stringify(output) } }] }) }
  })(req, res, () => { throw new Error('unexpected route') })
  return { ...response, forwarded }
}

test('each registered character receives its own profile and the same conversation contract', async () => {
  for (const [id, profile] of Object.entries(profiles)) {
    const result = await run({ payload: { characterId: id, messages } })
    assert.equal(result.status, 200)
    assert.match(result.forwarded.messages[0].content, new RegExp(profile.name))
    assert.ok(result.forwarded.messages[0].content.includes(profile.concepts))
    assert.ok(typeof profile.emotionalStyle === 'string' && profile.emotionalStyle.trim(), `${id} needs an emotional style`)
    assert.ok(result.forwarded.messages[0].content.includes(profile.emotionalStyle), `${id} is missing its emotional style`)
    assert.ok(Array.isArray(profile.conversationHooks) && profile.conversationHooks.length > 0, `${id} needs conversation hooks`)
    for (const hook of profile.conversationHooks) {
      assert.ok(typeof hook === 'string' && hook.trim(), `${id} has an empty conversation hook`)
      assert.ok(result.forwarded.messages[0].content.includes(hook), `${id} is missing a conversation hook`)
    }
    assert.deepEqual(result.body, { text: '答えよ。', affinityDelta: 1, choices: ['もっと教えて', 'うれしい'] })
  }
})
test('unknown ids and foreign origins are rejected before calling the provider', async () => {
  for (const id of ['unknown', '__proto__']) {
    const result = await run({ payload: { characterId: id, messages } })
    assert.equal(result.status, 400)
    assert.equal(result.forwarded, undefined)
  }
  const result = await run({ origin: 'http://elsewhere.test' })
  assert.equal(result.status, 403)
  assert.equal(result.forwarded, undefined)
})
test('legacy Rust endpoint and conversation history remain compatible', async () => {
  const history = [{ role: 'user', content: 'はじめまして' }, { role: 'assistant', content: 'よろしく' }, ...messages]
  const result = await run({ route: '/api/rust-chat', payload: { messages: history } })
  assert.equal(result.status, 200)
  assert.ok(result.forwarded.messages[0].content.includes(profiles.rust.concepts))
  assert.deepEqual(JSON.parse(result.forwarded.messages[2].content), { text: 'よろしく', affinityDelta: 0 })
})
test('malformed replies fail gracefully and invalid metadata is bounded', async () => {
  assert.equal((await run({ output: 'not json' })).status, 502)
  const result = await run({ output: { text: '返事', affinityDelta: 999, choices: ['選択', '選択', 'x'.repeat(31), '改行\n不可'] } })
  assert.deepEqual(result.body, { text: '返事', affinityDelta: 0, choices: ['選択'] })
})
test('a simple greeting never forces choices', async () => {
  const result = await run({ payload: { characterId: 'javascript', messages: [{ role: 'user', content: 'こんにちは' }] } })
  assert.deepEqual(result.body.choices, [])
})

test('affinity selects the appropriate relationship guidance at every boundary for every character', async () => {
  const boundaries = [[0, 'guarded'], [19, 'guarded'], [20, 'acquaintance'], [39, 'acquaintance'], [40, 'familiar'], [59, 'familiar'], [60, 'close'], [79, 'close'], [80, 'cherished'], [100, 'cherished']]
  for (const [id, profile] of Object.entries(profiles)) {
    for (const [affinity, stage] of boundaries) {
      const result = await run({ payload: { characterId: id, affinity, messages } })
      assert.equal(result.status, 200)
      assert.ok(result.forwarded.messages[0].content.includes(profile.relationship[stage]), `${id} ${affinity} ${stage}`)
    }
  }
})
test('omitted affinity is compatible with older clients, while invalid scores are rejected', async () => {
  const result = await run({ payload: { characterId: 'rust', messages } })
  assert.equal(result.status, 200)
  assert.ok(result.forwarded.messages[0].content.includes(profiles.rust.relationship.acquaintance))
  for (const affinity of [-1, 101, 35.5, '35', null]) {
    const invalid = await run({ payload: { characterId: 'rust', affinity, messages } })
    assert.equal(invalid.status, 400)
    assert.equal(invalid.forwarded, undefined)
  }
})
test('affinity changes accept the larger range but reject malformed or excessive deltas', async () => {
  for (const delta of [-8, -4, 0, 4, 8]) {
    const result = await run({ output: { text: '返事', affinityDelta: delta } })
    assert.equal(result.body.affinityDelta, delta)
  }
  for (const delta of [-9, 9, 1.5, '5', null]) {
    const result = await run({ output: { text: '返事', affinityDelta: delta } })
    assert.equal(result.body.affinityDelta, 0)
  }
})
