import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const sharedDirectory = fileURLToPath(new URL('../shared/', import.meta.url))
const readSharedJson = (name) => JSON.parse(readFileSync(resolve(sharedDirectory, name), 'utf8'))
// This registry is shared with the client; never accept a prompt from the browser.
export function readProfiles() {
  const profiles = readSharedJson('character-profiles.json')
  const names = readSharedJson('character-names.json')
  return Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, { ...profile, name: names[id] }]))
}

export const affinityPolicy = readSharedJson('affinity-policy.json')
export const chatLimits = readSharedJson('chat-limits.json')
export const avatarCues = readSharedJson('avatar-cues.json')
export const voiceConfig = readSharedJson('voice-config.json')
/**
 * The voice settings as they are now on disk. The dev server keeps running while
 * voices are added or changed, so the voice route reads this on every request.
 */
export function readVoiceConfig() {
  try { return readSharedJson('voice-config.json') } catch { return voiceConfig }
}
