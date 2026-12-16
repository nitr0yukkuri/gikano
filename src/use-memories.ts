import { useEffect, useRef, useState } from 'react'
import { characters, type CharacterId } from './characters'
import { milestonesFor, newlyReached, type Memories, type Milestone } from './memories'
import { readMemories, save, type StorageStore } from './storage'
import type { StorageArea, StorageResult } from './types'

export type MemoryCard = { characterId: CharacterId; title: string; index: number; total: number }

/**
 * Unlocks a memory scene the first time a character's affinity reaches a
 * milestone. The scene waits until the current reply has been shown, then
 * the character says the line (with a title card, gesture and voice).
 * Milestones already reached before this feature existed unlock quietly.
 */
export function useMemories({ storage, reportStorage, affinities, activeId, onChat, busy, reduceMotion, addEventMessage, playMemory }: {
  storage: StorageStore
  reportStorage: (area: StorageArea, result: StorageResult) => void
  affinities: Record<CharacterId, number>
  activeId: CharacterId
  onChat: boolean
  /** A reply is pending or still being revealed. */
  busy: boolean
  reduceMotion: boolean
  addEventMessage: (characterId: CharacterId, text: string, title: string) => void
  playMemory: (characterId: CharacterId, text: string, index: number) => void
}) {
  const [memories, setMemories] = useState<Memories>(() => readMemories(storage))
  const [queue, setQueue] = useState<{ characterId: CharacterId; milestone: Milestone }[]>([])
  const [card, setCard] = useState<MemoryCard | null>(null)
  const previous = useRef<Record<CharacterId, number> | null>(null)
  const actions = useRef({ addEventMessage, playMemory })
  actions.current = { addEventMessage, playMemory }

  useEffect(() => { reportStorage('memories', save(storage, 'gikano.memories.v1', memories)) }, [memories, storage, reportStorage])

  useEffect(() => {
    const before = previous.current
    previous.current = affinities
    const unlocked: { characterId: CharacterId; milestone: Milestone }[] = []
    const scenes: typeof unlocked = []
    for (const character of characters) {
      const reached = newlyReached(character.id, affinities[character.id], memories[character.id])
      for (const milestone of reached) {
        unlocked.push({ characterId: character.id, milestone })
        // A chapter has its own scene. Save the milestone in the album without
        // playing a backlog of scenes over the next chat or quiz.
        if (before && onChat && activeId === character.id && affinities[character.id] > before[character.id]) {
          scenes.push({ characterId: character.id, milestone })
        }
      }
    }
    if (!unlocked.length) return
    setMemories((current) => {
      const next = { ...current }
      for (const { characterId, milestone } of unlocked) {
        if (!next[characterId].includes(milestone.at)) next[characterId] = [...next[characterId], milestone.at].sort((a, b) => a - b)
      }
      return next
    })
    if (scenes.length) setQueue((current) => [...current, ...scenes])
  }, [affinities, memories, activeId, onChat])

  const head = queue.find(scene => scene.characterId === activeId)
  useEffect(() => {
    if (!head || !onChat || head.characterId !== activeId || busy) return
    const timer = window.setTimeout(() => {
      const all = milestonesFor(head.characterId)
      const index = all.findIndex((milestone) => milestone.at === head.milestone.at)
      setCard({ characterId: head.characterId, title: head.milestone.title, index, total: all.length })
      actions.current.addEventMessage(head.characterId, head.milestone.line, head.milestone.title)
      actions.current.playMemory(head.characterId, head.milestone.line, index)
      setQueue((current) => current.filter(scene => scene !== head))
    }, reduceMotion ? 250 : 900)
    return () => window.clearTimeout(timer)
  }, [head, onChat, activeId, busy, reduceMotion])

  useEffect(() => {
    if (!card) return
    const timer = window.setTimeout(() => setCard(null), 4200)
    return () => window.clearTimeout(timer)
  }, [card])

  return { memories, card }
}
