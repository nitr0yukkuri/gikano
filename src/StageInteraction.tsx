import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

type Heart = { id: number; x: number; y: number; size: number; drift: number; tilt: number; big: boolean }

const HEART_EVERY_PX = 38
const ROTATE_PER_PX = 0.012

/**
 * The character's stage area: petting (drag or tap) shows hearts, and horizontal
 * scrolling or a two-finger swipe turns a 3D character.
 */
export function StageInteraction({ children, characterName, onPet, onRotate, canRotate, reduceMotion, fullBody }: {
  children: ReactNode
  characterName: string
  onPet: (x: number, y: number, width: number, height: number) => boolean
  onRotate: (radians: number) => boolean
  canRotate: boolean
  reduceMotion: boolean
  fullBody: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [hearts, setHearts] = useState<Heart[]>([])
  const [petted, setPetted] = useState(0)
  const [hint, setHint] = useState(true)
  const pointers = useRef(new Map<number, { x: number; y: number; startX: number; startY: number }>())
  const travel = useRef(0)
  const nextId = useRef(0)
  const timers = useRef(new Set<number>())
  const onRotateRef = useRef(onRotate)
  onRotateRef.current = onRotate

  useEffect(() => () => { for (const timer of timers.current) window.clearTimeout(timer) }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => setHint(false), 7000)
    return () => window.clearTimeout(timer)
  }, [])

  // React's wheel listener is passive; this one may stop the page's own horizontal swipe.
  useEffect(() => {
    const element = ref.current
    if (!element || !canRotate) return
    const onWheel = (event: WheelEvent) => {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0
      if (!horizontal) return
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
      if (onRotateRef.current(-horizontal * scale * 0.008)) {
        event.preventDefault()
        setHint(false)
      }
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [canRotate])

  function point(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height }
  }

  function addHeart(x: number, y: number, big: boolean) {
    const id = nextId.current++
    setHearts((previous) => [...previous.slice(-30), { id, x, y, big, size: (big ? 22 : 13) + Math.random() * 9, drift: Math.random() * 44 - 22, tilt: Math.random() * 30 - 15 }])
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setHearts((previous) => previous.filter((heart) => heart.id !== id))
    }, 1400)
    timers.current.add(timer)
  }

  function petAt(x: number, y: number, width: number, height: number) {
    const onHead = onPet(x, y, width, height)
    addHeart(x, y, onHead)
    setPetted((value) => value + 1)
    setHint(false)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const { x, y } = point(event)
    pointers.current.set(event.pointerId, { x, y, startX: x, startY: y })
    travel.current = 0
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* not supported */ }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId)
    if (!previous) return
    const { x, y, width, height } = point(event)
    const dx = x - previous.x
    const dy = y - previous.y
    pointers.current.set(event.pointerId, { ...previous, x, y })
    if ((fullBody && canRotate) || pointers.current.size >= 2) {
      if (canRotate && onRotate(dx / pointers.current.size * ROTATE_PER_PX)) setHint(false)
      return
    }
    travel.current += Math.hypot(dx, dy)
    if (travel.current >= HEART_EVERY_PX) {
      travel.current = 0
      petAt(x, y, width, height)
    }
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId)
    const wasSingle = pointers.current.size === 1
    pointers.current.delete(event.pointerId)
    if (!previous || !wasSingle || event.type === 'pointercancel') return
    const { x, y, width, height } = point(event)
    // A tap: one heart.
    if (Math.hypot(x - previous.startX, y - previous.startY) < 8) petAt(x, y, width, height)
  }

  return <div
    ref={ref}
    className={`stage-image stage-interact ${reduceMotion ? 'stage-interact--still' : ''}`}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerEnd}
    onPointerCancel={onPointerEnd}
  >
    {/* Alternating animation names restart the bounce without remounting the character. */}
    <div className={petted && !canRotate && !reduceMotion ? `stage-petted stage-petted--${petted % 2 ? 'a' : 'b'}` : undefined}>{children}</div>
    <div className="stage-hearts" aria-hidden="true">
      {hearts.map((heart) => <span key={heart.id} className={heart.big ? 'is-big' : undefined} style={{ left: heart.x, top: heart.y, '--heart-size': `${heart.size}px`, '--heart-drift': `${heart.drift}px`, '--heart-tilt': `${heart.tilt}deg` } as CSSProperties}>♥</span>)}
    </div>
    {hint && <p className="stage-hint" aria-hidden="true">{fullBody && canRotate ? '横にドラッグして回転' : canRotate ? `${characterName}をなでる・横スクロールで向きを変える` : `${characterName}をなでる`}</p>}
  </div>
}
