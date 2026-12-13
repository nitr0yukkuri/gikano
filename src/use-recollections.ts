import { useEffect, useRef, useState } from 'react'
import { prepareChatHistory } from './chat-history'
import type { CharacterId } from './characters'
import { MAX_RECOLLECTION_CHARS, readRecollections, save, type StorageStore } from './storage'
import type { Conversations, Recollection, StorageArea, StorageResult } from './types'

/** Summarize after this many new lines, or this many when leaving a character. */
export const RECOLLECT_AFTER = 10
export const RECOLLECT_ON_LEAVE = 4

/**
 * Keeps a short note of what each character remembers about the person, so
 * she can recall it beyond the last 20 lines sent with each reply. The note is
 * written by the AI from the conversation and kept in this browser only.
 */
export function useRecollections({ storage, reportStorage, conversations, activeId, pending }: {
  storage: StorageStore
  reportStorage: (area: StorageArea, result: StorageResult) => void
  conversations: Conversations
  activeId: CharacterId
  pending: boolean
}) {
  const [recollections, setRecollections] = useState<Partial<Record<CharacterId, Recollection>>>(() => readRecollections(storage))
  const inFlight = useRef(new Set<CharacterId>())
  const latest = useRef({ conversations, recollections })
  latest.current = { conversations, recollections }
  const previousActive = useRef(activeId)

  useEffect(() => { reportStorage('recollections', save(storage, 'gikano.recollections.v1', recollections)) }, [recollections, storage, reportStorage])

  function summarize(characterId: CharacterId) {
    if (inFlight.current.has(characterId)) return
    const lines = latest.current.conversations[characterId].filter((message) => !message.pendingValidation)
    const count = lines.length
    if (!lines.some((message) => message.role === 'user')) return
    inFlight.current.add(characterId)
    const previous = latest.current.recollections[characterId]?.text ?? ''
    const done = (text: string | null) => {
      inFlight.current.delete(characterId)
      // On failure keep the old note and wait for the next batch of lines before trying again.
      setRecollections((current) => ({
        ...current,
        [characterId]: { text: text ?? current[characterId]?.text ?? '', summarizedAt: count, updatedAt: text === null ? current[characterId]?.updatedAt ?? '' : new Date().toISOString() },
      }))
    }
    fetch('/api/recollection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterId, previous, messages: prepareChatHistory(lines) }),
    }).then(async (response) => {
      const data: unknown = await response.json().catch(() => null)
      const text = response.ok && typeof data === 'object' && data !== null && typeof (data as { recollection?: unknown }).recollection === 'string'
        ? (data as { recollection: string }).recollection.slice(0, MAX_RECOLLECTION_CHARS)
        : null
      done(text)
    }).catch(() => done(null))
  }

  // Only while talking: opening the app or switching to a character does not start a summary.
  const seenCounts = useRef(new Map<CharacterId, number>())
  const activeCount = conversations[activeId].filter((message) => !message.pendingValidation).length
  useEffect(() => {
    const seen = seenCounts.current.get(activeId)
    seenCounts.current.set(activeId, activeCount)
    if (seen === undefined || activeCount <= seen || pending) return
    const since = activeCount - (recollections[activeId]?.summarizedAt ?? 0)
    if (since >= RECOLLECT_AFTER) summarize(activeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, activeCount, pending])

  // Leaving a character: remember what was said since the last note.
  useEffect(() => {
    const left = previousActive.current
    previousActive.current = activeId
    if (left === activeId) return
    const count = latest.current.conversations[left].filter((message) => !message.pendingValidation).length
    if (count - (latest.current.recollections[left]?.summarizedAt ?? 0) >= RECOLLECT_ON_LEAVE) summarize(left)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  function forget(characterId: CharacterId) {
    const count = latest.current.conversations[characterId].length
    setRecollections((current) => ({ ...current, [characterId]: { text: '', summarizedAt: count, updatedAt: new Date().toISOString() } }))
  }

  return { recollections, forget }
}
