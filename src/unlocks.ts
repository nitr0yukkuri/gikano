import type { CharacterId } from './characters'

/** Assembly sleeps until the person has grown close to someone else or learned enough. */
export const HIDDEN_CHARACTER: CharacterId = 'assembly'
export const UNLOCK_MEMORIES = 2
export const UNLOCK_QUIZ = 8
export const UNLOCK_HINT = `ほかの子との思い出を${UNLOCK_MEMORIES}つ集めるか、クイズに${UNLOCK_QUIZ}問正解すると……`

export function meetsUnlock({ memories, quizSolved }: { memories: Partial<Record<CharacterId, number[]>>; quizSolved: Partial<Record<CharacterId, number>> }) {
  const others = (Object.keys(memories) as CharacterId[]).filter((id) => id !== HIDDEN_CHARACTER)
  if (others.some((id) => (memories[id]?.length ?? 0) >= UNLOCK_MEMORIES)) return true
  const solved = (Object.keys(quizSolved) as CharacterId[]).filter((id) => id !== HIDDEN_CHARACTER).reduce((sum, id) => sum + (quizSolved[id] ?? 0), 0)
  return solved >= UNLOCK_QUIZ
}
