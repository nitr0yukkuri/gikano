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
const vite = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true }, appType: 'custom' })
const { default: App } = await vite.ssrLoadModule('/src/App.tsx')

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); delete globalThis.fetch })
after(async () => { await vite.close(); dom.window.close() })

function submit(text) {
  fireEvent.change(screen.getByRole('textbox', { name: 'メッセージ' }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: '送信' }))
}

function response(text, affinityDelta = 0, choices = []) {
  return { ok: true, json: async () => ({ text, affinityDelta, choices }) }
}

function renderApp() {
  return render(React.createElement(React.StrictMode, null, React.createElement(App)))
}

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
    let status, body
    const res = { writeHead(value) { status = value }, end(value) { body = JSON.parse(value) } }
    const provider = async (_providerUrl, providerOptions) => {
      providerConversation = JSON.parse(JSON.parse(providerOptions.body).messages[1].content).conversation
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '所有権の話ね。', affinityDelta: 2, choices: [] }) } }] }) }
    }
    await characterChatMiddleware('test-key', provider)(req, res, () => { throw new Error('unexpected route') })
    return { ok: status === 200, json: async () => body }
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
