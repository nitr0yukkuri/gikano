import { useEffect, useState } from 'react'
import type { CharacterId } from './characters'

type Playback = { characterId: CharacterId; messageIndex: number; parts: string[] }

function splitGraphemes(text: string): string[] {
  if (typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text), (part) => part.segment)
  }
  return Array.from(text)
}

export function useDialogueReveal(reduceMotion: boolean) {
  const [playback, setPlayback] = useState<Playback | null>(null)
  const [count, setCount] = useState(0)

  function start(characterId: CharacterId, messageIndex: number, text: string) {
    const parts = splitGraphemes(text)
    setPlayback({ characterId, messageIndex, parts })
    setCount(reduceMotion ? parts.length : Math.min(1, parts.length))
  }

  function showAll() {
    if (playback) setCount(playback.parts.length)
  }

  useEffect(() => {
    if (!playback || count >= playback.parts.length) return
    if (reduceMotion) {
      setCount(playback.parts.length)
      return
    }
    const previous = playback.parts[count - 1] ?? ''
    const next = playback.parts[count] ?? ''
    const delay = /[。！？!?\n]/u.test(previous) ? 160 : /[、，,]/u.test(previous) ? 85 : previous === '…' && next !== '…' ? 120 : 35
    const timer = window.setTimeout(() => setCount((value) => Math.min(playback.parts.length, value + 1)), delay)
    return () => window.clearTimeout(timer)
  }, [playback, count, reduceMotion])

  return {
    playback,
    text: playback?.parts.slice(0, count).join('') ?? '',
    remaining: playback?.parts.slice(count).join('') ?? '',
    isRevealing: !!playback && count < playback.parts.length,
    start,
    showAll,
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
