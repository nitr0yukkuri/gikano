import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../src/chat-history.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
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
