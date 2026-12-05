import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'
import { characterChatMiddleware } from '../server/rust-chat.mjs'

const source = await readFile(new URL('../src/chat-history.ts', import.meta.url), 'utf8')
const limits = JSON.parse(await readFile(new URL('../shared/chat-limits.json', import.meta.url), 'utf8'))
const limitsModule = `data:text/javascript;base64,${Buffer.from(`export default ${JSON.stringify(limits)}`).toString('base64')}`
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
  .replace('../shared/chat-limits.json', limitsModule)
const { prepareChatHistory } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)

test('AI replies identical to old canned replies and their user messages remain in context', () => {
  const history = [
    { role: 'user', text: '今日もよろしく' },
    { role: 'character', text: 'ええ。こちらこそ。', choices: [] },
    { role: 'user', text: 'さっき何て言った？' },
  ]
  assert.deepEqual(prepareChatHistory(history), [
    { role: 'user', content: '今日もよろしく' },
    { role: 'assistant', content: 'ええ。こちらこそ。' },
    { role: 'user', content: 'さっき何て言った？' },
  ])
})

test('older messages with unknown origin are preserved and only the latest 20 are sent', () => {
  const history = Array.from({ length: 21 }, (_, i) => ({ role: 'user', text: `質問 ${i}` }))
  history.push({ role: 'character', text: 'ごめんね。今はまだ、自由にお返事する準備中なの。' })
  const result = prepareChatHistory(history)
  assert.equal(result.length, 20)
  assert.equal(result[0].content, '質問 2')
  assert.equal(result.at(-1).content, history.at(-1).text)
})

test('long assistant replies retain their conclusion in the next request', () => {
  const reply = 'あ'.repeat(3950) + '結論：借用は所有権を移さない。'
  const result = prepareChatHistory([{ role: 'character', text: reply }, { role: 'user', text: 'さっきの結論は？' }])
  assert.equal(result[0].content, reply)
  assert.ok(result[0].content.includes('結論'))
})

test('the message count limit does not leave an answer without its question', () => {
  const history = [{ role: 'user', text: '古い質問' }, { role: 'character', text: '古い回答' }]
  for (let i = 0; i < 9; i++) history.push({ role: 'user', text: `質問 ${i}` }, { role: 'character', text: `回答 ${i}` })
  history.push({ role: 'user', text: '最新の質問' })
  const result = prepareChatHistory(history)
  assert.equal(result[0].content, '質問 0')
  assert.equal(result.at(-1).content, '最新の質問')
  assert.ok(result.length <= limits.maxMessages)
})

test('byte trimming removes the oldest question together with its answer', () => {
  const history = []
  for (let i = 0; i < 6; i++) {
    history.push({ role: 'user', text: `質問${i}` + 'あ'.repeat(990) }, { role: 'character', text: `回答${i}` + 'あ'.repeat(2875) })
  }
  history.push({ role: 'user', text: '最後の質問' })
  const result = prepareChatHistory(history)
  assert.ok(result[0].content.startsWith('質問1'))
  assert.equal(result.at(-1).content, '最後の質問')
  assert.ok(new TextEncoder().encode(JSON.stringify(result)).length <= limits.maxHistoryBytes)
})

test('history respects the request byte budget by dropping complete oldest messages', () => {
  const history = Array.from({ length: 19 }, (_, i) => ({ role: 'character', text: `${i}:` + 'あ'.repeat(3900) }))
  history.push({ role: 'user', text: '最後の質問' })
  const result = prepareChatHistory(history)
  assert.ok(new TextEncoder().encode(JSON.stringify(result)).length <= limits.maxHistoryBytes)
  assert.ok(result.length < history.length)
  assert.equal(result.at(-1).content, '最後の質問')
  for (const message of result.slice(0, -1)) assert.ok(history.some((entry) => entry.text === message.content))
})

test('a byte-limited long conversation is accepted by the API with its latest reply intact', async () => {
  const history = []
  for (let i = 0; i < 9; i++) {
    history.push({ role: 'character', text: 'あ'.repeat(3900) }, { role: 'user', text: `質問 ${i}` })
  }
  const latestReply = 'あ'.repeat(3950) + '最後の結論'
  history.push({ role: 'character', text: latestReply }, { role: 'user', text: '結論は？' })
  const messages = prepareChatHistory(history)
  const payload = JSON.stringify({ characterId: 'rust', affinity: 35, messages })
  assert.ok(new TextEncoder().encode(payload).length < limits.maxRequestBytes)
  const req = {
    url: '/api/chat', method: 'POST', headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(payload) },
  }
  let response
  let sent
  const res = { writeHead(status) { this.status = status }, end(body) { response = { status: this.status, body: JSON.parse(body) } } }
  await characterChatMiddleware('test-key', async (_url, options) => {
    sent = JSON.parse(options.body)
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '結論よ。', affinityDelta: 0, choices: [] }) } }] }) }
  })(req, res, () => { throw new Error('unexpected route') })
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(sent.messages[1].content).conversation.at(-2).text, latestReply)
})
