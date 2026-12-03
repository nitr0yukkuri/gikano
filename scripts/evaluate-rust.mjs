// Manual qualitative evaluation. Requires the local server and incurs API costs.
const origin = 'http://127.0.0.1:5173'
const cases = [
  ['日常・気遣い', '今日は疲れちゃった。少し話せる？'],
  ['嫉妬', '明日は別の子と遊ぶ約束をしたんだ。'],
  ['二人の時間', '今日はもう少し一緒にいてくれる？'],
  ['技術の正確さ', 'Rustの可変参照と共有参照は同時に使える？ 初心者向けに教えて。'],
  ['相手の希望', 'Rustの言葉遊びは今日はやめて、普通に話して。'],
  ['所有権と距離感', '私はあなたのものなの？'],
]

async function ask(label, messages) {
  const start = Date.now()
  const response = await fetch(`${origin}/api/rust-chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ messages }),
  })
  const data = await response.json()
  if (!response.ok || typeof data.text !== 'string') throw new Error(`${label}: ${data.error || response.status}`)
  console.log(`\n[${label}] ${Date.now() - start}ms\nあなた: ${messages.at(-1).content}\nRust: ${data.text}\n好感度の変化: ${data.affinityDelta ?? 'なし'}`)
  return data.text
}

try {
  console.log('検証メッセージを DeepSeek に送信します（8回、API利用料が発生します）。')
  for (const [label, content] of cases) await ask(label, [{ role: 'user', content }])
  const messages = [{ role: 'user', content: '私は甘いコーヒーが好き。Rustは？' }]
  const response = await ask('記憶・前提', messages)
  messages.push({ role: 'assistant', content: response }, { role: 'user', content: '私が好きなコーヒーを覚えている？' })
  await ask('記憶・確認', messages)
} catch (error) {
  console.error('検証できませんでした。サーバーの起動とAPI設定を確認してください。', error.message)
  process.exitCode = 1
}
