import { useEffect, useState } from 'react'
import type { CharacterId } from './characters'
import { readUnlocks, save, type StorageStore } from './storage'
import type { Message, StorageArea, StorageResult } from './types'
import { HIDDEN_CHARACTER, meetsUnlock } from './unlocks'

/**
 * Keeps the hidden heroine locked until the condition is met, then shows a
 * one-time notice. People who already talked with her stay unlocked quietly.
 */
export function useUnlocks({ storage, reportStorage, memories, quizSolved, hiddenConversation }: {
  storage: StorageStore
  reportStorage: (area: StorageArea, result: StorageResult) => void
  memories: Partial<Record<CharacterId, number[]>>
  quizSolved: Partial<Record<CharacterId, number>>
  hiddenConversation: Message[]
}) {
  const [unlocks, setUnlocks] = useState(() => {
    const saved = readUnlocks(storage)
    if (!saved[HIDDEN_CHARACTER] && hiddenConversation.some((message) => message.role === 'user')) return { ...saved, [HIDDEN_CHARACTER]: new Date().toISOString() }
    return saved
  })
  const [notice, setNotice] = useState(false)
  const unlocked = Boolean(unlocks[HIDDEN_CHARACTER])
  const met = meetsUnlock({ memories, quizSolved })

  useEffect(() => { reportStorage('unlocks', save(storage, 'gikano.unlocks.v1', unlocks)) }, [unlocks, storage, reportStorage])

  useEffect(() => {
    if (unlocked || !met) return
    setUnlocks((current) => ({ ...current, [HIDDEN_CHARACTER]: new Date().toISOString() }))
    setNotice(true)
  }, [unlocked, met])

  return {
    unlocks,
    isLocked: (id: CharacterId) => id === HIDDEN_CHARACTER && !unlocked,
    notice,
    dismissNotice: () => setNotice(false),
  }
}
