import assert from 'node:assert/strict'
import { after, beforeEach, afterEach, test } from 'node:test'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { characterChatMiddleware } from '../server/rust-chat.mjs'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator })
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.localStorage = dom.window.localStorage
globalThis.IS_REACT_ACT_ENVIRONMENT = true
dom.window.HTMLElement.prototype.scrollIntoView = () => {}
dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })

const React = (await import('react')).default
const { render, screen, fireEvent, waitFor, cleanup, act } = await import('@testing-library/react')
const vite = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, ws: false }, appType: 'custom' })
const { default: App } = await vite.ssrLoadModule('/src/App.tsx')

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); delete globalThis.fetch })
after(async () => { await vite.close(); dom.window.close() })

function submit(text) {
  fireEvent.change(screen.getByRole('textbox', { name: 'メッセージ' }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: '送信' }))
}

function response(text, affinityDelta = 0, choices = []) {
  return { ok: true, headers: new Headers({ 'X-Conversation-Validated': '1', 'X-Conversation-Redacted': 'none' }), json: async () => ({ text, affinityDelta, choices }) }
}

function renderApp() {
  return render(React.createElement(React.StrictMode, null, React.createElement(App)))
}

test('returning from the full-body view restores the draft and the open conversation log', () => {
  renderApp()
  const textbox = screen.getByRole('textbox', { name: 'メッセージ' })
  fireEvent.change(textbox, { target: { value: '書きかけ' } })
  fireEvent.click(screen.getByRole('button', { name: 'ログ' }))
  fireEvent.click(screen.getByRole('button', { name: '全身を見る' }))
  assert.equal(screen.queryByRole('textbox', { name: 'メッセージ' }), null)
  fireEvent.click(screen.getByRole('button', { name: '会話に戻る' }))
  assert.equal(screen.getByRole('textbox', { name: 'メッセージ' }).value, '書きかけ')
  assert.ok(screen.getByRole('button', { name: 'ログを閉じる' }))
})

test('new replies reveal gradually for Rust and JavaScript, including a choice reply', async () => {
  const originalMatchMedia = window.matchMedia
  const originalSetTimeout = window.setTimeout
  const originalClearTimeout = window.clearTimeout
  let nextTick
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.setTimeout = (callback) => { nextTick = callback; return 1 }
  window.clearTimeout = () => {}
  try {
    for (const [id, source] of [['rust', 'draft'], ['javascript', 'draft'], ['javascript', 'choice']]) {
      localStorage.clear()
      localStorage.setItem('gikano.character.v1', id)
      globalThis.fetch = async () => response('もちろん、一緒に試してみよう。', 0, ['続けよう'])
      const view = renderApp()
      await act(async () => {
        if (source === 'choice') fireEvent.click(screen.getByRole('button', { name: /JavaScriptで何ができるの？/ }))
        else submit('一緒に試してみたい')
      })
      const message = view.container.querySelector('.message--character p.is-revealing')
      assert.ok(message, `${id} ${source} should be revealing`)
      assert.equal(message.firstChild.textContent, 'も')
      assert.equal(message.querySelector('.reveal-remaining')?.textContent, 'ちろん、一緒に試してみよう。')
      assert.equal(screen.queryByRole('button', { name: /続けよう/ }), null)
      await act(async () => { nextTick() })
      assert.equal(message.firstChild.textContent, 'もち')
      fireEvent.click(screen.getByRole('button', { name: 'すべて表示' }))
      assert.ok(screen.getByRole('button', { name: /続けよう/ }))
      cleanup()
    }
  } finally {
    window.matchMedia = originalMatchMedia
    window.setTimeout = originalSetTimeout
    window.clearTimeout = originalClearTimeout
  }
})

test('sending a message renders the reply and persists conversation and affinity', async () => {
  let sent
  globalThis.fetch = async (_url, options) => { sent = JSON.parse(options.body); return response('借用なら任せて。', 3, ['続きは？']) }
  renderApp()
  submit('借用って何？')
  await screen.findByText('借用なら任せて。')
  assert.equal(sent.characterId, 'rust')
  assert.equal(sent.messages.at(-1).content, '借用って何？')
  assert.ok(screen.getByRole('button', { name: /続きは？/ }))
  await waitFor(() => assert.equal(JSON.parse(localStorage.getItem('gikano.affinities.v1')).rust, 38))
  assert.equal(JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.at(-1).text, '借用なら任せて。')
})

test('a message reaches the shared API and its validated reply appears on screen', async () => {
  let providerConversation
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/chat')
    const req = {
      url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': options.headers['Content-Type'] },
      async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) },
    }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    const provider = async (_providerUrl, providerOptions) => {
      providerConversation = JSON.parse(JSON.parse(providerOptions.body).messages[1].content).conversation
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '所有権の話ね。', affinityDelta: 2, choices: [] }) } }] }) }
    }
    await characterChatMiddleware('test-key', provider)(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit('所有権を教えて')
  await screen.findByText('所有権の話ね。')
  assert.equal(providerConversation.at(-1).text, '所有権を教えて')
  assert.equal(screen.getByRole('meter', { name: 'Rustへの好感度' }).getAttribute('aria-valuenow'), '37')
})

test('a failed message can be retried without duplicating it', async () => {
  let calls = 0
  globalThis.fetch = async () => { calls++; if (calls === 1) throw new Error('通信失敗'); return response('もう一度ありがとう。') }
  renderApp()
  submit('もう一度話そう')
  fireEvent.click(await screen.findByRole('button', { name: 'もう一度送信' }))
  await screen.findByText('もう一度ありがとう。')
  assert.equal(calls, 2)
  assert.equal(screen.getAllByText('もう一度話そう').length, 1)
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes('もう一度話そう')))
})

test('an API key is never saved while awaiting validation and is removed on rejection', async () => {
  const key = 'test-secret-key-123456789'
  let finish
  let providerCalled = false
  globalThis.fetch = (url, options) => new Promise((resolve) => {
    finish = async () => {
      const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
      let status, fields, body
      const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
      await characterChatMiddleware(key, async () => { providerCalled = true; throw new Error('unexpected provider call') })(req, res, () => { throw new Error('unexpected route') })
      resolve({ ok: status === 200, headers: new Headers(fields), json: async () => body })
    }
  })
  renderApp()
  submit(key)
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false)
  await act(async () => finish())
  assert.ok(screen.getByText(/APIキーは会話に入力せず/))
  assert.equal(screen.queryByText(key), null)
  assert.equal(providerCalled, false)
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false)
  assert.equal(screen.queryByRole('button', { name: 'もう一度送信' }), null)
})

test('unvalidated network failures stay retryable in memory but are not persisted', async () => {
  const text = '未確認の発言'
  globalThis.fetch = async () => { throw new Error('通信失敗') }
  renderApp()
  submit(text)
  await screen.findByRole('button', { name: 'もう一度送信' })
  assert.ok(screen.getByText('この発言は再読み込みすると消えます。'))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(text), false)
})

test('an overlong legacy retry is never sent or marked validated', async () => {
  const key = 'test-secret-key-123456789'
  const oldText = 'あ'.repeat(1000) + key
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'こんにちは' }, { role: 'user', text: oldText, validated: true }] }))
  let calls = 0
  globalThis.fetch = async () => { calls++; return response('返事') }
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'もう一度送信' }))
  assert.ok(await screen.findByText(/発言が長すぎます/))
  await waitFor(() => assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false))
  assert.equal(calls, 0)
  assert.ok(screen.getByText('この発言は再読み込みすると消えます。'))
})

test('a legacy retry exactly at the API limit can still be validated and saved', async () => {
  const text = 'あ'.repeat(1000)
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'こんにちは' }, { role: 'user', text }] }))
  let sent
  globalThis.fetch = async (_url, options) => { sent = JSON.parse(options.body); return response('確認できたわ。') }
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'もう一度送信' }))
  await screen.findByText('確認できたわ。')
  assert.equal(sent.messages.at(-1).content, text)
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes(text)))
})

test('another character can see and return to unsaved conversation', async () => {
  globalThis.fetch = async () => { throw new Error('通信失敗') }
  renderApp()
  submit('Rustの未保存発言')
  await screen.findByText('この発言は再読み込みすると消えます。')
  fireEvent.click(screen.getByRole('button', { name: /相手を選ぶ/ }))
  fireEvent.click(screen.getByRole('button', { name: /JavaScript/ }))
  fireEvent.click(screen.getByRole('button', { name: /紹介を見る/ }))
  fireEvent.click(screen.getByRole('button', { name: /この子と話す/ }))
  assert.ok(screen.getByText(/Rustに未保存の発言があります/))
  fireEvent.click(screen.getByRole('button', { name: '会話を確認' }))
  assert.ok(screen.getByText('Rustの未保存発言'))
  assert.ok(screen.getByText('この発言は再読み込みすると消えます。'))
})

test('a later validated request preserves an earlier unsaved message', async () => {
  let calls = 0
  globalThis.fetch = async (url, options) => {
    if (++calls === 1) throw new Error('通信失敗')
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    await characterChatMiddleware('test-secret-key-123456789', async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '二つ目への返事', affinityDelta: 0, choices: [] }) } }] }) }))(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit('最初の発言')
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('次の発言')
  await screen.findByText('二つ目への返事')
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes('最初の発言')))
  assert.equal(screen.queryByText(/未確認の発言は再読み込みすると消えます/), null)
})

test('an earlier unsaved API key is redacted rather than saved by a later request', async () => {
  const key = 'test-secret-key-123456789'
  let calls = 0
  let forwarded
  globalThis.fetch = async (url, options) => {
    if (++calls === 1) throw new Error('通信失敗')
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    const provider = async (_url, request) => {
      forwarded = request.body
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '続けましょう。', affinityDelta: 0, choices: [] }) } }] }) }
    }
    await characterChatMiddleware(key, provider)(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit(key)
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('次の発言')
  await screen.findByText('続けましょう。')
  await waitFor(() => assert.ok(screen.getByText('（秘密情報を含むため非表示にしました）')))
  assert.equal(screen.queryByText(key), null)
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false)
  assert.equal(forwarded.includes(key), false)
})

test('a previously saved key is removed when its history entry is sent for validation', async () => {
  const key = 'test-secret-key-123456789'
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'こんにちは' }, { role: 'user', text: key }, { role: 'character', text: '前の返事' }] }))
  globalThis.fetch = async (url, options) => {
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    await characterChatMiddleware(key, async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '新しい返事', affinityDelta: 0, choices: [] }) } }] }) }))(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit('新しい発言')
  await screen.findByText('新しい返事')
  await waitFor(() => assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false))
  assert.ok(screen.getByText('（秘密情報を含むため非表示にしました）'))
})

test('an earlier unsaved message stays clearly marked when history validation is unavailable', async () => {
  let calls = 0
  globalThis.fetch = async () => {
    if (++calls === 1) throw new Error('通信失敗')
    return { ok: true, headers: new Headers({ 'X-Conversation-Validated': '1' }), json: async () => ({ text: '次の返事', affinityDelta: 0, choices: [] }) }
  }
  renderApp()
  submit('まだ未確認の発言')
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('別の発言')
  await screen.findByText('次の返事')
  assert.ok(screen.getByText(/未確認の発言は再読み込みすると消えます/))
  assert.ok(screen.getByText('未保存'))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes('まだ未確認の発言'), false)
})

test('an invalid redaction header never marks an earlier unverified input safe', async () => {
  let calls = 0
  globalThis.fetch = async () => {
    if (++calls === 1) throw new Error('通信失敗')
    return { ok: true, headers: new Headers({ 'X-Conversation-Validated': '1', 'X-Conversation-Redacted': '0,999' }), json: async () => ({ text: '次の返事', affinityDelta: 0, choices: [] }) }
  }
  renderApp()
  submit('以前の未確認発言')
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('別の発言')
  await screen.findByText('次の返事')
  assert.ok(screen.getByText(/未確認の発言は再読み込みすると消えます/))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes('以前の未確認発言'), false)
})

test('a truncated earlier input is not saved merely because its transmitted prefix was checked', async () => {
  const key = 'test-secret-key-123456789'
  const longInput = 'あ'.repeat(1000) + key
  let forwarded
  globalThis.fetch = async (url, options) => {
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    const provider = async (_url, request) => {
      forwarded = request.body
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '次の返事', affinityDelta: 0, choices: [] }) } }] }) }
    }
    await characterChatMiddleware(key, provider)(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit(longInput)
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('別の発言')
  await screen.findByText('次の返事')
  assert.ok(screen.getByText(/未確認の発言は再読み込みすると消えます/))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(key), false)
  assert.equal(forwarded.includes(key), false)
})

test('validation maps a trimmed request back to the correct conversation message', async () => {
  const earlier = Array.from({ length: 24 }, (_, index) => ({ role: index % 2 ? 'character' : 'user', text: `古い会話${index}` }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: earlier }))
  let calls = 0
  globalThis.fetch = async (url, options) => {
    if (++calls === 1) throw new Error('通信失敗')
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    await characterChatMiddleware('test-secret-key-123456789', async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '確認した返事', affinityDelta: 0, choices: [] }) } }] }) }))(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit('途中で失敗した発言')
  await screen.findByRole('button', { name: 'もう一度送信' })
  submit('新しい発言')
  await screen.findByText('確認した返事')
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes('途中で失敗した発言')))
  assert.equal(screen.queryByText(/未確認の発言は再読み込みすると消えます/), null)
})

test('unverified messages outside the history limit remain marked and unsaved', async () => {
  let calls = 0
  globalThis.fetch = async () => {
    if (++calls <= 21) throw new Error('通信失敗')
    return response('最後の返事')
  }
  renderApp()
  for (let index = 0; index < 21; index++) {
    submit(`未確認${index}`)
    await screen.findByRole('button', { name: 'もう一度送信' })
  }
  submit('最後の発言')
  await screen.findByText('最後の返事')
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes('未確認20')))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes('未確認0'), false)
  assert.ok(screen.getByText(/未確認の発言は再読み込みすると消えます/))
})

test('a success response without the validation header does not persist the input', async () => {
  const text = '確認できない発言'
  globalThis.fetch = async () => ({ ok: true, headers: new Headers(), json: async () => ({ text: '未確認の返事', affinityDelta: 0 }) })
  renderApp()
  submit(text)
  assert.ok(await screen.findByText(/発言の確認ができませんでした/))
  assert.ok(screen.getByRole('button', { name: 'もう一度送信' }))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes(text), false)
  assert.equal(screen.queryByText('未確認の返事'), null)
})

test('a server-validated provider failure stays available for retry after reload', async () => {
  const text = '検証済みの発言'
  globalThis.fetch = async (url, options) => {
    const req = { url, method: options.method, headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from(options.body) } }
    let status, fields, body
    const res = { writeHead(value, headers) { status = value; fields = headers }, end(value) { body = JSON.parse(value) } }
    await characterChatMiddleware('test-secret-key-123456789', async () => ({ ok: false, status: 429 }))(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, headers: new Headers(fields), json: async () => body }
  }
  renderApp()
  submit(text)
  await screen.findByRole('button', { name: 'もう一度送信' })
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes(text)))
  assert.equal(screen.queryByText('この発言は再読み込みすると消えます。'), null)
  cleanup()
  renderApp()
  assert.ok(screen.getByText(text))
  assert.ok(screen.getByRole('button', { name: 'もう一度送信' }))
  globalThis.fetch = () => new Promise(() => {})
  fireEvent.click(screen.getByRole('button', { name: 'もう一度送信' }))
  assert.ok(localStorage.getItem('gikano.conversations.v1').includes(text))
})

test('storage failure is reported while the conversation remains usable', async () => {
  const original = dom.window.Storage.prototype.setItem
  dom.window.Storage.prototype.setItem = () => { throw new dom.window.DOMException('full', 'QuotaExceededError') }
  try {
    globalThis.fetch = async () => response('会話は続けられるわ。')
    renderApp()
    assert.ok(await screen.findByRole('alert'))
    submit('こんにちは')
    assert.ok(await screen.findByText('会話は続けられるわ。'))
    assert.equal(localStorage.getItem('gikano.conversations.v1'), null)
  } finally {
    dom.window.Storage.prototype.setItem = original
  }
})

test('storage retry clears recovered errors without persisting unverified inputs', async () => {
  const original = dom.window.Storage.prototype.setItem
  let fail = true
  let finish
  dom.window.Storage.prototype.setItem = function (...args) {
    if (fail) throw new dom.window.DOMException('full', 'QuotaExceededError')
    return original.apply(this, args)
  }
  try {
    globalThis.fetch = () => new Promise((resolve) => { finish = resolve })
    renderApp()
    assert.ok(await screen.findByRole('alert'))
    submit('未確認の発言')
    fail = false
    fireEvent.click(screen.getByRole('button', { name: '保存を再試行' }))
    await waitFor(() => assert.equal(screen.queryByRole('alert'), null))
    assert.equal(localStorage.getItem('gikano.conversations.v1').includes('未確認の発言'), false)
    await act(async () => finish(response('返事です')))
    await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1').includes('未確認の発言')))
  } finally {
    dom.window.Storage.prototype.setItem = original
  }
})

test('retrying only a failed preference write preserves another tab’s newer conversation', async () => {
  renderApp()
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1')))
  const original = dom.window.Storage.prototype.setItem
  dom.window.Storage.prototype.setItem = function (key, value) {
    if (key === 'gikano.preferences.v1') throw new dom.window.DOMException('full', 'QuotaExceededError')
    return original.call(this, key, value)
  }
  try {
    fireEvent.click(screen.getAllByRole('button', { name: '設定' })[0])
    fireEvent.click(screen.getByRole('button', { name: '大きく' }))
    await screen.findByRole('alert')
    const other = JSON.parse(localStorage.getItem('gikano.conversations.v1'))
    other.rust.push({ role: 'character', text: '別タブの最新会話' })
    localStorage.setItem('gikano.conversations.v1', JSON.stringify(other))
    dom.window.Storage.prototype.setItem = original
    fireEvent.click(screen.getByRole('button', { name: '保存を再試行' }))
    await waitFor(() => assert.equal(screen.queryByRole('alert'), null))
    assert.ok(localStorage.getItem('gikano.conversations.v1').includes('別タブの最新会話'))
  } finally {
    dom.window.Storage.prototype.setItem = original
  }
})

test('a later save detects another tab’s change instead of overwriting it', async () => {
  globalThis.fetch = async () => response('このタブの返事')
  renderApp()
  await waitFor(() => assert.ok(localStorage.getItem('gikano.conversations.v1')))
  const other = JSON.parse(localStorage.getItem('gikano.conversations.v1'))
  other.rust.push({ role: 'character', text: '別タブの最新会話' })
  localStorage.setItem('gikano.conversations.v1', JSON.stringify(other))
  submit('このタブの発言')
  assert.ok(await screen.findByText('このタブの返事'))
  assert.ok(await screen.findByText(/保存内容が変更されたか確認できないため/))
  fireEvent.click(screen.getByRole('button', { name: '保存を再試行' }))
  assert.ok(localStorage.getItem('gikano.conversations.v1').includes('別タブの最新会話'))
  assert.equal(localStorage.getItem('gikano.conversations.v1').includes('このタブの発言'), false)
})

test('affinity changes in another tab are preserved when a reply arrives', async () => {
  globalThis.fetch = async () => response('このタブの返事', 3)
  renderApp()
  await waitFor(() => assert.ok(localStorage.getItem('gikano.affinities.v1')))
  const other = JSON.parse(localStorage.getItem('gikano.affinities.v1'))
  other.rust = 55
  localStorage.setItem('gikano.affinities.v1', JSON.stringify(other))
  submit('こんにちは')
  await screen.findByText('このタブの返事')
  assert.ok(await screen.findByText(/保存内容が変更されたか確認できないため/))
  assert.equal(JSON.parse(localStorage.getItem('gikano.affinities.v1')).rust, 55)
})

test('data unavailable at startup is not overwritten when storage recovers', async () => {
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: '元の会話' }] }))
  const original = dom.window.Storage.prototype.getItem
  dom.window.Storage.prototype.getItem = () => { throw new dom.window.DOMException('blocked', 'SecurityError') }
  try {
    renderApp()
    assert.ok(await screen.findByRole('alert'))
    dom.window.Storage.prototype.getItem = original
    fireEvent.click(screen.getByRole('button', { name: '保存を再試行' }))
    assert.ok(await screen.findByText(/保存内容が変更されたか確認できないため/))
    assert.ok(localStorage.getItem('gikano.conversations.v1').includes('元の会話'))
  } finally {
    dom.window.Storage.prototype.getItem = original
  }
})

test('a background response stays with its character after switching', async () => {
  let finish
  globalThis.fetch = () => new Promise((resolve) => { finish = resolve })
  renderApp()
  submit('Rustへの質問')
  fireEvent.click(screen.getByRole('button', { name: /相手を選ぶ/ }))
  fireEvent.click(screen.getByRole('button', { name: /JavaScript/ }))
  fireEvent.click(screen.getByRole('button', { name: /紹介を見る/ }))
  fireEvent.click(screen.getByRole('button', { name: /この子と話す/ }))
  await act(async () => finish(response('Rustからの返事', 2)))
  assert.equal(screen.queryByText('Rustからの返事'), null)
  fireEvent.click(screen.getByRole('button', { name: /相手を選ぶ/ }))
  fireEvent.click(screen.getByRole('button', { name: /Rust/ }))
  fireEvent.click(screen.getByRole('button', { name: /紹介を見る/ }))
  fireEvent.click(screen.getByRole('button', { name: /この子と話す/ }))
  assert.ok(screen.getByText('Rustからの返事'))
  assert.equal(screen.getByRole('meter', { name: 'Rustへの好感度' }).getAttribute('aria-valuenow'), '37')
})

test('existing Rust affinity and saved conversations are restored', async () => {
  localStorage.setItem('gikano.rust-affinity.v1', '54')
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: '以前の会話' }] }))
  renderApp()
  assert.ok(screen.getByText('以前の会話'))
  assert.equal(screen.getByRole('meter', { name: 'Rustへの好感度' }).getAttribute('aria-valuenow'), '54')
  await waitFor(() => assert.equal(JSON.parse(localStorage.getItem('gikano.affinities.v1')).rust, 54))
})

test('reaching an affinity milestone plays its memory once and keeps it on the profile', async () => {
  const milestones = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../shared/affinity-milestones.json', import.meta.url), 'utf8'))
  const first = milestones.rust[0]
  localStorage.setItem('gikano.affinities.v1', JSON.stringify({ rust: first.at - 2, javascript: 35, c: 35, assembly: 35 }))
  globalThis.fetch = async () => response('ありがとう。', 4)
  renderApp()
  assert.ok(screen.getByText(/次の思い出まで/))
  await act(async () => { submit('いつもありがとう') })
  await screen.findByText(first.line, {}, { timeout: 3000 })
  assert.ok(screen.getAllByText(new RegExp(`思い出「${first.title}」`)).length > 0)
  assert.deepEqual(JSON.parse(localStorage.getItem('gikano.memories.v1')).rust, [first.at])
  await waitFor(() => assert.equal(JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.at(-1).event, first.title))
  const saved = JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust
  assert.equal(saved.filter((message) => message.event === first.title).length, 1)

  // The profile lists it as unlocked and the rest as locked.
  fireEvent.click(screen.getAllByRole('button', { name: /キャラ/ })[0])
  fireEvent.click(screen.getByRole('button', { name: /紹介を見る/ }))
  assert.ok(screen.getByText(`「${first.title}」`))
  assert.ok(screen.getByText(new RegExp(`好感度 ${milestones.rust[1].at} で解放`)))
})

test('memories already reached before this version unlock quietly without a scene', async () => {
  const milestones = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../shared/affinity-milestones.json', import.meta.url), 'utf8'))
  localStorage.setItem('gikano.affinities.v1', JSON.stringify({ rust: 62, javascript: 35, c: 35, assembly: 35 }))
  renderApp()
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)) })
  assert.deepEqual(JSON.parse(localStorage.getItem('gikano.memories.v1')).rust, [40, 60])
  assert.equal(screen.queryByText(milestones.rust[0].line), null)
  assert.ok(screen.getByText(/次の思い出まで/))
})

function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

test('a quiz asks from the question bank without calling the API and rewards a correct answer', async () => {
  const originalRandom = Math.random
  Math.random = () => 0
  let calls = 0
  globalThis.fetch = async () => { calls += 1; return response('使われない返事') }
  try {
    renderApp()
    const meter = screen.getByRole('meter', { name: 'Rustへの好感度' })
    assert.equal(meter.getAttribute('aria-valuenow'), '35')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'クイズ' })) })
    assert.ok(screen.getAllByText(/あとから値を変えたいとき/).length > 0)
    assert.ok(screen.getByText(/正解で好感度 \+2（今日あと 3 回）/))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'mut' })) })
    assert.ok(screen.getAllByText(/正解よ。/).length > 0)
    assert.ok(screen.getByText('◎ 正解'))
    assert.equal(meter.getAttribute('aria-valuenow'), '37')
    const progress = JSON.parse(localStorage.getItem('gikano.quiz.v1')).rust
    assert.deepEqual(progress.solved, ['rust-mut'])
    assert.equal(progress.rewarded, 1)
    assert.equal(progress.day, localDay())

    // The next question is a different one; a wrong answer explains and keeps affinity.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'クイズ' })) })
    assert.ok(screen.getAllByText(/のあとで/).length > 0)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /同じ値を共有する/ })) })
    assert.ok(screen.getAllByText(/正解は「コンパイルエラーになる」/).length > 0)
    assert.ok(screen.getByText('△ おしい'))
    assert.equal(meter.getAttribute('aria-valuenow'), '37')
    assert.equal(calls, 0)
    const saved = JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust
    assert.equal(saved.filter((message) => message.quiz).length, 2)
    assert.equal(saved.at(-1).quizResult, 'wrong')
  } finally {
    Math.random = originalRandom
  }
})

test('quiz rewards stop after three a day but practice continues', async () => {
  const originalRandom = Math.random
  Math.random = () => 0
  localStorage.setItem('gikano.quiz.v1', JSON.stringify({ rust: { solved: [], day: localDay(), rewarded: 3, streak: 0 } }))
  try {
    renderApp()
    const meter = screen.getByRole('meter', { name: 'Rustへの好感度' })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'クイズ' })) })
    assert.ok(screen.getByText(/今日の好感度ボーナスは終わり/))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'mut' })) })
    assert.ok(screen.getByText('◎ 正解'))
    assert.equal(meter.getAttribute('aria-valuenow'), '35')
  } finally {
    Math.random = originalRandom
  }
})

test('during a quiz only the answers are offered, not the usual reply choices', async () => {
  const originalRandom = Math.random
  Math.random = () => 0
  try {
    renderApp()
    assert.ok(screen.getByLabelText('返事の選択肢'))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'クイズ' })) })
    assert.equal(screen.queryByLabelText('返事の選択肢'), null)
    assert.ok(screen.getByLabelText('クイズの答え'))
  } finally {
    Math.random = originalRandom
  }
})

test('a find-the-bug quiz is answered by tapping a line of code', async () => {
  const originalRandom = Math.random
  Math.random = () => 0
  // Every multiple-choice question is solved, so the first find-the-bug question comes next.
  localStorage.setItem('gikano.quiz.v1', JSON.stringify({ rust: { solved: ['rust-mut', 'rust-move', 'rust-shared-borrow', 'rust-result', 'rust-borrow-push'], day: '', rewarded: 0, streak: 0 } }))
  try {
    renderApp()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'クイズ' })) })
    assert.ok(screen.getAllByText(/コンパイルエラーになるのはどの行/).length > 0)
    assert.ok(screen.getByText(/あやしい行をタップ/))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^3 行目/ })) })
    assert.ok(screen.getByText('◎ 正解'))
    const saved = JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust
    assert.match(saved.at(-2).text, /^3 行目: `println!/)
    assert.match(saved.at(-1).text, /← ここ/)
    assert.deepEqual(JSON.parse(localStorage.getItem('gikano.quiz.v1')).rust.solved.at(-1), 'rust-spot-move')
  } finally {
    Math.random = originalRandom
  }
})

test('a first visit opens the title, asks for a name and then shows the characters', async () => {
  renderApp()
  const title = screen.getByRole('dialog', { name: '技女 GIKANO' })
  assert.ok(title)
  assert.ok(document.querySelector('main').hasAttribute('inert'))
  fireEvent.click(screen.getByRole('button', { name: 'はじめる' }))
  fireEvent.change(screen.getByLabelText('彼女たちに、なんて呼ばれたい？'), { target: { value: '  ゆう\n ' } })
  fireEvent.click(screen.getByRole('button', { name: 'この名前ではじめる' }))
  assert.equal(screen.queryByRole('dialog', { name: '技女 GIKANO' }), null)
  assert.ok(!document.querySelector('main').hasAttribute('inert'))
  assert.ok(screen.getByText('技術から生まれた、彼女たち。'))
  assert.deepEqual(JSON.parse(localStorage.getItem('gikano.profile.v1')), { name: 'ゆう' })
})

test('a returning visitor continues from the title and can rename in settings', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  renderApp()
  assert.ok(screen.getByText(/ゆう さん/))
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  assert.equal(screen.queryByRole('dialog', { name: '技女 GIKANO' }), null)
  assert.ok(screen.getByRole('textbox', { name: 'メッセージ' }))
  fireEvent.click(screen.getAllByRole('button', { name: '設定' })[0])
  const field = screen.getByRole('textbox', { name: '呼ばれ方' })
  assert.equal(field.value, 'ゆう')
  fireEvent.change(field, { target: { value: 'ゆうき' } })
  fireEvent.blur(field)
  assert.deepEqual(JSON.parse(localStorage.getItem('gikano.profile.v1')), { name: 'ゆうき' })
  fireEvent.click(screen.getByRole('button', { name: 'タイトルへ' }))
  assert.ok(screen.getByRole('dialog', { name: '技女 GIKANO' }))
})

test('after enough lines the character writes a memo, sends it with the name, and the profile can forget it', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  const earlier = Array.from({ length: 9 }, (_, index) => ({ role: index % 2 ? 'character' : 'user', text: `前の会話${index}` }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: earlier }))
  const chatBodies = []
  const summaryBodies = []
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body)
    if (url === '/api/recollection') {
      summaryBodies.push(body)
      return { ok: true, json: async () => ({ recollection: '・ゆうは猫が好き' }) }
    }
    chatBodies.push(body)
    return response('そうなんだ。')
  }
  renderApp()
  // Opening the app does not summarize by itself.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
  assert.equal(summaryBodies.length, 0)
  await act(async () => { submit('猫が好きなんだ') })
  await screen.findByText('そうなんだ。', {}, { timeout: 3000 })
  assert.deepEqual(chatBodies[0].context, { playerName: 'ゆう' })
  await waitFor(() => assert.equal(summaryBodies.length, 1))
  assert.equal(summaryBodies[0].characterId, 'rust')
  assert.equal(summaryBodies[0].messages.at(-1).content, 'そうなんだ。')
  await waitFor(() => assert.equal(JSON.parse(localStorage.getItem('gikano.recollections.v1')).rust.text, '・ゆうは猫が好き'))

  await act(async () => { submit('また明日') })
  await waitFor(() => assert.equal(chatBodies.length, 2))
  assert.deepEqual(chatBodies[1].context, { playerName: 'ゆう', recollection: '・ゆうは猫が好き' })

  fireEvent.click(screen.getAllByRole('button', { name: /キャラ/ })[0])
  fireEvent.click(screen.getByRole('button', { name: /紹介を見る/ }))
  assert.ok(screen.getByText('・ゆうは猫が好き'))
  fireEvent.click(screen.getByRole('button', { name: '忘れてもらう' }))
  assert.equal(screen.queryByText('・ゆうは猫が好き'), null)
  assert.ok(screen.getByText(/まだ何も覚えていません/))
  assert.equal(JSON.parse(localStorage.getItem('gikano.recollections.v1')).rust.text, '')
})

const greetingData = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../shared/greetings.json', import.meta.url), 'utf8'))
const fill = (line, name, other = '') => line.replaceAll('{name}', name).replaceAll('{other}', other)
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600_000).toISOString()

test('coming back after a few days, she greets the person by name and offers choices again', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'はじめまして' }, { role: 'user', text: 'よろしく' }, { role: 'character', text: 'ええ' }] }))
  localStorage.setItem('gikano.visits.v1', JSON.stringify({ rust: { talkedAt: hoursAgo(24 * 4) } }))
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  const expected = greetingData.rust.returning.map((line) => fill(line, 'ゆう'))
  await waitFor(() => {
    const saved = JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust
    assert.ok(expected.includes(saved.at(-1).text))
  })
  assert.ok(JSON.parse(localStorage.getItem('gikano.visits.v1')).rust.greetedAt)
  assert.ok(document.querySelector('.reply-choices'))
})

test('right after talking with another girl she notices, but not twice in a row', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'はじめまして' }, { role: 'user', text: 'よろしく' }, { role: 'character', text: 'ええ' }] }))
  localStorage.setItem('gikano.visits.v1', JSON.stringify({ rust: { talkedAt: hoursAgo(1) }, javascript: { talkedAt: hoursAgo(0.1) } }))
  const view = renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  const expected = greetingData.rust.afterOther.map((line) => fill(line, 'ゆう', 'JavaScript'))
  await waitFor(() => assert.ok(expected.includes(JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.at(-1).text)))
  const count = JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.length
  assert.ok(JSON.parse(localStorage.getItem('gikano.visits.v1')).rust.jealousAt)
  view.unmount()
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)) })
  assert.equal(JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.length, count)
})

test('no greeting interrupts a conversation that just happened, and sending marks the visit', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'はじめまして' }, { role: 'user', text: 'よろしく' }, { role: 'character', text: 'ええ' }] }))
  localStorage.setItem('gikano.visits.v1', JSON.stringify({ rust: { talkedAt: hoursAgo(1) } }))
  globalThis.fetch = async () => response('うん。')
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)) })
  assert.equal(JSON.parse(localStorage.getItem('gikano.conversations.v1')).rust.length, 3)
  await act(async () => { submit('ただいま') })
  await screen.findByText('うん。', {}, { timeout: 3000 })
  assert.ok(Date.now() - Date.parse(JSON.parse(localStorage.getItem('gikano.visits.v1')).rust.talkedAt) < 60_000)
})

test('unowned characters stay silhouetted until acquired, including the highlighted starter', async () => {
  const { CharacterPage } = await vite.ssrLoadModule('/src/CharacterPages.tsx')
  let opened
  const cards = (owned, starterMode = false) => React.createElement(CharacterPage, {
    selectedId: 'rust', starterMode,
    isLocked: id => !owned.includes(id),
    isSecretLocked: id => id === 'assembly',
    onLocked: id => { opened = id },
  })
  const view = render(cards([], true))
  assert.equal(view.container.querySelectorAll('.card-visual .silhouette').length, 4)
  assert.equal(view.container.querySelectorAll('.card-visual img').length, 0)
  view.rerender(cards(['rust']))
  const locked = screen.getByRole('button', { name: 'JavaScript 未加入・手紙を開く' })
  assert.ok(locked.querySelector('.silhouette'))
  assert.equal(locked.querySelector('img'), null)
  fireEvent.click(locked)
  assert.equal(opened, 'javascript')
  view.rerender(cards(['rust', 'javascript']))
  assert.ok(screen.getByRole('button', { name: /JavaScript/ }).querySelector('img'))
  assert.equal(view.container.querySelectorAll('.card-visual .silhouette').length, 2)
})

test('Assembly sleeps as a silhouette until two memories with someone else, then wakes with a notice', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.character.v1', 'assembly')
  const view = renderApp()
  // A locked heroine can't be the active one.
  await waitFor(() => assert.equal(localStorage.getItem('gikano.character.v1'), 'rust'))
  assert.ok(document.querySelector('.title-heroines img.is-hidden'))
  fireEvent.click(screen.getByRole('button', { name: 'キャラを選ぶ' }))
  const locked = screen.getByRole('button', { name: 'まだ眠っている女の子' })
  assert.ok(locked.disabled)
  assert.equal(screen.queryByRole('button', { name: /Assembly/ }), null)
  view.unmount()

  localStorage.setItem('gikano.memories.v1', JSON.stringify({ c: [40, 60] }))
  localStorage.setItem('gikano.affinities.v1', JSON.stringify({ rust: 35, javascript: 35, c: 62, assembly: 35 }))
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  const notice = await screen.findByRole('dialog', { name: 'Assembly が目を覚ました' })
  assert.ok(notice)
  assert.ok(JSON.parse(localStorage.getItem('gikano.unlocks.v1')).assembly)
  fireEvent.click(screen.getByRole('button', { name: '会いにいく' }))
  assert.equal(screen.queryByRole('dialog', { name: 'Assembly が目を覚ました' }), null)
  await waitFor(() => assert.equal(localStorage.getItem('gikano.character.v1'), 'assembly'))
})

test('someone who already talked with Assembly keeps her without a notice', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.character.v1', 'assembly')
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ assembly: [{ role: 'character', text: 'こんにちは' }, { role: 'user', text: 'やあ' }] }))
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
  assert.equal(screen.queryByRole('dialog', { name: 'Assembly が目を覚ました' }), null)
  assert.equal(localStorage.getItem('gikano.character.v1'), 'assembly')
  assert.ok(JSON.parse(localStorage.getItem('gikano.unlocks.v1')).assembly)
})

test('the chat request tells her who the person was just talking with', async () => {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.conversations.v1', JSON.stringify({ rust: [{ role: 'character', text: 'はじめまして' }, { role: 'user', text: 'よろしく' }, { role: 'character', text: 'ええ' }] }))
  localStorage.setItem('gikano.visits.v1', JSON.stringify({ rust: { talkedAt: hoursAgo(2), jealousAt: hoursAgo(0.5) }, javascript: { talkedAt: hoursAgo(0.25) } }))
  const bodies = []
  globalThis.fetch = async (url, options) => { bodies.push(JSON.parse(options.body)); return response('……そう。') }
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  await act(async () => { submit('ただいま') })
  await screen.findByText('……そう。', {}, { timeout: 3000 })
  assert.equal(bodies[0].context.lastPartner.characterId, 'javascript')
  assert.ok(bodies[0].context.lastPartner.minutesAgo >= 14 && bodies[0].context.lastPartner.minutesAgo <= 16)
  // After talking with her, the other girl is no longer "just before".
  await act(async () => { submit('もう一回') })
  await waitFor(() => assert.equal(bodies.length, 2))
  assert.equal(bodies[1].context.lastPartner, undefined)
})

function continueRustRoute(rust, rustStory, rustStoryDay) {
  localStorage.setItem('gikano.profile.v1', JSON.stringify({ name: 'ゆう' }))
  localStorage.setItem('gikano.preferences.v1', JSON.stringify({ voice: false }))
  localStorage.setItem('gikano.unlocks.v1', JSON.stringify({ assembly: new Date().toISOString() }))
  localStorage.setItem('gikano.affinities.v1', JSON.stringify({ rust, rustStory, rustStoryDay }))
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'つづきから' }))
}

test('Rust remembers the promised place on a later day and shares it in chat', async () => {
  continueRustRoute(50, [0, 0], '2020-01-01')
  assert.ok(screen.getByText(/温室の鍵、借りてきたわ/))
  fireEvent.click(screen.getByRole('button', { name: 'Rust と話す' }))
  let context
  globalThis.fetch = async (_url, options) => {
    context = JSON.parse(options.body).context
    return response('温室で待っているわ。')
  }
  submit('次はどこで会う？')
  await screen.findByText('温室で待っているわ。')
  assert.match(context.rustPromise, /温室に、同じ色の花/)
  assert.equal(context.rustEnding, undefined)
})

test('a Rust chapter needs the previous promise and affinity, and a missed question can be retried', () => {
  const click = name => fireEvent.click(screen.getByRole('button', { name }))
  const saved = () => JSON.parse(localStorage.getItem('gikano.affinities.v1'))
  continueRustRoute(39, [1])
  click(/あと1で解放/)
  assert.ok(screen.getByRole('textbox', { name: 'メッセージ' }))
  assert.deepEqual(saved().rustStory, [1])
  cleanup()
  continueRustRoute(40, [1])
  click(/約束の場所へ行く/)
  click('続きを読む')
  assert.ok(screen.getByText(/見てたって言われても/))
  click('一緒にコードを見る')
  click('let s2 = &s1;')
  assert.ok(screen.getByText(/中身を複製/))
  assert.equal(saved().rust, 40)
  click('let s2 = s1.clone();')
  click('しおり、もう一枚作ろうか')
  click('次の約束を聞く')
  assert.deepEqual(saved().rustStory, [1, 1])
  assert.match(saved().rustStoryDay, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(saved().rust, 50)
  click('ホームに戻る')
  assert.ok(screen.getByText(/温室に、同じ色の花/))
})

test('a confirmed friendship survives a reload and replaying the romance ending', async () => {
  const click = name => fireEvent.click(screen.getByRole('button', { name }))
  continueRustRoute(80, [0, 1, 0, 1, 0])
  click(/約束の場所へ行く/)
  click('続きを読む')
  click('好きだよ。これからも一緒にいよう')
  click('選び直す')
  click('大切な友達でいたい')
  click('エンディングへ')
  assert.ok(screen.getByText(/親友エンド/))
  const saved = localStorage.getItem('gikano.affinities.v1')
  assert.deepEqual(JSON.parse(saved).rustStory, [0, 1, 0, 1, 0, 1])
  assert.equal(JSON.parse(saved).rust, 100)
  cleanup()
  renderApp()
  click('つづきから')
  click(/アルバムで読み返す/)
  click(/最終話/)
  click('続きを読む')
  click('好きだよ。これからも一緒にいよう')
  click('エンディングへ')
  assert.ok(screen.getByText(/恋人エンド/))
  assert.equal(localStorage.getItem('gikano.affinities.v1'), saved)
  click('Rustと話す')
  assert.ok(screen.getByRole('button', { name: /好きな本を教えて/ }))
  let context
  globalThis.fetch = async (_url, options) => {
    context = JSON.parse(options.body).context
    return response('一緒に読もう。')
  }
  click(/好きな本を教えて/)
  await screen.findByText('一緒に読もう。')
  assert.equal(context.rustEnding, '親友')
})
