import type { CharacterId } from './characters'

export type Page = 'home' | 'story' | 'album' | 'chat' | 'characters' | 'profile' | 'gacha' | 'settings'
export type Message = { role: 'character' | 'user'; text: string; choices?: string[]; pendingValidation?: boolean; validated?: boolean; /** Title of the memory this line unlocked. */ event?: string; /** Quiz question id asked in this line. */ quiz?: string; /** Result of a quiz answer. */ quizResult?: 'correct' | 'wrong' }
export type Conversations = Record<CharacterId, Message[]>
export type Outfit = 'usual' | 'knit' | 'yukata'
export type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean; voice: boolean; effects: boolean; outfits: Partial<Record<CharacterId, Outfit>> }
export type StorageArea = 'preferences' | 'character' | 'conversations' | 'affinities' | 'memories' | 'quiz' | 'profile' | 'recollections' | 'visits' | 'unlocks'
export type StorageResult = 'ok' | 'unavailable' | 'conflict'
/** The person's own settings: how the characters call them. */
export type PlayerProfile = { name: string }
/** What a character remembers about the person, summarized from earlier conversations. */
export type Recollection = { text: string; /** Message count when it was last summarized. */ summarizedAt: number; updatedAt: string }
