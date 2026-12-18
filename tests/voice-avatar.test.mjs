import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ttsMiddleware } from '../server/tts.mjs'
import { characterChatMiddleware } from '../server/rust-chat.mjs'
import { voiceConfig } from '../server/chat-config.mjs'

async function callTts({ payload = { characterId: 'rust', text: 'こんにちは。', emotion: 'normal' }, origin = 'http://localhost:5173', host = 'localhost:5173', options = {}, request } = {}) {
  const calls = []
  let response
  const req = {
    url: '/api/tts', method: 'POST', headers: { origin, host, 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)) },
  }
  const res = {
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { response = { status: this.status, headers: this.headers, body } },
  }
  const fakeRequest = request ?? (async (url, init) => {
    calls.push({ url, init })
    if (String(url).includes('/audio_query')) return { ok: true, json: async () => ({ speedScale: 1, accent_phrases: [] }) }
    return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }
  })
  await ttsMiddleware({ request: fakeRequest, ...options })(req, res, () => { throw new Error('unexpected route') })
  return { ...response, calls }
}

test('local development reads lines with the AivisSpeech engine and the configured style', async () => {
  const result = await callTts({ payload: { characterId: 'rust', text: 'あなたの時間を借りてもいい？', emotion: 'shy' } })
  assert.equal(result.status, 200)
  assert.equal(result.headers['Content-Type'], 'audio/wav')
  assert.equal(result.calls.length, 2)
  const style = String(voiceConfig.rust.styles.shy.engineStyleId)
  assert.match(result.calls[0].url, /^http:\/\/127\.0\.0\.1:10101\/audio_query\?/)
  assert.equal(new URL(result.calls[0].url).searchParams.get('speaker'), style)
  assert.equal(new URL(result.calls[0].url).searchParams.get('text'), 'あなたの時間を借りてもいい？')
  assert.equal(new URL(result.calls[1].url).searchParams.get('speaker'), style)
})

test('with an Aivis Cloud API key the line goes to the cloud and the key stays on the server', async () => {
  const result = await callTts({ options: { cloudApiKey: 'aivis_secret', cloudModelUuid: 'model-uuid', deployment: 'vercel' }, origin: 'https://gikano.example', host: 'gikano.example' })
  assert.equal(result.status, 200)
  assert.equal(result.headers['Content-Type'], 'audio/mpeg')
  assert.equal(result.calls.length, 1)
  assert.equal(result.calls[0].url, 'https://api.aivis-project.com/v1/tts/synthesize')
  assert.equal(result.calls[0].init.headers.Authorization, 'Bearer aivis_secret')
  const body = JSON.parse(result.calls[0].init.body)
  assert.equal(body.model_uuid, voiceConfig.rust.cloudModelUuid)
  assert.equal(body.text, 'こんにちは。')
  assert.equal(body.output_format, 'mp3')
  assert.ok(!String(result.body).includes('aivis_secret'))
})

test('the voice route rejects other sites, unknown characters, empty lines and missing settings', async () => {
  assert.equal((await callTts({ origin: 'http://evil.example' })).status, 403)
  assert.equal((await callTts({ payload: { characterId: 'cobol', text: 'こんにちは' } })).status, 404)
  assert.equal((await callTts({ payload: { characterId: 'rust', text: '   ' } })).status, 400)
  assert.equal((await callTts({ payload: { characterId: 'rust', text: 'あ'.repeat(1001) } })).status, 413)
  const deployed = await callTts({ options: { deployment: 'vercel' }, origin: 'https://gikano.example', host: 'gikano.example' })
  assert.equal(deployed.status, 503)
  assert.match(JSON.parse(deployed.body).error, /AIVIS_API_KEY/)
})

test('each character speaks with her own model in voice-config.json, even when AIVIS_MODEL_UUID is set', async () => {
  const result = await callTts({ options: { cloudApiKey: 'k', cloudModelUuid: 'fallback-model' } })
  assert.equal(result.status, 200)
  assert.equal(JSON.parse(result.calls[0].init.body).model_uuid, voiceConfig.rust.cloudModelUuid)
  assert.equal(voiceConfig.rust.cloudModelUuid, '7fc08a41-b64d-456d-8b22-8e1284674775')
})

test('JavaScript speaks with 大日椛_T2 through the cloud, with a style for each mood', async () => {
  assert.equal(voiceConfig.javascript.cloudModelUuid, 'fb04b883-13cb-40ef-b0ea-fad060a408e8')
  for (const [emotion, style] of [['happy', 'Positive'], ['sad', 'Negative'], ['normal', 'ノーマル']]) {
    const result = await callTts({ payload: { characterId: 'javascript', text: 'やっほー！', emotion }, options: { cloudApiKey: 'k' } })
    assert.equal(result.status, 200)
    const body = JSON.parse(result.calls[0].init.body)
    assert.equal(body.model_uuid, voiceConfig.javascript.cloudModelUuid)
    assert.equal(body.style_name, style)
    assert.equal(body.speaking_rate, voiceConfig.javascript.speakingRate)
  }
  // Without a cloud key there is no local engine style for her yet, so it explains what to set.
  const local = await callTts({ payload: { characterId: 'javascript', text: 'やっほー！' } })
  assert.equal(local.status, 503)
  assert.match(JSON.parse(local.body).error, /AIVIS_API_KEY/)
  assert.equal(local.calls.length, 0)
})

test('voice errors explain what to check', async () => {
  const offline = await callTts({ request: async () => { throw new TypeError('fetch failed') } })
  assert.equal(offline.status, 503)
  assert.match(JSON.parse(offline.body).error, /AivisSpeech を起動/)
  const unauthorized = await callTts({ options: { cloudApiKey: 'k', cloudModelUuid: 'm' }, request: async () => ({ ok: false, status: 401 }) })
  assert.equal(unauthorized.status, 502)
  assert.match(JSON.parse(unauthorized.body).error, /API キー/)
})

async function chat(output) {
  let response
  const req = {
    url: '/api/chat', method: 'POST', headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ characterId: 'rust', messages: [{ role: 'user', content: '褒めてあげる' }] })) },
  }
  const res = { writeHead(status, headers) { this.status = status; this.headers = headers }, end(body) { response = { status: this.status, body: JSON.parse(body) } } }
  let prompt = ''
  await characterChatMiddleware('test-key', async (_url, init) => {
    prompt = JSON.parse(init.body).messages[0].content
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(output) } }] }) }
  })(req, res, () => { throw new Error('unexpected route') })
  return { ...response, prompt }
}

test('chat replies pass through known gestures and voice emotions, and drop unknown ones', async () => {
  const known = await chat({ text: 'べ、別に嬉しくなんか……', affinityDelta: 3, choices: [], gesture: 'shy', emotion: 'shy' })
  assert.deepEqual(known.body, { text: 'べ、別に嬉しくなんか……', affinityDelta: 3, choices: [], gesture: 'shy', emotion: 'shy' })
  assert.match(known.prompt, /gesture/)
  assert.match(known.prompt, /emotion/)
  const unknown = await chat({ text: 'そう。', affinityDelta: 0, choices: [], gesture: 'dance', emotion: 'angry' })
  assert.deepEqual(unknown.body, { text: 'そう。', affinityDelta: 0, choices: [] })
})

test('a special facial expression is independent of the voice and unknown expressions fall back', async () => {
  const reply = { text: 'えっへん。', affinityDelta: 1, choices: [], emotion: 'happy' }
  const result = await chat({ ...reply, expression: 'proud' })
  assert.deepEqual(result.body, { ...reply, expression: 'proud' })
  for (const expression of ['auto', 'unknown']) assert.deepEqual((await chat({ ...reply, expression })).body, reply)
})

test('replies pick a motion from the AI gesture, or from the text and the affinity change', async () => {
  const { createServer } = await import('vite')
  const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  try {
    const { planReply } = await vite.ssrLoadModule('/src/avatar/gestures.ts')
    assert.deepEqual(planReply({ text: '照れるじゃない。', gesture: 'shy', emotion: 'shy', affinityDelta: 4 }), { main: 'Shy', after: null, emotion: 'shy' })
    assert.deepEqual(planReply({ text: 'ねえ、あなたはどう思う？', affinityDelta: 0 }), { main: 'Ask', after: null, emotion: 'normal' })
    assert.deepEqual(planReply({ text: 'ありがとう。', gesture: 'talk', affinityDelta: 6 }), { main: null, after: 'Happy', emotion: 'happy' })
    assert.deepEqual(planReply({ text: 'そう。', affinityDelta: -2 }), { main: null, after: 'Pout', emotion: 'sulky' })
    assert.deepEqual(planReply({ text: 'そう。', gesture: 'unknown', emotion: 'unknown', affinityDelta: -4 }), { main: null, after: 'Sad', emotion: 'sad' })
  } finally { await vite.close() }
})

test('backticks in messages become code and are not read aloud', async () => {
  const { createServer } = await import('vite')
  const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  try {
    const { tokenizeMessage, speakableText } = await vite.ssrLoadModule('/src/MessageText.tsx')
    const text = 'まずは `cargo new` で作って、`let` で束縛するの。'
    assert.deepEqual(tokenizeMessage(text).map(({ kind, content }) => [kind, content]), [
      ['text', 'まずは '], ['code', 'cargo new'], ['text', ' で作って、'], ['code', 'let'], ['text', ' で束縛するの。'],
    ])
    for (const token of tokenizeMessage(text)) assert.equal(text.slice(token.start, token.start + token.content.length), token.content)
    assert.equal(speakableText(text), 'まずは cargo new で作って、let で束縛するの。')
    const block = 'こう書くの。\n```rust\nfn main() {\n    println!("hi");\n}\n```\nどう？'
    const tokens = tokenizeMessage(block)
    assert.deepEqual(tokens.map((token) => token.kind), ['text', 'block', 'text'])
    assert.equal(tokens[1].content, 'fn main() {\n    println!("hi");\n}')
    assert.equal(block.slice(tokens[1].start, tokens[1].start + tokens[1].content.length), tokens[1].content)
    assert.deepEqual(tokenizeMessage('閉じない `バッククォート').map((token) => token.kind), ['text'])
  } finally { await vite.close() }
})

test('C speaks with 鰻川叶恵_T3 through the cloud, in its only style', async () => {
  assert.equal(voiceConfig.c.cloudModelUuid, '33090ea6-7696-491b-afb9-86fdbc4c2e51')
  for (const emotion of ['normal', 'happy', 'sulky']) {
    const result = await callTts({ payload: { characterId: 'c', text: '……来たのね。', emotion }, options: { cloudApiKey: 'k' } })
    assert.equal(result.status, 200)
    const body = JSON.parse(result.calls[0].init.body)
    assert.equal(body.model_uuid, voiceConfig.c.cloudModelUuid)
    assert.equal(body.style_name, 'ノーマル')
    assert.equal(body.speaking_rate, 0.95)
  }
})

test('Assembly speaks with Lida and changes the style with her mood', async () => {
  assert.equal(voiceConfig.assembly.cloudModelUuid, '446d2053-14ca-4b68-897c-380faf555b59')
  assert.match(voiceConfig.assembly.credit, /リダ/)
  for (const [emotion, style] of [['normal', 'クール'], ['happy', 'キュート'], ['sad', '悲しみ'], ['surprised', '元気']]) {
    const result = await callTts({ payload: { characterId: 'assembly', text: '……あなたの心は、どこ？', emotion }, options: { cloudApiKey: 'k' } })
    assert.equal(result.status, 200)
    const body = JSON.parse(result.calls[0].init.body)
    assert.equal(body.model_uuid, voiceConfig.assembly.cloudModelUuid)
    assert.equal(body.style_name, style)
  }
})

test('voices added while the server is running are used without a restart', async () => {
  const { readFile, writeFile } = await import('node:fs/promises')
  const file = new URL('../shared/voice-config.json', import.meta.url)
  const original = await readFile(file, 'utf8')
  try {
    const voices = JSON.parse(original)
    voices.cobol = { cloudModelUuid: 'new-model', speakingRate: 1, styles: { normal: { engineStyleId: null, cloudStyleName: null } } }
    await writeFile(file, JSON.stringify(voices))
    const result = await callTts({ payload: { characterId: 'cobol', text: 'こんにちは' }, options: { cloudApiKey: 'k' } })
    assert.equal(result.status, 200)
    assert.equal(JSON.parse(result.calls[0].init.body).model_uuid, 'new-model')
  } finally {
    await writeFile(file, original)
  }
})
