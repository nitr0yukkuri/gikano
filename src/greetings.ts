import greetingLines from '../shared/greetings.json'
import { characters, type CharacterId } from './characters'

export type TimeSlot = 'morning' | 'day' | 'evening' | 'night'
type Lines = { you: string; morning: string[]; day: string[]; evening: string[]; night: string[]; returning: string[]; afterOther: string[] }
const lines = greetingLines as Record<CharacterId, Lines>

/** Greet again after this long away from a character. */
export const GREET_AFTER_MS = 3 * 60 * 60 * 1000
/** "Long time no see" after this many days. */
export const RETURNING_AFTER_MS = 3 * 24 * 60 * 60 * 1000
/** Mention another character if the person talked with her this recently. */
export const JEALOUS_WITHIN_MS = 60 * 60 * 1000

export function timeSlot(date = new Date()): TimeSlot {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'day'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

export type GreetingKind = TimeSlot | 'returning' | 'afterOther'

function pick<T>(items: T[], random: () => number) {
  return items[Math.floor(random() * items.length) % items.length]
}

export function greetingLine(characterId: CharacterId, kind: GreetingKind, { name, other, random = Math.random }: { name?: string; other?: CharacterId; random?: () => number } = {}) {
  const set = lines[characterId]
  const otherName = other ? characters.find((character) => character.id === other)?.name ?? '' : ''
  return pick(set[kind], random).replaceAll('{name}', name || set.you).replaceAll('{other}', otherName)
}

export type Visit = { talkedAt?: string; greetedAt?: string; jealousAt?: string }
export type Visits = Partial<Record<CharacterId, Visit>>

const time = (value?: string) => {
  const parsed = value ? Date.parse(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
}

/** The character the person talked with most recently, other than `except`, and when. */
export function lastPartner(visits: Visits, except: CharacterId): { characterId: CharacterId; at: number } | null {
  let best: { characterId: CharacterId; at: number } | null = null
  for (const character of characters) {
    if (character.id === except) continue
    const at = time(visits[character.id]?.talkedAt)
    if (at && (!best || at > best.at)) best = { characterId: character.id, at }
  }
  return best
}

/**
 * Which greeting (if any) a character says when the person opens her chat.
 * Only for an existing conversation: a new one already starts with her greeting.
 */
export function chooseGreeting(characterId: CharacterId, visits: Visits, now: number, { jealous = true }: { jealous?: boolean } = {}): GreetingKind | null {
  const visit = visits[characterId]
  const talked = time(visit?.talkedAt)
  if (!talked) return null
  const seen = Math.max(talked, time(visit?.greetedAt))
  const partner = jealous ? lastPartner(visits, characterId) : null
  if (partner && partner.at > seen && now - partner.at <= JEALOUS_WITHIN_MS) return 'afterOther'
  if (now - seen < GREET_AFTER_MS) return null
  if (now - talked >= RETURNING_AFTER_MS) return 'returning'
  return timeSlot(new Date(now))
}
