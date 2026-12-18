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
  c: { smile: .54, blush: .65, away: -.85 },
  assembly: { smile: .63, blush: .5, away: .35 },
}

type Activity = 'idle' | 'listening' | 'thinking' | 'talking'

export function expression(id: CharacterId, affinity: number, mood: Mood, peace: number, pet: number,
  activity: Activity = 'idle', time?: number) {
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
  const warmth = .61 + .29 * Math.max(0, affinity - 20) / 80
  // A soft smile comes and goes independently of the blink and speech rhythms.
  const phase = time === undefined ? 0 : time + style.away * 3
  const lift = time === undefined ? 0 : .105 * Math.sin(phase * 1.15) + .065 * Math.sin(phase * 1.83)
  const thinking = activity === 'thinking'
  const listening = activity === 'listening'
  const interest = thinking ? -.12 : listening ? .12 : activity === 'talking' ? .08 : 0
  const restingSmile = Math.min(.96, Math.max(.52, warmth + interest + lift)) * style.smile
  let smile = Math.max(restingSmile, peace * (.89 + lift * .6), pet * .4)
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
  const relaxed = neutral && !stern
  if (relaxed) {
    lids = (love ? .2 : listening ? .04 : .12) + lift * .22
    brow = (thinking ? .38 : listening ? .28 : .12) + lift * .65
  }
  const glance = time === undefined ? 0 : Math.max(0, Math.sin(phase * .89)) ** 4
  const blush = shy || love ? style.blush : Math.max(relaxed ? warmth * style.blush * .72 : 0, smile * .4, pet)
  return {
    smile, blush, lids,
    wink: joy || (relaxed && !listening && !thinking) ? 1 : 0,
    brow,
    gaze: shy || pout ? style.away : relaxed ? style.away * (thinking ? .55 : listening ? 0 : glance * .32) : 0,
    up: mood === 'pleading' ? 1 : shy ? -.6 : relaxed && thinking ? .45 : 0,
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
