// Record real GIKANO UI interactions in Chrome. No chat or voice API is called.
// Usage: node promo/record-live.cjs URL OUTPUT.webm
const { chromium } = require('playwright-core')
const path = require('node:path')
const quizzes = require('../shared/quizzes.json')

const url = process.argv[2] || 'http://127.0.0.1:5173/'
const output = path.resolve(process.argv[3] || 'promo/gikano-live-demo.webm')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
  })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: path.dirname(output), size: { width: 1280, height: 720 } },
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    localStorage.setItem('gikano.preferences.v1', JSON.stringify({ textSize: 'standard', reduceMotion: false, voice: false }))
  })
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'はじめる' }).waitFor()
    await sleep(2000)
    await page.getByRole('button', { name: 'はじめる' }).click()
    await sleep(900)
    await page.getByRole('button', { name: 'この名前ではじめる' }).click()
    await sleep(2500)

    // Character selection and profile are rendered by the real app.
    await page.locator('.character-card').nth(1).click()
    await sleep(700)
    await page.getByRole('button', { name: /紹介を見る/ }).click()
    await sleep(2100)
    await page.getByRole('button', { name: /この子と話す/ }).click()
    await sleep(3200)

    // Quizzes are local content; the answer is selected from the visible question.
    await page.getByRole('button', { name: /クイズ/ }).click()
    await sleep(1500)
    const text = await page.locator('.chat-messages').innerText()
    const question = quizzes.javascript.questions.find(item => text.includes(item.question))
    const answer = question?.answer ?? 0
    const options = page.locator('.quiz-options button')
    if (await options.count()) await options.nth(answer).click()
    else {
      const lines = page.locator('.quiz-code button')
      if (await lines.count()) await lines.nth(answer).click()
    }
    await sleep(2800)
    const reveal = page.getByRole('button', { name: 'すべて表示' })
    if (await reveal.count()) await reveal.click()
    await sleep(1000)

    await page.getByRole('button', { name: /相手を選ぶ/ }).click()
    await sleep(1200)
    await page.locator('.character-card').first().click()
    await page.getByRole('button', { name: /紹介を見る/ }).click()
    await sleep(1800)
    await page.getByRole('button', { name: /この子と話す/ }).click()
    await sleep(3300)
    await page.getByRole('button', { name: '全身を見る' }).click()
    await sleep(1900)
    await page.getByRole('button', { name: '会話に戻る' }).click()
    await sleep(1800)
  } finally {
    await context.close()
    await page.video().saveAs(output)
    await browser.close()
  }
  console.log(output)
}
main().catch(error => { console.error(error); process.exitCode = 1 })
