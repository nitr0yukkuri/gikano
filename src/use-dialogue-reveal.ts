import { useEffect, useRef, useState } from 'react'
import type { CharacterId } from './characters'

type Playback = { characterId: CharacterId; messageIndex: number; parts: string[] }

function splitGraphemes(text: string): string[] {
  if (typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text), (part) => part.segment)
  }
  return Array.from(text)
}

function baseDelay(previous: string, next: string) {
  return /[。！？!?\n]/u.test(previous) ? 160 : /[、，,]/u.test(previous) ? 85 : previous === '…' && next !== '…' ? 120 : 35
}

export function useDialogueReveal(reduceMotion: boolean) {
  const [playback, setPlayback] = useState<Playback | null>(null)
  const [count, setCount] = useState(0)
  const cue = useRef<{ offset: number; play: () => void } | null>(null)
  const text = playback?.parts.slice(0, count).join('') ?? ''
  // Stretches the reveal so it ends with the character's voice.
  const [scale, setScale] = useState(1)
  const latest = useRef({ playback, count })
  latest.current = { playback, count }

  function start(characterId: CharacterId, messageIndex: number, text: string) {
    cue.current = null
    const parts = splitGraphemes(text)
    setPlayback({ characterId, messageIndex, parts })
    setCount(reduceMotion ? parts.length : Math.min(1, parts.length))
    setScale(1)
  }

  /** Match the remaining reveal to the length of the voice that just started. */
  function pace(durationMs: number) {
    const { playback: current, count: shown } = latest.current
    if (!current || shown >= current.parts.length || !(durationMs > 0)) return
    let estimate = 0
    for (let index = shown; index < current.parts.length; index += 1) estimate += baseDelay(current.parts[index - 1] ?? '', current.parts[index] ?? '')
    if (estimate > 0) setScale(Math.max(0.6, Math.min(3, (durationMs * 0.92) / estimate)))
  }

  function showAll() {
    cue.current = null
    if (playback) setCount(playback.parts.length)
  }

  function onRevealAt(offset: number, play: () => void) {
    cue.current = { offset, play }
  }

  useEffect(() => {
    if (!cue.current || !playback) return
    if (reduceMotion || count >= playback.parts.length) {
      cue.current = null
    } else if (text.length > cue.current.offset) {
      const { play } = cue.current
      cue.current = null
      play()
    }
  }, [playback, count, text, reduceMotion])

  useEffect(() => {
    if (!playback || count >= playback.parts.length) return
    if (reduceMotion) {
      setCount(playback.parts.length)
      return
    }
    const previous = playback.parts[count - 1] ?? ''
    const next = playback.parts[count] ?? ''
    const delay = Math.round(baseDelay(previous, next) * scale)
    const timer = window.setTimeout(() => setCount((value) => Math.min(playback.parts.length, value + 1)), delay)
    return () => window.clearTimeout(timer)
  }, [playback, count, reduceMotion, scale])

  return {
    playback,
    text,
    currentGrapheme: playback?.parts[count - 1] ?? '',
    remaining: playback?.parts.slice(count).join('') ?? '',
    isRevealing: !!playback && count < playback.parts.length,
    start,
    showAll,
    onRevealAt,
    pace,
  }
}

export function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!media) return
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return reduced
}
