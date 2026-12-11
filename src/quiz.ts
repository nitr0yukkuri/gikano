import quizData from '../shared/quizzes.json'
import type { CharacterId } from './characters'

export type QuizQuestion = {
  id: string
  concept: string
  question: string
  language?: string
  code?: string
  options: string[]
  answer: number
  explanation: string
}
export type QuizSet = { reactions: { intro: string[]; correct: string[]; wrong: string[] }; questions: QuizQuestion[] }
/** Per character: questions answered correctly, and today's affinity bonuses. */
export type QuizProgress = Record<CharacterId, { solved: string[]; day: string; rewarded: number; streak: number }>

/** A correct answer raises affinity by this much, up to `QUIZ_DAILY_REWARDS` times a day per character. */
export const QUIZ_REWARD = 2
export const QUIZ_DAILY_REWARDS = 3

const sets = quizData as Partial<Record<CharacterId, QuizSet>>

export function quizFor(characterId: CharacterId): QuizSet | null {
  return sets[characterId] ?? null
}

export function findQuestion(characterId: CharacterId, id: string): QuizQuestion | null {
  return quizFor(characterId)?.questions.find((question) => question.id === id) ?? null
}

export function pickOne<T>(items: T[], random = Math.random): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]
}

/** Prefers questions not yet answered correctly, and never repeats the previous one when there is a choice. */
export function pickQuestion(characterId: CharacterId, solved: string[], previousId?: string, random = Math.random): QuizQuestion | null {
  const questions = quizFor(characterId)?.questions ?? []
  if (!questions.length) return null
  const fresh = questions.filter((question) => !solved.includes(question.id) && question.id !== previousId)
  const others = questions.filter((question) => question.id !== previousId)
  return pickOne(fresh.length ? fresh : others.length ? others : questions, random)
}

/** The character's line: intro, question and, when there is one, the code. */
export function questionText(intro: string, question: QuizQuestion) {
  const code = question.code ? `\n\`\`\`${question.language ?? ''}\n${question.code}\n\`\`\`` : ''
  return `${intro}\n${question.question}${code}`
}

/** Local calendar day, so the daily bonus resets at the person's midnight. */
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
