import cues from '../../shared/avatar-cues.json'
import type { CharacterId } from '../characters'
import type { MotionName, ReplyPlan } from './gestures'

export type Mood = 'normal' | 'calm' | 'happy' | 'shy' | 'sad' | 'sulky' | 'surprised' |
  'angry' | 'jealous' | 'confused' | 'proud' | 'love' | 'sleepy' | 'pleading'

export function replyMood(plan: ReplyPlan, special?: string): Mood {
  if (special && cues.expressions.includes(special)) return special as Mood
  if (plan.emotion !== 'normal') return plan.emotion as Mood
  const gestures: Partial<Record<MotionName, Mood>> = { Happy: 'happy', Sad: 'sad', Shy: 'shy', Pout: 'sulky', Surprised: 'surprised' }
  return (plan.main && gestures[plan.main]) || 'normal'
}

const personalities = {
  rust: { smile: .68, blush: 1, away: .9 },
  javascript: { smile: 1, blush: .72, away: -.45 },
  c: { smile: .43, blush: .65, away: -.85 },
  assembly: { smile: .55, blush: .5, away: .35 },
}

function idleWarmth(affinity: number) {
  if (affinity >= 100) return .83
  if (affinity >= 80) return .48
  if (affinity >= 60) return .3
  if (affinity >= 40) return .16
  return 0
}

export function expression(id: CharacterId, affinity: number, mood: Mood, peace: number, pet: number) {
  const style = personalities[id]
  const max = affinity >= 100
  const neutral = mood === 'normal' || mood === 'calm'
  const shy = mood === 'shy'
  const joy = mood === 'happy' || mood === 'love'
  const love = mood === 'love' || (max && neutral)
  const surprised = mood === 'surprised' || mood === 'confused'
  const sad = mood === 'sad' || mood === 'pleading'
  const pout = mood === 'sulky' || mood === 'jealous'
  const stern = mood === 'angry' || (affinity < 20 && neutral)
  const warmth = idleWarmth(affinity)
  let smile = Math.max(warmth * style.smile, peace, pet * .4)
  if (joy || shy || mood === 'proud') smile = style.smile * (shy ? .58 : 1)
  if (sad || pout || stern) smile = pout ? -.45 : -.75
  if (surprised || mood === 'sleepy') smile = 0
  let lids = 0
  if (mood === 'sleepy') lids = .72
  else if (stern || pout) lids = id === 'c' ? .46 : .29
  else if (joy || love) lids = id === 'javascript' ? 0 : .22
  else if (shy) lids = .32
  let brow = 0
  if (surprised) brow = 1
  else if (sad) brow = .7
  else if (stern || pout) brow = -1
  else if (shy) brow = .4
  const blush = shy || love ? style.blush : Math.max(affinity >= 60 && neutral ? warmth * .8 : 0, smile * .4, pet)
  return {
    smile, blush, lids,
    wink: (neutral && !stern) || joy ? 1 : 0,
    brow,
    gaze: shy || pout ? style.away : 0,
    up: mood === 'pleading' ? 1 : shy ? -.6 : 0,
    puff: pout ? 1 : 0,
    round: surprised ? 1 : pout ? .52 : 0,
    smirk: mood === 'proud' ? 1 : 0,
    tear: mood === 'sad' ? 1 : mood === 'pleading' ? .35 : 0,
    heart: love && id === 'javascript' ? 1 : 0,
    glow: id === 'assembly' && (love || mood === 'jealous') ? 1 : 0,
    confused: mood === 'confused' ? 1 : 0,
  }
}

// The text reveal is paced with the voice. Use kana to refine the audio envelope.
export function vowelWidth(char: string) {
  const code = char.charCodeAt(0)
  const kana = code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 96) : char
  if (!kana) return 1
  if ('いぃきぎしじちぢにひびぴみり'.includes(kana)) return 1.35
  if ('えぇけげせぜてでねへべぺめれ'.includes(kana)) return 1.18
  if ('うぅくぐすずつづぬふぶぷむゆゅる'.includes(kana)) return .6
  if ('おぉこごそぞとどのほぼぽもよょろを'.includes(kana)) return .79
  return 1
}
