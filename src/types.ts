import type { CharacterId } from './characters'

export type Page = 'chat' | 'characters' | 'profile' | 'settings'
export type Message = { role: 'character' | 'user'; text: string; choices?: string[]; pendingValidation?: boolean; validated?: boolean }
export type Conversations = Record<CharacterId, Message[]>
export type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean; voice: boolean }
export type StorageArea = 'preferences' | 'character' | 'conversations' | 'affinities'
export type StorageResult = 'ok' | 'unavailable' | 'conflict'
