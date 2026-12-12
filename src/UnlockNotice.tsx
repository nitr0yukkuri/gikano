import { useEffect, useRef, type CSSProperties } from 'react'
import type { Character } from './characters'

/** "A new girl woke up": shown once when the hidden heroine unlocks. */
export function UnlockNotice({ character, onMeet, onLater }: { character: Character; onMeet: () => void; onLater: () => void }) {
  const meetRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { meetRef.current?.focus() }, [])
  return <div className="unlock-notice" role="dialog" aria-modal="true" aria-labelledby="unlock-heading" onKeyDown={(event) => { if (event.key === 'Escape') onLater() }}>
    <div className="unlock-card" style={{ '--character-accent': character.accent } as CSSProperties}>
      <div className="unlock-visual" aria-hidden="true"><img src={character.image} alt="" /></div>
      <p className="unlock-whisper">……どこかで、誰かがあなたを呼んでいる。</p>
      <h2 id="unlock-heading">{character.name} が目を覚ました</h2>
      <p className="unlock-quote">「{character.greeting}」</p>
      <div className="unlock-actions">
        <button ref={meetRef} type="button" className="primary-button" onClick={onMeet}>会いにいく</button>
        <button type="button" className="title-link" onClick={onLater}>あとで</button>
      </div>
    </div>
  </div>
}
