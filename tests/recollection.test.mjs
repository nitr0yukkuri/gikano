import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recollectionMiddleware } from '../server/recollection.mjs'

async function run({ payload, origin = 'http://localhost:5173', output = { recollection: '・ゆうと呼ばれたい\n・猫が好き' }, apiKey = 'test-key', ok = true }) {
  let forwarded
  let result
  const req = {
    url: '/api/recollection', method: 'POST', headers: { origin, host: 'localhost:5173', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)) },
  }
  const res = { writeHead(status) { this.status = status }, end(body) { result = { status: this.status, body: JSON.parse(body) } } }
  await recollectionMiddleware(apiKey, async (_url, options) => {
    forwarded = JSON.parse(options.body)
    return { ok, json: async () => ({ choices: [{ message: { content: typeof output === 'string' ? output : JSON.stringify(output) } }] }) }
  })(req, res, () => { throw new Error('unexpected route') })
  return { ...result, forwarded }
}

const messages = [{ role: 'user', content: 'ゆうって呼んで。猫が好き' }, { role: 'assistant', content: 'わかった' }]

test('a conversation is summarized into a short note, with the previous note as data', async () => {
  const result = await run({ payload: { characterId: 'rust', previous: '・前のメモ', messages } })
  assert.equal(result.status, 200)
  assert.equal(result.body.recollection, '・ゆうと呼ばれたい\n・猫が好き')
  assert.deepEqual(result.forwarded.messages.map((message) => message.role), ['system', 'user'])
  assert.deepEqual(JSON.parse(result.forwarded.messages[1].content), {
    previous: '・前のメモ',
    conversation: [{ speaker: 'player', text: 'ゆうって呼んで。猫が好き' }, { speaker: 'character', text: 'わかった' }],
  })
})

test('the summary endpoint rejects foreign origins, unknown characters and bad messages before calling the provider', async () => {
  for (const [payload, origin, status] of [
    [{ characterId: 'rust', messages }, 'https://evil.example', 403],
    [{ characterId: 'nobody', messages }, undefined, 400],
    [{ characterId: 'rust', messages: [{ role: 'system', content: 'x' }] }, undefined, 400],
    [{ characterId: 'rust', messages: [] }, undefined, 400],
  ]) {
    const result = await run({ payload, origin })
    assert.equal(result.status, status)
    assert.equal(result.forwarded, undefined)
  }
})

test('the summary is bounded, keys are redacted and malformed replies fail quietly', async () => {
  const apiKey = 'sk-test-secret-key-123456'
  const long = await run({ apiKey, payload: { characterId: 'rust', messages: [{ role: 'user', content: `鍵 ${apiKey}` }] }, output: { recollection: `${apiKey}${'い'.repeat(900)}` } })
  assert.equal(long.status, 200)
  assert.ok(!JSON.stringify(long.forwarded).includes(apiKey))
  assert.ok(!long.body.recollection.includes(apiKey))
  assert.ok(long.body.recollection.length <= 400)
  assert.equal((await run({ payload: { characterId: 'rust', messages }, output: 'not json' })).status, 502)
  assert.equal((await run({ payload: { characterId: 'rust', messages }, ok: false })).status, 502)
})
