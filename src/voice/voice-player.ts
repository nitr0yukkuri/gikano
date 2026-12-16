import type { CharacterId } from '../characters'

type AudioContextClass = typeof AudioContext

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null
  const candidate = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext
  return typeof candidate === 'function' ? candidate : null
}

/**
 * Plays a character's synthesized voice and reports its loudness, which
 * drives the 3D character's mouth (the same idea as rc_say.py's envelope).
 */
export class VoicePlayer {
  private context: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private samples: Float32Array<ArrayBuffer> | null = null
  private source: AudioBufferSourceNode | null = null
  private cache = new Map<string, AudioBuffer>()
  private request = 0
  private smoothed = 0
  speaking = false

  get supported() { return audioContextClass() !== null }

  /** Browsers only allow sound after a click or key press; call this from one. */
  unlock() {
    const AudioContextClass = audioContextClass()
    if (!AudioContextClass) return
    if (!this.context) {
      this.context = new AudioContextClass()
      this.analyser = this.context.createAnalyser()
      this.analyser.fftSize = 1024
      this.samples = new Float32Array(this.analyser.fftSize)
      this.analyser.connect(this.context.destination)
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }

  get unlocked() { return this.context?.state === 'running' }

  stop() {
    this.request += 1
    const source = this.source
    this.source = null
    this.speaking = false
    try { source?.stop() } catch { /* already stopped */ }
  }

  /** Synthesizes and plays a line. Resolves with its length, or null if it was replaced or sound is unavailable. */
  async speak(characterId: CharacterId, text: string, emotion = 'normal'): Promise<{ durationMs: number } | null> {
    if (!this.supported || !text.trim()) return null
    this.unlock()
    const context = this.context
    if (!context || context.state !== 'running') return null
    this.stop()
    const request = this.request
    const key = `${characterId}\n${emotion}\n${text}`
    let buffer = this.cache.get(key)
    if (!buffer) {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, text, emotion }),
      })
      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null)
        const message = typeof data === 'object' && data !== null && typeof (data as { error?: unknown }).error === 'string' ? (data as { error: string }).error : '声を再生できませんでした。'
        throw new Error(message)
      }
      buffer = await context.decodeAudioData(await response.arrayBuffer())
      this.cache.set(key, buffer)
      if (this.cache.size > 30) this.cache.delete(this.cache.keys().next().value!)
    }
    if (request !== this.request || !this.analyser) return null
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(this.analyser)
    source.onended = () => {
      if (this.source === source) { this.source = null; this.speaking = false }
    }
    this.source = source
    this.speaking = true
    source.start()
    return { durationMs: buffer.duration * 1000 }
  }

  /** 0..1 loudness of the voice now playing, smoothed for the mouth. */
  level() {
    if (!this.speaking || !this.analyser || !this.samples) {
      this.smoothed *= 0.75
      return this.smoothed
    }
    this.analyser.getFloatTimeDomainData(this.samples)
    let sum = 0
    for (const value of this.samples) sum += value * value
    const rms = Math.sqrt(sum / this.samples.length)
    const target = Math.min(1, rms / 0.11)
    this.smoothed += (target - this.smoothed) * (target > this.smoothed ? 0.6 : 0.35)
    return this.smoothed
  }
}

export const voicePlayer = new VoicePlayer()

let effectsContext: AudioContext | undefined

export function playClick() {
  const Context = audioContextClass()
  if (!Context) return
  try {
    const ctx = effectsContext ??= new Context()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const tone = ctx.createOscillator()
    const envelope = ctx.createGain()
    const now = ctx.currentTime
    tone.frequency.value = 880
    envelope.gain.setValueAtTime(.035, now)
    envelope.gain.exponentialRampToValueAtTime(.0001, now + .1)
    tone.connect(envelope).connect(ctx.destination)
    tone.start(now)
    tone.stop(now + .11)
  } catch { /* Audio may be disabled in this browser. */ }
}
