import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Character } from '../characters'
import type { AvatarBinding } from './use-avatar-director'

function supportsWebGL() {
  if (typeof window === 'undefined' || typeof window.WebGL2RenderingContext === 'undefined') return false
  try { return document.createElement('canvas').getContext('webgl2') !== null } catch { return false }
}

/** Shows the character's 3D model; keeps the still image until it is ready or if 3D is unavailable. */
export function AvatarView({ affinity, character, binding, reduceMotion, fullBody, onReadyChange, fallback }: { affinity: number; character: Character; binding: AvatarBinding; reduceMotion: boolean; fullBody: boolean; onReadyChange: (ready: boolean) => void; fallback: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<import('./AvatarStage').AvatarStage | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(() => supportsWebGL() ? 'loading' : 'failed')
  const config = character.avatar

  useEffect(() => {
    const canvas = canvasRef.current
    if (!config || !canvas || !supportsWebGL()) { setStatus('failed'); return }
    let cancelled = false
    let stage: import('./AvatarStage').AvatarStage | null = null
    setStatus('loading')
    import('./AvatarStage').then(async ({ AvatarStage }) => {
      if (cancelled) return
      stage = new AvatarStage(canvas, { characterId: character.id, config, reduceMotion, isTalking: binding.isTalking, grapheme: binding.grapheme, mouthLevel: binding.mouthLevel })
      await stage.load()
      if (cancelled) return
      stageRef.current = stage
      setStatus('ready')
      binding.attach(character.id, stage)
      onReadyChange(true)
    }).catch((error: unknown) => {
      console.warn('3D character could not be shown', error)
      if (!cancelled) setStatus('failed')
    })
    return () => {
      cancelled = true
      if (stage) binding.detach(stage)
      stage?.dispose()
      stageRef.current = null
      onReadyChange(false)
    }
    // reduceMotion is applied below without reloading the model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.id, config, binding, onReadyChange])

  useEffect(() => { stageRef.current?.setAffinity(affinity) }, [affinity, status])
  useEffect(() => { stageRef.current?.setReduceMotion(reduceMotion) }, [reduceMotion, status])
  useEffect(() => { stageRef.current?.setFullBody(fullBody) }, [fullBody, status])

  return <div className={`stage-avatar stage-avatar--${status}`}>
    {status !== 'ready' && fallback}
    {config && status !== 'failed' && <canvas ref={canvasRef} className="stage-avatar-canvas" aria-hidden="true" />}
    {status === 'loading' && <span className="stage-avatar-loading" role="status">3D を読み込み中…</span>}
  </div>
}
