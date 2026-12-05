import { characters, type CharacterId } from './characters'
import affinityPolicy from '../shared/affinity-policy.json'
import type { Conversations, Message, Preferences } from './types'

export const defaultPreferences: Preferences = { textSize: 'standard', reduceMotion: false }
export const initialAffinity = affinityPolicy.initial
const initialConversations = (): Conversations => Object.fromEntries(
  characters.map((character) => [character.id, [{ role: 'character', text: character.greeting }]]),
) as Conversations

export function readPreferences(): Preferences {
  try {
    const data: unknown = JSON.parse(localStorage.getItem('gikano.preferences.v1') ?? 'null')
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>
      return {
        textSize: record.textSize === 'large' ? 'large' : 'standard',
        reduceMotion: record.reduceMotion === true,
      }
    }
  } catch { /* Storage can be unavailable; keep the defaults. */ }
  return defaultPreferences
}

export function readActiveCharacter(): CharacterId {
  try {
    const saved = localStorage.getItem('gikano.character.v1')
    if (characters.some((character) => character.id === saved)) return saved as CharacterId
  } catch { /* Use the default character when storage is unavailable. */ }
  return 'rust'
}

export function readAffinities(): Record<CharacterId, number> {
  const values = Object.fromEntries(characters.map((character) => [character.id, initialAffinity])) as Record<CharacterId, number>
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('gikano.affinities.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        if (typeof value === 'number' && Number.isInteger(value) && value >= affinityPolicy.min && value <= affinityPolicy.max) values[character.id] = value
      }
    } else {
      // Preserve existing Rust progress when upgrading from the old single-character store.
      const old: unknown = JSON.parse(localStorage.getItem('gikano.rust-affinity.v1') ?? 'null')
      if (typeof old === 'number' && Number.isInteger(old) && old >= affinityPolicy.min && old <= affinityPolicy.max) values.rust = old
    }
  } catch { /* Keep defaults if storage is unavailable or invalid. */ }
  return values
}

export function readConversations(): Conversations {
  const fallback = initialConversations()
  try {
    const data: unknown = JSON.parse(localStorage.getItem('gikano.conversations.v1') ?? 'null')
    if (typeof data !== 'object' || data === null) return fallback
    for (const character of characters) {
      const messages = (data as Record<string, unknown>)[character.id]
      if (Array.isArray(messages) && messages.length && messages.every((item: unknown) =>
        typeof item === 'object' && item !== null &&
        ((item as Message).role === 'character' || (item as Message).role === 'user') &&
        typeof (item as Message).text === 'string')) {
        fallback[character.id] = messages as Message[]
      }
    }
  } catch { /* A broken or blocked store should not block the app. */ }
  return fallback
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

export function saveActiveCharacter(value: CharacterId) {
  try { localStorage.setItem('gikano.character.v1', value); return true } catch { return false }
}

// Until the API has checked an input, it may contain a credential. Keep it in
// memory for retry, but never write it to persistent browser storage.
export function saveConversations(conversations: Conversations) {
  const safe = Object.fromEntries(Object.entries(conversations).map(([id, messages]) => [
    id, messages.filter((message) => !message.pendingValidation),
  ]))
  return save('gikano.conversations.v1', safe)
}
