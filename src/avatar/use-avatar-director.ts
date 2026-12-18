import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Character, CharacterId } from '../characters'
import type { ConversationEvents, ReplyCue } from '../use-conversation'
import type { useDialogueReveal } from '../use-dialogue-reveal'
import { voicePlayer } from '../voice/voice-player'
import type { AvatarStage } from './AvatarStage'
import { replyMood } from './face'
import { gestureOffset, planReply, silentMouthLevel } from './gestures'
import { speakableText } from '../MessageText'

export type AvatarBinding = {
  attach: (characterId: CharacterId, stage: AvatarStage) => void
  detach: (stage: AvatarStage) => void
  isTalking: () => boolean
  grapheme: () => string
  mouthLevel: (time: number) => number
  /** Petting at a point (CSS pixels within the stage). Returns whether it was on the head. */
  pet: (x: number, y: number, width: number, height: number) => boolean
  /** Turn the 3D character; false when there is nothing to turn. */
  rotate: (radians: number) => boolean
}

/**
 * Connects the conversation to the 3D character: which motion to play,
 * when to speak, and how far the mouth opens. The story and replies are
 * unchanged; this only reacts to the existing conversation events.
 */
export function useAvatarDirector({ active, voiceEnabled, reveal, greeting, onChat }: {
  active: Character
  voiceEnabled: boolean
  reveal: ReturnType<typeof useDialogueReveal>
  /** The opening line, when the conversation has nothing else yet. */
  greeting: string | null
  onChat: boolean
}) {
  const stageRef = useRef<{ id: CharacterId; stage: AvatarStage } | null>(null)
  const revealRef = useRef(reveal)
  revealRef.current = reveal
  const activeRef = useRef(active)
  activeRef.current = active
  const voiceRef = useRef(voiceEnabled)
  voiceRef.current = voiceEnabled
  const greetingRef = useRef(greeting)
  greetingRef.current = greeting
  const waved = useRef(new Set<CharacterId>())
  const [voiceError, setVoiceError] = useState('')

  const canSpeak = (character: Character) => voiceRef.current && character.avatar?.voice === true && voicePlayer.supported
  const currentReveal = () => {
    const current = revealRef.current
    return current.isRevealing && current.playback?.characterId === activeRef.current.id ? current : null
  }

  const speak = useCallback((character: Character, text: string, emotion: string, paceReveal: boolean) => {
    if (!canSpeak(character)) return
    voicePlayer.speak(character.id, speakableText(text), emotion).then((result) => {
      setVoiceError('')
      if (result && paceReveal) revealRef.current.pace(result.durationMs)
    }).catch((error: unknown) => {
      setVoiceError(error instanceof Error ? error.message : '声を再生できませんでした。')
    })
  }, [])

  const binding = useMemo<AvatarBinding>(() => ({
    attach(characterId, stage) {
      stageRef.current = { id: characterId, stage }
      if (waved.current.has(characterId)) return
      waved.current.add(characterId)
      stage.play(['Wave'])
      const character = activeRef.current
      const line = greetingRef.current
      if (line && character.id === characterId && voicePlayer.unlocked) speak(character, line, 'normal', false)
    },
    detach(stage) {
      if (stageRef.current?.stage === stage) stageRef.current = null
    },
    pet(x, y, width, height) {
      const current = stageRef.current
      if (current && current.id === activeRef.current.id) return current.stage.pet(x, y)
      return y < height * 0.32 && Math.abs(x - width / 2) < width * 0.22
    },
    rotate(radians) {
      const current = stageRef.current
      if (!current || current.id !== activeRef.current.id) return false
      current.stage.rotateBy(radians)
      return true
    },
    isTalking: () => voicePlayer.speaking || currentReveal() !== null,
    grapheme: () => currentReveal()?.currentGrapheme ?? '',
    mouthLevel: (time) => {
      if (voicePlayer.speaking) return voicePlayer.level()
      return silentMouthLevel(currentReveal()?.currentGrapheme ?? '', time)
    },
  }), [speak])

  const stageFor = (characterId: CharacterId) => stageRef.current?.id === characterId ? stageRef.current.stage : null

  const events = useMemo<ConversationEvents>(() => ({
    onSend(characterId) {
      voicePlayer.stop()
      const stage = stageFor(characterId)
      stage?.setThinking(true)
      stage?.play(['Aizuchi'])
    },
    onReply(characterId, reply: ReplyCue) {
      const plan = planReply(reply)
      const stage = stageFor(characterId)
      stage?.setThinking(false)
      stage?.express(replyMood(plan, reply.expression))
      const main = plan.main
      const offset = gestureOffset(reply.text, main)
      if (stage && main && offset > 0) {
        stage.play([], plan.after)
        revealRef.current.onRevealAt(offset, () => {
          if (stageFor(characterId) === stage) stage.play([main], plan.after)
        })
      } else {
        stage?.play(main ? [main] : [], plan.after)
      }
      const character = activeRef.current
      if (character.id === characterId) speak(character, reply.text, plan.emotion, true)
    },
    onError(characterId) {
      stageFor(characterId)?.setThinking(false)
    },
  }), [speak])

  /** A memory scene: a shy or happy gesture and the line in a gentle voice. */
  const playMemory = useCallback((characterId: CharacterId, text: string, index: number) => {
    const stage = stageFor(characterId)
    stage?.setThinking(false)
    stage?.express('shy')
    stage?.play([index % 2 === 0 ? 'Shy' : 'Happy'])
    const character = activeRef.current
    if (character.id === characterId) speak(character, text, 'shy', true)
  }, [speak])

  /** Quiz: ask with a gesture, cheer a correct answer, comfort a wrong one. */
  const playQuiz = useCallback((characterId: CharacterId, text: string, kind: 'question' | 'correct' | 'wrong') => {
    const stage = stageFor(characterId)
    stage?.setThinking(false)
    stage?.express(kind === 'correct' ? 'happy' : 'calm')
    stage?.play([kind === 'question' ? 'Ask' : kind === 'correct' ? 'Happy' : 'Comfort'])
    const character = activeRef.current
    if (character.id === characterId) speak(character, text, kind === 'correct' ? 'happy' : kind === 'wrong' ? 'calm' : 'normal', true)
  }, [speak])

  /** Coming back: a wave for a normal greeting, a pout when she noticed another girl. */
  const playGreeting = useCallback((characterId: CharacterId, text: string, kind: string) => {
    const stage = stageFor(characterId)
    stage?.setThinking(false)
    stage?.express(kind === 'afterOther' ? 'jealous' : kind === 'night' ? 'sleepy' : 'happy')
    stage?.play([kind === 'afterOther' ? 'Pout' : kind === 'returning' ? 'Surprised' : 'Wave'])
    const character = activeRef.current
    if (character.id === characterId) speak(character, text, kind === 'afterOther' ? 'sulky' : kind === 'night' ? 'calm' : 'happy', true)
  }, [speak])

  const setComposerFocus = useCallback((focused: boolean) => {
    stageRef.current?.stage.setListening(focused)
  }, [])

  // Sound may only start after the person clicks or types.
  useEffect(() => {
    if (!voiceEnabled) return
    const unlock = () => voicePlayer.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [voiceEnabled])

  // Stop talking when switching characters, leaving the chat or turning the voice off.
  useEffect(() => { voicePlayer.stop() }, [active.id, onChat, voiceEnabled])
  useEffect(() => { setVoiceError('') }, [active.id, voiceEnabled])

  return { binding, events, setComposerFocus, playMemory, playQuiz, playGreeting, voiceError }
}
