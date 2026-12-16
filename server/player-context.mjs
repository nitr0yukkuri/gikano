// What the browser tells the character about the person: how to call them and
// what she remembers from earlier conversations. All of it is data the person
// can change, so it is passed with the conversation data, never as instructions.

export const MAX_PLAYER_NAME = 20
export const MAX_RECOLLECTION_CHARS = 400

function cleanText(value, max) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max)
}

/**
 * @param {unknown} raw payload.context from the browser
 * @param {Record<string, { name: string }>} profiles
 * @param {string | null} secret text to redact (the API key), if any
 * @param {string} characterId current conversation partner
 */
export function readPlayerContext(raw, profiles, secret = null, characterId = '') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const redact = (text) => secret ? text.replaceAll(secret, '[APIキーを伏せました]') : text
  const context = {}
  const name = cleanText(raw.playerName, MAX_PLAYER_NAME).replace(/\s+/g, ' ')
  if (name) context.playerName = redact(name)
  const recollection = cleanText(raw.recollection, MAX_RECOLLECTION_CHARS)
  if (recollection) context.recollection = redact(recollection)
  if (characterId === 'rust') {
    const promise = cleanText(raw.rustPromise, 120)
    if (raw.rustEnding === '恋人' || raw.rustEnding === '親友') context.rustEnding = raw.rustEnding
    else if (promise) context.rustPromise = redact(promise)
  }
  const partner = raw.lastPartner
  if (partner && typeof partner === 'object' && typeof partner.characterId === 'string' && Object.hasOwn(profiles, partner.characterId) &&
    Number.isInteger(partner.minutesAgo) && partner.minutesAgo >= 0 && partner.minutesAgo <= 60 * 24 * 365) {
    context.lastPartner = { name: profiles[partner.characterId].name, minutesAgo: partner.minutesAgo }
  }
  return Object.keys(context).length ? context : null
}
