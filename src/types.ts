import type { CharacterId } from './characters'

export type Page = 'chat' | 'characters' | 'profile' | 'settings'
export type Message = { role: 'character' | 'user'; text: string; choices?: string[]; pendingValidation?: boolean; validated?: boolean; /** Title of the memory this line unlocked. */ event?: string; /** Quiz question id asked in this line. */ quiz?: string; /** Result of a quiz answer. */ quizResult?: 'correct' | 'wrong' }
export type Conversations = Record<CharacterId, Message[]>
export type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean; voice: boolean }
export type StorageArea = 'preferences' | 'character' | 'conversations' | 'affinities' | 'memories' | 'quiz' | 'profile'
export type StorageResult = 'ok' | 'unavailable' | 'conflict'
/** The person's own settings: how the characters call them. */
export type PlayerProfile = { name: string }
