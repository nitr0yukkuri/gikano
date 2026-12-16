import { useEffect, useRef, useState } from 'react'
import { characters, type CharacterId } from './characters'
import { chooseGreeting, greetingLine, lastPartner, type GreetingKind, type Visits } from './greetings'
import { readVisits, save, type StorageStore } from './storage'
import type { Message, StorageArea, StorageResult } from './types'
import type { ending } from './story'

/** After a jealous greeting, don't repeat it for this long. */
const JEALOUS_COOLDOWN_MS = 2 * 60 * 60 * 1000

/**
 * When the person opens a character's chat again, she says a line that fits the
 * time of day, how long they've been away, or that they just came from another girl.
 */
export function useGreetings({ storage, reportStorage, activeId, messages, visible, idle, playerName, rustEnding, addLocalLines, play }: {
  storage: StorageStore
  reportStorage: (area: StorageArea, result: StorageResult) => void
  activeId: CharacterId
  messages: Message[]
  /** Chat is on screen and the title is closed. */
  visible: boolean
  /** Nothing is being sent or said. */
  idle: boolean
  playerName?: string
  rustEnding: ReturnType<typeof ending>
  addLocalLines: (characterId: CharacterId, line: Message) => void
  play: (characterId: CharacterId, text: string, kind: GreetingKind) => void
}) {
  const [visits, setVisits] = useState<Visits>(() => readVisits(storage))
  const visitsRef = useRef(visits)
  visitsRef.current = visits
  // One greeting per time the chat is opened with a character.
  const handled = useRef<CharacterId | null>(null)

  useEffect(() => { reportStorage('visits', save(storage, 'gikano.visits.v1', visits)) }, [visits, storage, reportStorage])

  useEffect(() => {
    if (!visible) {
      handled.current = null
      return
    }
    if (!idle || handled.current === activeId) return
    handled.current = activeId
    const latest = messages.at(-1)
    if (!latest || latest.quiz || latest.role === 'user') return
    const now = Date.now()
    const visit = visitsRef.current[activeId]
    const jealousAt = visit?.jealousAt ? Date.parse(visit.jealousAt) : 0
    const result = activeId === 'rust' ? rustEnding : null
    const firstAfterEnding = result && !messages.some(message => message.event === '夜桜の帰り道')
    const kind = firstAfterEnding ? 'returning' : chooseGreeting(activeId, visitsRef.current, now, {
      jealous: result !== '親友' && !(now - jealousAt < JEALOUS_COOLDOWN_MS),
    })
    if (!kind) return
    const other = kind === 'afterOther' ? lastPartner(visitsRef.current, activeId)?.characterId : undefined
    const text = firstAfterEnding
      ? result === '恋人' ? 'さっきは緊張して言えなかったけど……今度は私から、デートに誘ってもいい？' : 'あのしおり、大事にするね。ねえ、今度はどんな本を交換しようか。'
      : greetingLine(activeId, kind, { name: playerName, other })
    const character = characters.find((item) => item.id === activeId)!
    const choices = result === '恋人' ? ['次のデートはどこに行こう？', '手をつないで帰ろう']
      : result === '親友' ? ['好きな本を教えて', 'また図書室で勉強しよう'] : character.openingChoices
    addLocalLines(activeId, { role: 'character', text, choices, ...(firstAfterEnding ? { event: '夜桜の帰り道' } : {}) })
    play(activeId, text, kind)
    const stamp = new Date(now).toISOString()
    setVisits((current) => ({ ...current, [activeId]: { ...current[activeId], greetedAt: stamp, ...(kind === 'afterOther' ? { jealousAt: stamp } : {}) } }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, idle, activeId])

  function markTalked(characterId: CharacterId) {
    const stamp = new Date().toISOString()
    setVisits((current) => ({ ...current, [characterId]: { ...current[characterId], talkedAt: stamp } }))
  }

  return { visits, markTalked }
}
