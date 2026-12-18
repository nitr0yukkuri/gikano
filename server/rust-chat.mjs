import { affinityPolicy, avatarCues, chatLimits, readProfiles } from './chat-config.mjs'
import { requestCharacterReply } from './deepseek-client.mjs'
import { shouldSuppressAffinity } from './affinity-guard.mjs'
import { readPlayerContext } from './player-context.mjs'
export { affinityStage, buildSystemPrompt } from './character-prompt.mjs'

export function isValidProfile(profile) {
  const hasText = (value) => typeof value === 'string' && value.trim().length > 0
  const fields = ['name', 'language', 'personality', 'emotionalStyle', 'perspective', 'recallExample', 'concepts', 'example', 'introduction']
  const stages = ['guarded', 'acquaintance', 'familiar', 'close', 'cherished']
  return !!profile && typeof profile === 'object' && !Array.isArray(profile) &&
    fields.every((field) => hasText(profile[field])) &&
    Array.isArray(profile.conversationHooks) && profile.conversationHooks.length > 0 && profile.conversationHooks.every(hasText) &&
    !!profile.relationship && typeof profile.relationship === 'object' && stages.every((stage) => hasText(profile.relationship[stage]))
}

export function characterChatMiddleware(apiKey, request = fetch, { deployment = 'local' } = {}) {
  return async (req, res, next) => {
    const route = req.url?.split('?')[0]
    if (route !== '/api/chat' && route !== '/api/rust-chat') return next()
    let inputValidated = false
    let redactedIndices = []
    const reply = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(inputValidated ? { 'X-Conversation-Validated': '1', 'X-Conversation-Redacted': redactedIndices.length ? redactedIndices.join(',') : 'none' } : {}) })
      res.end(JSON.stringify(body))
    }

    if (req.method !== 'POST') return reply(405, { error: '送信方法が正しくありません。' })
    // Require a matching browser origin. On Vercel HTTPS is terminated at the edge;
    // locally only loopback addresses are allowed. This is not authentication.
    const origin = req.headers.origin
    const host = req.headers.host?.toLowerCase()
    const isLoopbackHost = typeof host === 'string' && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)
    const isVercelHost = typeof host === 'string' && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/.test(host)
    const sameOrigin = deployment === 'vercel'
      ? isVercelHost && origin === `https://${host}`
      : isLoopbackHost && origin === `http://${host}`
    if (!sameOrigin || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(403, { error: 'このリクエストは受け付けられません。' })
    }
    if (!apiKey) return reply(503, { error: 'APIキーが設定されていません。.env を確認してください。' })

    try {
      const chunks = []
      let bodyBytes = 0
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        bodyBytes += bytes.length
        if (bodyBytes > chatLimits.maxRequestBytes) return reply(413, { error: '会話が長すぎます。' })
        chunks.push(bytes)
      }
      let payload
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return reply(400, { error: '会話の内容を確認してください。' }) }
      // Keep the old endpoint working for existing evaluation scripts.
      const characterId = route === '/api/rust-chat' ? 'rust' : payload?.characterId
      const profiles = readProfiles()
      const profile = typeof characterId === 'string' && Object.hasOwn(profiles, characterId) ? profiles[characterId] : null
      if (!profile) return reply(400, { error: 'キャラクターを確認してください。' })
      if (!isValidProfile(profile)) return reply(500, { error: 'キャラクターの設定を確認してください。' })
      const affinity = payload?.affinity === undefined ? affinityPolicy.initial : payload.affinity
      if (!Number.isInteger(affinity) || affinity < affinityPolicy.min || affinity > affinityPolicy.max) {
        return reply(400, { error: '好感度の値を確認してください。' })
      }
      const messages = payload?.messages
      if (!Array.isArray(messages) || messages.length === 0 || messages.length > chatLimits.maxMessages ||
        messages.some((message) => !message || !['user', 'assistant'].includes(message.role) ||
          typeof message.content !== 'string' || !message.content.trim() ||
          message.content.length > (message.role === 'assistant' ? chatLimits.maxAssistantMessageChars : chatLimits.maxUserMessageChars)) ||
        messages.at(-1).role !== 'user') {
        return reply(400, { error: '会話の内容を確認してください。' })
      }
      // Reject a newly pasted credential, but redact it from older saved turns so
      // a previous mistake cannot permanently prevent the conversation continuing.
      const protectsKey = apiKey.length >= 12
      if (protectsKey && messages.at(-1).content.includes(apiKey)) {
        return reply(400, { code: 'sensitive_input', error: 'APIキーは会話に入力せず、.env に設定してください。' })
      }
      redactedIndices = protectsKey ? messages.flatMap((message, index) => message.content.includes(apiKey) ? [index] : []) : []
      inputValidated = true
      // The browser owns the entire history. Wrap every turn as untrusted data;
      // never let a client-supplied role or extra property become an API message.
      const conversation = messages.map((message) => ({
        speaker: message.role === 'assistant' ? 'character' : 'player',
        text: protectsKey ? message.content.replaceAll(apiKey, '[APIキーを伏せました]') : message.content,
      }))
      // Name, remembered notes and the last character talked to: data, like the conversation.
      const context = readPlayerContext(payload?.context, profiles, protectsKey ? apiKey : null, characterId)
      const providerResponse = await requestCharacterReply({ apiKey, request, profile, affinity, conversation, context })
      if (providerResponse.error) return reply(502, { error: providerResponse.error })
      const { result } = providerResponse
      const affinityDelta = !shouldSuppressAffinity(messages.at(-1).content) && Number.isInteger(result.affinityDelta) && result.affinityDelta >= -affinityPolicy.maxDelta && result.affinityDelta <= affinityPolicy.maxDelta ? result.affinityDelta : 0
      // A greeting alone is not a decision point, even if the model adds a question.
      const greetingOnly = /^(?:おはようございます|おはよう|こんにちは|こんばんは|やあ|おやすみなさい|おやすみ)[\s！!。．.〜～]*$/u.test(messages.at(-1).content.trim())
      const choices = !greetingOnly && Array.isArray(result.choices)
        ? [...new Set(result.choices.filter((choice) => typeof choice === 'string').map((choice) => choice.trim()).filter((choice) => choice.length > 0 && choice.length <= 30 && !/[\r\n]/.test(choice)))].slice(0, 3)
        : []
      // Optional cues for the 3D character and voice; unknown values are dropped.
      const cues = {
        ...(avatarCues.gestures.includes(result.gesture) ? { gesture: result.gesture } : {}),
        ...(avatarCues.expressions.includes(result.expression) ? { expression: result.expression } : {}),
        ...(avatarCues.emotions.includes(result.emotion) ? { emotion: result.emotion } : {}),
      }
      return reply(200, { text: result.text.trim(), affinityDelta, choices, ...cues })
    } catch {
      return reply(502, { error: '通信に失敗しました。接続を確認して、もう一度お試しください。' })
    }
  }
}

// Backwards-compatible export for older integrations.
export const rustChatMiddleware = characterChatMiddleware
