import { useEffect, useRef, useState, type RefObject } from 'react'
import { completeEpisode, readStory } from './story'
import { localDay } from './quiz'
import affinityPolicy from '../shared/affinity-policy.json'
import chatLimits from '../shared/chat-limits.json'
import { prepareChatHistory } from './chat-history'
import type { Character, CharacterId } from './characters'
import { readAffinities, readConversations, save, saveConversations, type StorageStore } from './storage'
import type { Conversations, Message, StorageArea, StorageResult } from './types'
import type { useDialogueReveal } from './use-dialogue-reveal'

function filterChoices(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((choice): choice is string => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 30).slice(0, 3) : []
}

function parseRedactedIndices(value: string | null | undefined, count: number): Set<number> | null {
  if (value === 'none') return new Set()
  if (!value || !/^\d+(?:,\d+)*$/.test(value)) return null
  const indices = value.split(',').map(Number)
  return indices.every((index) => Number.isSafeInteger(index) && index >= 0 && index < count - 1) ? new Set(indices) : null
}

export type ReplyCue = { text: string; affinityDelta: number; gesture?: string; emotion?: string; expression?: string }
export type ConversationEvents = {
  onSend?: (characterId: CharacterId) => void
  onReply?: (characterId: CharacterId, reply: ReplyCue) => void
  onError?: (characterId: CharacterId) => void
  /** Extra data sent with each reply request: the person's name, remembered notes and so on. */
  getContext?: (characterId: CharacterId) => Record<string, unknown> | undefined
}

export function useConversation(activeId: CharacterId, active: Character, reveal: ReturnType<typeof useDialogueReveal>, chatPinnedRef: RefObject<boolean>, storage: StorageStore, reportStorage: (area: StorageArea, result: StorageResult) => void, events: ConversationEvents = {}) {
  const [conversations, setConversations] = useState<Conversations>(() => readConversations(storage))
  // Commit the choice and its first-clear reward together, including on retry.
  const [{ affinities, story, storyDay }, setProgress] = useState(() => ({
    affinities: readAffinities(storage), ...readStory(storage.read('gikano.affinities.v1')),
  }))
  function finishEpisode(index: number, choice: number) {
    const day = localDay()
    setProgress(previous => completeEpisode(previous, index, choice, day))
  }
  const saveProgress = () => save(storage, 'gikano.affinities.v1', story.length ? { ...affinities, rustStory: story, rustStoryDay: storyDay } : affinities)
  const [drafts, setDrafts] = useState<Partial<Record<CharacterId, string>>>({})
  const [pendingByCharacter, setPendingByCharacter] = useState<Partial<Record<CharacterId, boolean>>>({})
  const [errors, setErrors] = useState<Partial<Record<CharacterId, string>>>({})
  const [announcement, setAnnouncement] = useState('')
  const pendingRef = useRef(new Set<CharacterId>())
  const activeIdRef = useRef(activeId)
  activeIdRef.current = activeId
  const draft = drafts[activeId] ?? ''
  const pending = pendingByCharacter[activeId] === true
  const activeReveal = reveal.playback?.characterId === activeId ? reveal.playback : null
  const latestMessage = conversations[activeId].at(-1)
  const showChoices = !conversations[activeId].some((message) => message.role === 'user')
  const choices = !pending && !(activeReveal && reveal.isRevealing) && latestMessage?.role === 'character'
    ? showChoices && !latestMessage.choices ? active.openingChoices : filterChoices(latestMessage.choices)
    : []

  function setDraft(value: string) {
    setDrafts((previous) => ({ ...previous, [activeId]: value }))
  }

  useEffect(() => { reportStorage('conversations', saveConversations(storage, conversations)) }, [conversations, storage, reportStorage])
  useEffect(() => { reportStorage('affinities', saveProgress()) }, [affinities, story, storyDay, storage, reportStorage])

  async function sendText(text: string, source: 'draft' | 'choice' | 'retry' = 'draft') {
    const characterId = activeId
    if (pendingRef.current.has(characterId)) return
    reveal.showAll()
    const history = source === 'retry' ? conversations[characterId] : [...conversations[characterId], { role: 'user' as const, text }]
    pendingRef.current.add(characterId)
    chatPinnedRef.current = true
    setPendingByCharacter((previous) => ({ ...previous, [characterId]: true }))
    setErrors((previous) => ({ ...previous, [characterId]: '' }))
    if (source !== 'retry') {
      setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], { role: 'user', text, pendingValidation: true }] }))
    } else {
      setConversations((previous) => ({ ...previous, [characterId]: previous[characterId].map((message, index) => index === history.length - 1 && (!message.validated || message.text.length > chatLimits.maxUserMessageChars) ? { ...message, pendingValidation: true } : message) }))
    }
    if (source === 'draft') setDraft('')
    events.onSend?.(characterId)
    try {
      const prepared = prepareChatHistory(history)
      const historyStart = history.length - prepared.length
      if (prepared.at(-1)?.content !== history.at(-1)?.text) {
        throw new Error('発言が長すぎます。短くして送ってください。')
      }
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, affinity: affinities[characterId], messages: prepared, ...(events.getContext?.(characterId) ? { context: events.getContext(characterId) } : {}) }),
      })
      const data: unknown = await response.json().catch(() => null)
      if (typeof data !== 'object' || data === null) throw new Error('返事を受け取れませんでした。')
      const result = data as { text?: unknown; error?: unknown; code?: unknown; affinityDelta?: unknown; choices?: unknown; gesture?: unknown; emotion?: unknown; expression?: unknown }
      if (result.code === 'sensitive_input') {
        setConversations((previous) => ({ ...previous, [characterId]: previous[characterId].filter((_, index) => index !== history.length - 1) }))
      } else if (response.headers?.get('X-Conversation-Validated') === '1') {
        const redacted = parseRedactedIndices(response.headers.get('X-Conversation-Redacted'), prepared.length)
        setConversations((previous) => ({ ...previous, [characterId]: previous[characterId].map((message, index) => {
          const preparedIndex = index - historyStart
          if (preparedIndex < 0 || preparedIndex >= prepared.length) return message
          if (redacted?.has(preparedIndex)) {
            return { role: message.role, text: '（秘密情報を含むため非表示にしました）', validated: true }
          }
          const currentInput = index === history.length - 1 && prepared[preparedIndex].content === message.text
          const checkedHistory = redacted !== null && message.pendingValidation && prepared[preparedIndex].content === message.text
          if (!currentInput && !checkedHistory) return message
          const { pendingValidation: _pendingValidation, ...validated } = message
          return { ...validated, validated: true }
        }) }))
      }
      if (!response.ok || typeof result.text !== 'string' || !result.text.trim()) {
        throw new Error(typeof result.error === 'string' ? result.error : '返事を受け取れませんでした。')
      }
      if (response.headers?.get('X-Conversation-Validated') !== '1') {
        throw new Error('発言の確認ができませんでした。もう一度お試しください。')
      }
      const reply = result.text
      const replyChoices = filterChoices(result.choices)
      // A background reply must not interrupt the currently visible character.
      if (activeIdRef.current === characterId) {
        reveal.start(characterId, history.length, reply)
        setAnnouncement(`${active.name}: ${reply}`)
      }
      setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], { role: 'character', text: reply, choices: replyChoices }] }))
      const delta = result.affinityDelta
      if (typeof delta === 'number' && Number.isInteger(delta) && delta >= -affinityPolicy.maxDelta && delta <= affinityPolicy.maxDelta) {
        changeAffinity(characterId, delta)
      }
      if (activeIdRef.current === characterId) {
        events.onReply?.(characterId, {
          text: reply,
          affinityDelta: typeof delta === 'number' && Number.isInteger(delta) ? delta : 0,
          gesture: typeof result.gesture === 'string' ? result.gesture : undefined,
          expression: typeof result.expression === 'string' ? result.expression : undefined,
          emotion: typeof result.emotion === 'string' ? result.emotion : undefined,
        })
      }
    } catch (error) {
      // Keep the failed message in history so it stays visible and can be retried.
      setErrors((previous) => ({ ...previous, [characterId]: error instanceof Error ? error.message : '通信に失敗しました。' }))
      events.onError?.(characterId)
    } finally {
      pendingRef.current.delete(characterId)
      setPendingByCharacter((previous) => ({ ...previous, [characterId]: false }))
    }
  }

  /**
   * Adds lines that do not go through the AI (quiz questions and answers):
   * an optional line from the person, then the character's line, revealed as usual.
   */
  function addLocalLines(characterId: CharacterId, line: Message, userText?: string) {
    const current = conversations[characterId]
    const added: Message[] = [...(userText ? [{ role: 'user' as const, text: userText, validated: true }] : []), { ...line, validated: true }]
    if (activeIdRef.current === characterId) {
      chatPinnedRef.current = true
      reveal.start(characterId, current.length + added.length - 1, line.text)
      setAnnouncement(`${active.name}: ${line.text}`)
    }
    setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], ...added] }))
  }

  /** Changes affinity within the allowed range (used by quiz rewards). */
  function changeAffinity(characterId: CharacterId, delta: number) {
    setProgress(previous => ({
      ...previous,
      affinities: { ...previous.affinities, [characterId]: Math.max(affinityPolicy.min, Math.min(affinityPolicy.max, previous.affinities[characterId] + delta)) },
    }))
  }

  /** Adds a memory scene line from the character (it keeps the previous reply's choices). */
  function addEventMessage(characterId: CharacterId, text: string, title: string) {
    const current = conversations[characterId]
    const last = current.at(-1)
    const carried = last?.role === 'character' ? last.choices : undefined
    if (activeIdRef.current === characterId) {
      reveal.start(characterId, current.length, text)
      setAnnouncement(`思い出「${title}」: ${text}`)
    }
    setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], { role: 'character', text, event: title, validated: true, ...(carried?.length ? { choices: carried } : {}) }] }))
  }

  return { conversations, affinities, story, storyDay, finishEpisode, saveProgress, errors, announcement, draft, pending, rustPending: Boolean(pendingByCharacter.rust), activeReveal, latestMessage, choices, setDraft, sendText, addEventMessage, addLocalLines, changeAffinity }
}
