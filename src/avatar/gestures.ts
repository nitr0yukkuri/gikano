import cues from '../../shared/avatar-cues.json'

/** Motion clips exported from Blender as .vrma (public/models/<id>/motions/<name>.vrma). */
export const motionNames = [
  'Idle', 'Listen', 'Aizuchi', 'Nod', 'Talk', 'TalkShort', 'Explain', 'Emphasize', 'Ask', 'Think',
  'Happy', 'Wave', 'Bow', 'Shy', 'Pout', 'Sad', 'Surprised', 'Comfort',
] as const
/** Motions only some characters have (listed in their avatar config as extraMotions). */
export const extraMotionNames = ['Peace', 'Hop', 'Spin', 'Point', 'ArmsCrossed', 'Sigh', 'HandOnHip', 'LookAway', 'HandOnChest', 'PeekIn', 'FreezeReboot', 'Observe'] as const
export type CoreMotionName = (typeof motionNames)[number]
export type ExtraMotionName = (typeof extraMotionNames)[number]
export type MotionName = CoreMotionName | ExtraMotionName
/** Per-character alternatives: when a motion is asked for, one of these plays instead. */
export type MotionVariants = Partial<Record<CoreMotionName, MotionName[]>>

/**
 * Picks the motion a character actually plays: one of her variants for the
 * requested motion (only those that are loaded), or the motion itself.
 */
export function chooseVariant(name: MotionName, variants: MotionVariants | undefined, available: (name: MotionName) => boolean, random = Math.random): MotionName {
  const options = (variants?.[name as CoreMotionName] ?? []).filter(available)
  if (!options.length) return name
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))]
}

const gestureMotions: Record<string, MotionName | null> = {
  talk: null, explain: 'Explain', emphasize: 'Emphasize', ask: 'Ask', nod: 'Nod', happy: 'Happy', shy: 'Shy',
  pout: 'Pout', sad: 'Sad', surprised: 'Surprised', comfort: 'Comfort', think: 'Think', bow: 'Bow', wave: 'Wave',
}

export type ReplyPlan = {
  /** Played once during the line. */
  main: MotionName | null
  /** Played once after the character finishes speaking. */
  after: MotionName | null
  emotion: string
}

const reactions = new Set<MotionName>(['Happy', 'Shy', 'Pout', 'Sad', 'Surprised', 'Comfort', 'Nod', 'Bow'])

/** Text offset where the pointing or speaking gesture should begin. */
export function gestureOffset(text: string, motion: MotionName | null) {
  if (motion !== 'TalkShort' && motion !== 'Explain' && motion !== 'Emphasize' && motion !== 'Ask') return 0
  const clauses = [...text.matchAll(/[^、，,。！？!?…\s][^、，,。！？!?…\n]*/gu)]
  const focus = clauses.find(clause => /^(?:つまり|大事なのは|ポイントは|たとえば|例えば|だから)/u.test(clause[0]))
  const clause = focus ?? (motion === 'Ask' || motion === 'Emphasize' ? clauses.at(-1) : clauses[1] ?? clauses[0])
  return clause?.index ?? 0
}

export function silentMouthLevel(grapheme: string, time: number) {
  if (!/[\p{L}\p{N}]/u.test(grapheme)) return 0
  return 0.16 + 0.26 * Math.abs(Math.sin(time * 13)) + 0.1 * Math.abs(Math.sin(time * 5.3))
}

/**
 * Choose motions for a reply. The AI's gesture comes first; without one, the
 * text and the affinity change decide (see the mapping table in the design doc).
 */
export function planReply({ text, gesture, emotion, affinityDelta }: { text: string; gesture?: string; emotion?: string; affinityDelta: number }): ReplyPlan {
  const trimmed = text.trim()
  let main: MotionName | null = gesture && cues.gestures.includes(gesture) ? gestureMotions[gesture] ?? null : null
  if (!main && !gesture) {
    if (/[？?]$/u.test(trimmed)) main = 'Ask'
    else if (/[！!]$/u.test(trimmed)) main = 'Emphasize'
    else if (trimmed.length >= 70) main = 'Explain'
  }
  let after: MotionName | null = null
  if (!main || !reactions.has(main)) {
    if (affinityDelta >= 5) after = 'Happy'
    else if (affinityDelta >= 3) after = 'Nod'
    else if (affinityDelta <= -3) after = 'Sad'
    else if (affinityDelta <= -1) after = 'Pout'
  }
  if (!main && (!gesture || gesture === 'talk')) {
    if (trimmed.length >= 32) main = 'TalkShort'
    else if (/^(うん|ええ|はい)(?:[、。！…\s]|$)/u.test(trimmed)) {
      main = 'Nod'
      if (after === 'Nod') after = null
    }
  }
  const fallbackEmotion = affinityDelta >= 5 ? 'happy' : affinityDelta <= -3 ? 'sad' : affinityDelta <= -1 ? 'sulky' : 'normal'
  return { main, after, emotion: emotion && cues.emotions.includes(emotion) ? emotion : fallbackEmotion }
}
