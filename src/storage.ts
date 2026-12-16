import { characters, type CharacterId } from './characters'
import affinityPolicy from '../shared/affinity-policy.json'
import type { Conversations, Message, PlayerProfile, Preferences, Recollection, StorageResult } from './types'
import { milestonesFor, type Memories } from './memories'
import { quizFor, type QuizProgress } from './quiz'

const storageKeys = ['gikano.preferences.v1', 'gikano.character.v1', 'gikano.affinities.v1', 'gikano.conversations.v1', 'gikano.rust-affinity.v1', 'gikano.memories.v1', 'gikano.quiz.v1', 'gikano.profile.v1', 'gikano.recollections.v1', 'gikano.visits.v1', 'gikano.unlocks.v1'] as const

// Compare against the version this tab loaded or last saved. Do not overwrite
// data changed elsewhere, or data that could not be read at startup.
export function createStorageStore() {
  const snapshots = new Map<string, string | null | undefined>()
  for (const key of storageKeys) {
    try { snapshots.set(key, localStorage.getItem(key)) } catch { snapshots.set(key, undefined) }
  }
  function read(key: string) { return snapshots.get(key) }
  function write(key: string, value: string): StorageResult {
    try {
      const current = localStorage.getItem(key)
      const expected = snapshots.get(key)
      if (current === value) { snapshots.set(key, current); return 'ok' }
      if (current !== expected && !(expected === undefined && current === null)) return 'conflict'
      localStorage.setItem(key, value)
      snapshots.set(key, value)
      return 'ok'
    } catch { return 'unavailable' }
  }
  return { read, write }
}
export type StorageStore = ReturnType<typeof createStorageStore>

export const defaultPreferences: Preferences = { textSize: 'standard', reduceMotion: false, voice: true, effects: false, outfits: {} }
export const initialAffinity = affinityPolicy.initial
const initialConversations = (): Conversations => Object.fromEntries(
  characters.map((character) => [character.id, [{ role: 'character', text: character.greeting }]]),
) as Conversations

export function readPreferences(store: StorageStore): Preferences {
  try {
    const data: unknown = JSON.parse(store.read('gikano.preferences.v1') ?? 'null')
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>
      return {
        textSize: record.textSize === 'large' ? 'large' : 'standard',
        reduceMotion: record.reduceMotion === true,
        voice: record.voice !== false,
        effects: record.effects === true,
        outfits: Object.fromEntries(characters.flatMap(({ id }) => {
          const outfit = (record.outfits as Partial<Record<CharacterId, unknown>> | null)?.[id]
          return outfit === 'yukata' || (id === 'rust' && outfit === 'knit') ? [[id, outfit]] : []
        })),
      }
    }
  } catch { /* Storage can be unavailable; keep the defaults. */ }
  return defaultPreferences
}

export function readActiveCharacter(store: StorageStore): CharacterId {
  try {
    const saved = store.read('gikano.character.v1')
    if (characters.some((character) => character.id === saved)) return saved as CharacterId
  } catch { /* Use the default character when storage is unavailable. */ }
  return 'rust'
}

export function readAffinities(store: StorageStore): Record<CharacterId, number> {
  const values = Object.fromEntries(characters.map((character) => [character.id, initialAffinity])) as Record<CharacterId, number>
  try {
    const saved: unknown = JSON.parse(store.read('gikano.affinities.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        if (typeof value === 'number' && Number.isInteger(value) && value >= affinityPolicy.min && value <= affinityPolicy.max) values[character.id] = value
      }
    } else {
      // Preserve existing Rust progress when upgrading from the old single-character store.
      const old: unknown = JSON.parse(store.read('gikano.rust-affinity.v1') ?? 'null')
      if (typeof old === 'number' && Number.isInteger(old) && old >= affinityPolicy.min && old <= affinityPolicy.max) values.rust = old
    }
  } catch { /* Keep defaults if storage is unavailable or invalid. */ }
  return values
}

export function readConversations(store: StorageStore): Conversations {
  const fallback = initialConversations()
  try {
    const data: unknown = JSON.parse(store.read('gikano.conversations.v1') ?? 'null')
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

export function save(store: StorageStore, key: string, value: unknown): StorageResult {
  try {
    const serialized = JSON.stringify(value)
    return typeof serialized === 'string' ? store.write(key, serialized) : 'unavailable'
  } catch { return 'unavailable' }
}

export function saveActiveCharacter(store: StorageStore, value: CharacterId): StorageResult {
  return store.write('gikano.character.v1', value)
}

// Until the API has checked an input, it may contain a credential. Keep it in
// memory for retry, but never write it to persistent browser storage.
export function saveConversations(store: StorageStore, conversations: Conversations) {
  const safe = Object.fromEntries(Object.entries(conversations).map(([id, messages]) => [
    id, messages.filter((message) => !message.pendingValidation),
  ]))
  return save(store, 'gikano.conversations.v1', safe)
}

/** Unlocked memories per character; unknown thresholds and broken data are ignored. */
export function readMemories(store: StorageStore): Memories {
  const memories = Object.fromEntries(characters.map((character) => [character.id, [] as number[]])) as Memories
  try {
    const saved: unknown = JSON.parse(store.read('gikano.memories.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        const known = new Set(milestonesFor(character.id).map((milestone) => milestone.at))
        if (Array.isArray(value)) memories[character.id] = [...new Set(value.filter((at): at is number => typeof at === 'number' && known.has(at)))].sort((a, b) => a - b)
      }
    }
  } catch { /* Keep nothing unlocked if storage is unavailable or invalid. */ }
  return memories
}

/** Quiz progress per character; unknown question ids and broken data are ignored. */
export function readQuizProgress(store: StorageStore): QuizProgress {
  const progress = Object.fromEntries(characters.map((character) => [character.id, { solved: [] as string[], day: '', rewarded: 0, streak: 0 }])) as QuizProgress
  try {
    const saved: unknown = JSON.parse(store.read('gikano.quiz.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        if (typeof value !== 'object' || value === null) continue
        const record = value as Record<string, unknown>
        const known = new Set(quizFor(character.id)?.questions.map((question) => question.id) ?? [])
        progress[character.id] = {
          solved: Array.isArray(record.solved) ? [...new Set(record.solved.filter((id): id is string => typeof id === 'string' && known.has(id)))] : [],
          day: typeof record.day === 'string' ? record.day : '',
          rewarded: Number.isInteger(record.rewarded) && (record.rewarded as number) >= 0 ? record.rewarded as number : 0,
          streak: Number.isInteger(record.streak) && (record.streak as number) >= 0 ? record.streak as number : 0,
        }
      }
    }
  } catch { /* Start fresh if storage is unavailable or invalid. */ }
  return progress
}

export const MAX_PLAYER_NAME = 20

/** Trims a name and drops line breaks and control characters; empty means "not set". */
export function cleanPlayerName(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_PLAYER_NAME) : ''
}

/** null until the person has gone through the title screen once. */
export function readPlayerProfile(store: StorageStore): PlayerProfile | null {
  try {
    const saved: unknown = JSON.parse(store.read('gikano.profile.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) return { name: cleanPlayerName((saved as Record<string, unknown>).name) }
  } catch { /* Ask again if storage is unavailable or invalid. */ }
  return null
}

export const MAX_RECOLLECTION_CHARS = 400

export function readRecollections(store: StorageStore): Partial<Record<CharacterId, Recollection>> {
  const result: Partial<Record<CharacterId, Recollection>> = {}
  try {
    const saved: unknown = JSON.parse(store.read('gikano.recollections.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id] as Record<string, unknown> | undefined
        if (!value || typeof value !== 'object' || typeof value.text !== 'string') continue
        result[character.id] = {
          text: value.text.slice(0, MAX_RECOLLECTION_CHARS),
          summarizedAt: Number.isInteger(value.summarizedAt) && (value.summarizedAt as number) >= 0 ? value.summarizedAt as number : 0,
          updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
        }
      }
    }
  } catch { /* Remember nothing if storage is unavailable or invalid. */ }
  return result
}

const isoOrUndefined = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined

/** When the person last talked with, and was greeted by, each character. */
export function readVisits(store: StorageStore): Partial<Record<CharacterId, { talkedAt?: string; greetedAt?: string; jealousAt?: string }>> {
  const result: Partial<Record<CharacterId, { talkedAt?: string; greetedAt?: string; jealousAt?: string }>> = {}
  try {
    const saved: unknown = JSON.parse(store.read('gikano.visits.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        if (!value || typeof value !== 'object') continue
        const visit = value as Record<string, unknown>
        result[character.id] = { talkedAt: isoOrUndefined(visit.talkedAt), greetedAt: isoOrUndefined(visit.greetedAt), jealousAt: isoOrUndefined(visit.jealousAt) }
      }
    }
  } catch { /* No visits if storage is unavailable or invalid. */ }
  return result
}

/** When each hidden character was unlocked. */
export function readUnlocks(store: StorageStore): Partial<Record<CharacterId, string>> {
  const result: Partial<Record<CharacterId, string>> = {}
  try {
    const saved: unknown = JSON.parse(store.read('gikano.unlocks.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = isoOrUndefined((saved as Record<string, unknown>)[character.id])
        if (value) result[character.id] = value
      }
    }
  } catch { /* Nothing unlocked if storage is unavailable or invalid. */ }
  return result
}
