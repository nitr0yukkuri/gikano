import { useEffect, useState } from 'react'
import type { CharacterId } from './characters'
import { answerLabel, correctLabel, findQuestion, localDay, markedCode, pickOne, pickQuestion, questionText, quizFor, QUIZ_DAILY_REWARDS, QUIZ_REWARD, type QuizProgress } from './quiz'
import { readQuizProgress, save, type StorageStore } from './storage'
import type { Message, StorageArea, StorageResult } from './types'

type QuizPlayer = (characterId: CharacterId, spoken: string, kind: 'question' | 'correct' | 'wrong') => void

/**
 * Tech quizzes in the conversation. Questions and answers come from
 * shared/quizzes.json (not the AI), so the facts stay correct and no API is
 * called. A correct answer raises affinity a few times a day.
 */
export function useQuiz({ storage, reportStorage, activeId, messages, busy, addLocalLines, changeAffinity, play }: {
  storage: StorageStore
  reportStorage: (area: StorageArea, result: StorageResult) => void
  activeId: CharacterId
  messages: Message[]
  /** A reply is pending or still being revealed. */
  busy: boolean
  addLocalLines: (characterId: CharacterId, line: Message, userText?: string) => void
  changeAffinity: (characterId: CharacterId, delta: number) => void
  play: QuizPlayer
}) {
  const [progress, setProgress] = useState<QuizProgress>(() => readQuizProgress(storage))
  useEffect(() => { reportStorage('quiz', save(storage, 'gikano.quiz.v1', progress)) }, [progress, storage, reportStorage])

  const set = quizFor(activeId)
  const latest = messages.at(-1)
  // The quiz is open while its question is the latest line.
  const current = latest?.role === 'character' && latest.quiz ? findQuestion(activeId, latest.quiz) : null
  const entry = progress[activeId]
  const today = localDay()
  const rewardsLeft = Math.max(0, QUIZ_DAILY_REWARDS - (entry.day === today ? entry.rewarded : 0))

  function start() {
    if (!set || busy || current) return
    const previous = [...messages].reverse().find((message) => message.quiz)?.quiz
    const question = pickQuestion(activeId, entry.solved, previous)
    if (!question) return
    const intro = pickOne(set.reactions.intro)
    addLocalLines(activeId, { role: 'character', text: questionText(intro, question), quiz: question.id })
    play(activeId, `${intro}${question.question}`, 'question')
  }

  function answer(index: number) {
    if (!set || !current || busy) return
    const correct = index === current.answer
    const reaction = pickOne(correct ? set.reactions.correct : set.reactions.wrong)
    const detail = correct ? current.explanation : `正解は${correctLabel(current)}。${current.explanation}`
    const spoken = `${reaction}\n${detail}`
    const text = `${spoken}${markedCode(current)}`
    const streak = correct ? entry.streak + 1 : 0
    const rewarded = entry.day === today ? entry.rewarded : 0
    const rewardable = correct && rewarded < QUIZ_DAILY_REWARDS
    // Every third correct answer in a row adds one more.
    const bonus = rewardable ? QUIZ_REWARD + (streak % 3 === 0 ? 1 : 0) : 0
    addLocalLines(activeId, { role: 'character', text, quizResult: correct ? 'correct' : 'wrong' }, answerLabel(current, index))
    if (bonus) changeAffinity(activeId, bonus)
    setProgress((previous) => ({
      ...previous,
      [activeId]: {
        solved: correct && !previous[activeId].solved.includes(current.id) ? [...previous[activeId].solved, current.id] : previous[activeId].solved,
        day: today,
        rewarded: rewarded + (rewardable ? 1 : 0),
        streak,
      },
    }))
    play(activeId, spoken, correct ? 'correct' : 'wrong')
  }

  return {
    available: Boolean(set),
    current,
    canStart: Boolean(set) && !busy && !current,
    rewardsLeft,
    reward: QUIZ_REWARD,
    solvedCount: entry.solved.length,
    total: set?.questions.length ?? 0,
    progress,
    start,
    answer,
  }
}
