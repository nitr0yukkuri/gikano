import type { CharacterId } from './characters'

export const BASE_CHARACTERS = ['rust', 'javascript', 'c'] as const
export type BaseCharacterId = typeof BASE_CHARACTERS[number]
export const QUIZ_TICKET_GOAL = 3
export const FESTIVAL_GOALS = [0, 6, 9] as const
export type Letter = { id: BaseCharacterId; festival: boolean }

export type Roster = {
  version: 1
  starterId: BaseCharacterId | null
  owned: BaseCharacterId[]
  tickets: number
  grants: { starter: boolean; quiz: boolean }
  draws: { characterId: BaseCharacterId; at: string }[]
  festival: BaseCharacterId[]
  pendingReveal: BaseCharacterId | null
}

export function isBaseCharacter(id: CharacterId): id is BaseCharacterId {
  return BASE_CHARACTERS.some((baseId) => baseId === id)
}

export function initialRoster(existingUser: boolean, previousId: CharacterId): Roster {
  if (existingUser) return {
    version: 1,
    starterId: isBaseCharacter(previousId) ? previousId : 'rust',
    owned: [...BASE_CHARACTERS],
    tickets: 0,
    grants: { starter: true, quiz: true },
    draws: [],
    festival: [],
    pendingReveal: null,
  }
  return { version: 1, starterId: null, owned: [], tickets: 0, grants: { starter: false, quiz: false }, draws: [], festival: [], pendingReveal: null }
}

export function parseRoster(value: unknown): Roster | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<Roster>
  if (record.version !== 1 || !Array.isArray(record.owned) || !record.grants || !Array.isArray(record.draws)) return null
  if (!record.owned.every((id) => BASE_CHARACTERS.some((base) => base === id)) || new Set(record.owned).size !== record.owned.length) return null
  if (record.starterId !== null && (!record.starterId || !BASE_CHARACTERS.some((base) => base === record.starterId))) return null
  if (!Number.isInteger(record.tickets) || (record.tickets ?? -1) < 0 || (record.tickets ?? 3) > 2) return null
  if (typeof record.grants.starter !== 'boolean' || typeof record.grants.quiz !== 'boolean') return null
  if (record.pendingReveal !== null && (!record.pendingReveal || !BASE_CHARACTERS.some((base) => base === record.pendingReveal))) return null
  if (!record.draws.every((draw) => draw && BASE_CHARACTERS.some((base) => base === draw.characterId) && typeof draw.at === 'string')) return null
  if (record.starterId === null && (record.owned.length || record.tickets || record.grants.starter)) return null
  if (record.starterId && !record.owned.includes(record.starterId)) return null
  if (record.pendingReveal && !record.owned.includes(record.pendingReveal)) return null
  // Previous v1 saves already have the sender and any outstanding reveal.
  const festival = record.festival === undefined ? [] : record.festival
  if (!Array.isArray(festival) || festival.some(id => !record.owned!.includes(id)) || new Set(festival).size !== festival.length) return null
  if (festival.length && record.owned.length !== BASE_CHARACTERS.length) return null
  return { ...record, festival } as Roster
}

export function unownedCharacters(roster: Roster) {
  return BASE_CHARACTERS.filter((id) => !roster.owned.includes(id))
}

export function chooseStarter(roster: Roster, id: BaseCharacterId): Roster {
  if (roster.starterId) throw new Error('最初の相手はすでに決まっています。')
  return { ...roster, starterId: id, owned: [id], tickets: 1, grants: { ...roster.grants, starter: true } }
}

export function grantQuizTicket(roster: Roster, solved: number): Roster {
  if (!roster.starterId || roster.grants.quiz || solved < QUIZ_TICKET_GOAL || !unownedCharacters(roster).length) return roster
  return { ...roster, tickets: roster.tickets + 1, grants: { ...roster.grants, quiz: true } }
}

export function availableLetters(roster: Roster, solved: number) {
  if (unownedCharacters(roster).length) return roster.tickets
  return Math.max(0, FESTIVAL_GOALS.filter(goal => solved >= goal).length - roster.festival.length)
}

export function openLetter(roster: Roster, { id, festival }: Letter, solved: number, at: string): Roster {
  const pool = unownedCharacters(roster)
  const eligible = festival
    ? !pool.length && roster.owned.includes(id) && !roster.festival.includes(id)
    : pool.includes(id)
  if (!roster.starterId || roster.pendingReveal || !eligible || !availableLetters(roster, solved)) {
    throw new Error('この手紙は今は開けません。')
  }
  if (festival) return { ...roster, festival: [...roster.festival, id], pendingReveal: id }
  return {
    ...roster,
    tickets: roster.tickets - 1,
    owned: [...roster.owned, id],
    draws: [...roster.draws, { characterId: id, at }],
    pendingReveal: id,
  }
}

const DB_NAME = 'gikano'
const STORE = 'roster'
const KEY = 'v1'

export function openRosterDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('加入記録を開けませんでした。ほかのタブを閉じて再試行してください。'))
  })
}

export function readRoster(db: IDBDatabase): Promise<Roster | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(KEY)
    let result: Roster | null = null
    request.onsuccess = () => {
      if (request.result === undefined) return
      result = parseRoster(request.result)
      if (!result) tx.abort()
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(new Error('加入記録を読み取れませんでした。'))
    tx.onerror = () => reject(tx.error)
  })
}

/** All changes to tickets, ownership and reveals are committed together. */
export function updateRoster<T>(db: IDBDatabase, change: (current: Roster | null) => { next: Roster; result: T }): Promise<{ roster: Roster; result: T }> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const request = tx.objectStore(STORE).get(KEY)
    let outcome: { roster: Roster; result: T } | null = null
    let failure: unknown
    request.onsuccess = () => {
      try {
        const current = request.result === undefined ? null : parseRoster(request.result)
        if (request.result !== undefined && !current) throw new Error('加入記録が壊れています。')
        const { next, result } = change(current)
        tx.objectStore(STORE).put(next, KEY)
        outcome = { roster: next, result }
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => outcome ? resolve(outcome) : reject(new Error('加入記録を更新できませんでした。'))
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('加入記録を更新できませんでした。'))
    tx.onerror = () => reject(tx.error)
  })
}
