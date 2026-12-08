import { chatLimits, voiceConfig } from './chat-config.mjs'

const CLOUD_ENDPOINT = 'https://api.aivis-project.com/v1/tts/synthesize'
const MAX_TEXT_CHARS = 1000
const MAX_BODY_BYTES = 16_000

// Same rule as the chat API: only the app's own origin may call this route.
// This is not authentication; see README before exposing it publicly.
function isSameOrigin(req, deployment) {
  const origin = req.headers.origin
  const host = req.headers.host?.toLowerCase()
  if (typeof host !== 'string') return false
  if (deployment === 'vercel') {
    return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/.test(host) && origin === `https://${host}`
  }
  return /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) && origin === `http://${host}`
}

function cloudError(status) {
  if (status === 401 || status === 403) return 'Aivis の API キーを確認してください。'
  if (status === 402) return 'Aivis Cloud API のクレジットが不足しているようです。'
  if (status === 404) return '音声モデルが見つかりません。AIVIS_MODEL_UUID を確認してください。'
  if (status === 422) return '音声のスタイル名などの設定を確認してください。'
  if (status === 429) return '音声合成が混み合っています。少し待ってからお試しください。'
  return '音声を作れませんでした。少し待ってからお試しください。'
}

/**
 * POST /api/tts { characterId, text, emotion } -> audio bytes.
 * Uses Aivis Cloud API when AIVIS_API_KEY is set (model: AIVIS_MODEL_UUID or voice-config.json);
 * otherwise, in local development only, the AivisSpeech Engine on this computer.
 */
export function ttsMiddleware({ cloudApiKey, cloudModelUuid, engineUrl = 'http://127.0.0.1:10101', deployment = 'local', request = fetch } = {}) {
  return async (req, res, next) => {
    const route = req.url?.split('?')[0]
    if (route !== '/api/tts') return next()
    const fail = (status, error) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ error }))
    }
    if (req.method !== 'POST') return fail(405, '送信方法が正しくありません。')
    if (!isSameOrigin(req, deployment) || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return fail(403, 'このリクエストは受け付けられません。')
    }
    let payload
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += bytes.length
        if (size > MAX_BODY_BYTES) return fail(413, '読み上げる文章が長すぎます。')
        chunks.push(bytes)
      }
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch { return fail(400, '読み上げる内容を確認してください。') }

    const characterId = payload?.characterId
    const voice = typeof characterId === 'string' && Object.hasOwn(voiceConfig, characterId) ? voiceConfig[characterId] : null
    if (!voice) return fail(404, 'このキャラクターの声はまだありません。')
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (!text) return fail(400, '読み上げる内容を確認してください。')
    if (text.length > Math.min(MAX_TEXT_CHARS, chatLimits.maxAssistantMessageChars)) return fail(413, '読み上げる文章が長すぎます。')
    // AIVIS_MODEL_UUID overrides the model in voice-config.json (AivisHub "zonoko" for Rust).
    const modelUuid = cloudModelUuid || voice.cloudModelUuid
    const useCloud = Boolean(cloudApiKey && modelUuid)
    const style = (typeof payload.emotion === 'string' && Object.hasOwn(voice.styles, payload.emotion) ? voice.styles[payload.emotion] : null) ?? voice.styles.normal
    const rate = typeof voice.speakingRate === 'number' ? voice.speakingRate : 1

    try {
      let audio
      let type
      if (useCloud) {
        const response = await request(CLOUD_ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cloudApiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model_uuid: modelUuid,
            text,
            output_format: 'mp3',
            leading_silence_seconds: 0.05,
            speaking_rate: rate,
            ...(style.cloudStyleName ? { style_name: style.cloudStyleName } : {}),
          }),
          signal: AbortSignal.timeout(30_000),
        })
        if (!response.ok) return fail(502, cloudError(response.status))
        audio = Buffer.from(await response.arrayBuffer())
        type = 'audio/mpeg'
      } else if (deployment === 'local') {
        const speaker = String(style.engineStyleId)
        const query = await request(`${engineUrl}/audio_query?${new URLSearchParams({ text, speaker })}`, { method: 'POST', signal: AbortSignal.timeout(30_000) })
        if (!query.ok) return fail(502, 'AivisSpeech で読み上げの準備ができませんでした。話者の設定を確認してください。')
        const audioQuery = await query.json()
        audioQuery.speedScale = rate
        const synthesis = await request(`${engineUrl}/synthesis?${new URLSearchParams({ speaker })}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(audioQuery),
          signal: AbortSignal.timeout(60_000),
        })
        if (!synthesis.ok) return fail(502, 'AivisSpeech で音声を作れませんでした。')
        audio = Buffer.from(await synthesis.arrayBuffer())
        type = 'audio/wav'
      } else {
        return fail(503, '音声合成が設定されていません。AIVIS_API_KEY を設定してください。')
      }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Length': audio.length })
      res.end(audio)
    } catch {
      return fail(503, useCloud ? '音声合成に接続できませんでした。少し待ってからお試しください。' : 'AivisSpeech に接続できません。AivisSpeech を起動してからお試しください。')
    }
  }
}
