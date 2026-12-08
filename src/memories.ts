import milestoneData from '../shared/affinity-milestones.json'
import type { CharacterId } from './characters'

/** A scene unlocked when affinity first reaches `at`. */
export type Milestone = { at: number; title: string; line: string }
/** Unlocked milestone thresholds per character. */
export type Memories = Record<CharacterId, number[]>

const milestones = milestoneData as Record<CharacterId, Milestone[]>

export function milestonesFor(characterId: CharacterId): Milestone[] {
  return [...(milestones[characterId] ?? [])].sort((a, b) => a.at - b.at)
}

/** Milestones reached at this affinity that are not unlocked yet, lowest first. */
export function newlyReached(characterId: CharacterId, affinity: number, unlocked: number[]): Milestone[] {
  return milestonesFor(characterId).filter((milestone) => affinity >= milestone.at && !unlocked.includes(milestone.at))
}

/** The next locked milestone, or null when every memory is unlocked. */
export function nextMilestone(characterId: CharacterId, unlocked: number[]): Milestone | null {
  return milestonesFor(characterId).find((milestone) => !unlocked.includes(milestone.at)) ?? null
}
