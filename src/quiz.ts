import quizData from '../shared/quizzes.json'
import type { CharacterId } from './characters'

export type QuizQuestion = {
  id: string
  /** `choice` (default): pick one of `options`. `spot`: tap the line of `code` at index `answer`. */
  kind?: 'choice' | 'spot'
  concept: string
  question: string
  language?: string
  code?: string
  options?: string[]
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

const fence = (language: string | undefined, code: string) => `\n\`\`\`${language ?? ''}\n${code}\n\`\`\``

export function codeLines(question: QuizQuestion) {
  return (question.code ?? '').split('\n')
}

/**
 * The character's line: intro, question and the code. For `spot` questions the
 * code is shown as tappable lines instead, so it is left out of the line.
 */
export function questionText(intro: string, question: QuizQuestion) {
  const code = question.code && question.kind !== 'spot' ? fence(question.language, question.code) : ''
  return `${intro}\n${question.question}${code}`
}

/** What the person "said" when choosing an answer. */
export function answerLabel(question: QuizQuestion, index: number) {
  if (question.kind === 'spot') return `${index + 1} 行目: \`${codeLines(question)[index]?.trim() ?? ''}\``
  return question.options?.[index] ?? ''
}

/** The correct answer, in words, for explanations after a wrong answer. */
export function correctLabel(question: QuizQuestion) {
  return question.kind === 'spot' ? `${question.answer + 1} 行目` : `「${question.options?.[question.answer] ?? ''}」`
}

/** For `spot` questions: the code again with the problem line marked, shown with the result. */
export function markedCode(question: QuizQuestion) {
  if (question.kind !== 'spot' || !question.code) return ''
  const comment = question.language === 'nasm' ? ';' : '//'
  const lines = codeLines(question).map((line, index) => index === question.answer ? `${line}  ${comment} ← ここ` : line)
  return fence(question.language, lines.join('\n'))
}

/** Local calendar day, so the daily bonus resets at the person's midnight. */
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
