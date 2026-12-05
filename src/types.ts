import type { CharacterId } from './characters'

export type Page = 'chat' | 'characters' | 'profile' | 'settings'
export type Message = { role: 'character' | 'user'; text: string; choices?: string[] }
export type Conversations = Record<CharacterId, Message[]>
export type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean }
