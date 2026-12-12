import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronRight, Play, UserRound } from 'lucide-react'
import { characters, type CharacterId } from './characters'
import { MAX_PLAYER_NAME } from './storage'

const scenes = characters.map((character) => character.stage?.background).filter((background): background is string => Boolean(background))

/**
 * The first screen: logo, the four heroines and where to go next. A first
 * visit asks how the characters should call the person.
 */
export function TitleScreen({ name, isFirstVisit, reduceMotion, hidden = [], onStart, onContinue, onChooseCharacter }: {
  name: string
  /** Characters still locked: shown as silhouettes. */
  hidden?: CharacterId[]
  isFirstVisit: boolean
  reduceMotion: boolean
  /** First visit: save the name (may be empty) and go on to choose a character. */
  onStart: (name: string) => void
  onContinue: () => void
  onChooseCharacter: () => void
}) {
  const [step, setStep] = useState<'menu' | 'name'>('menu')
  const [draft, setDraft] = useState(name)
  const [scene, setScene] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (reduceMotion || scenes.length < 2) return
    const timer = window.setInterval(() => setScene((value) => (value + 1) % scenes.length), 6000)
    return () => window.clearInterval(timer)
  }, [reduceMotion])
  useEffect(() => { if (step === 'name') inputRef.current?.focus() }, [step])

  function submitName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onStart(draft)
    if (!isFirstVisit) setStep('menu')
  }

  return <div className={`title-screen ${reduceMotion ? 'title-screen--still' : ''}`} role="dialog" aria-modal="true" aria-labelledby="title-heading">
    <div className="title-scenes" aria-hidden="true">
      {scenes.map((background, index) => <div key={background} className={`title-scene ${index === scene ? 'is-current' : ''}`} style={{ backgroundImage: `url("${background}")` }} />)}
    </div>
    <div className="title-heroines" aria-hidden="true">
      {characters.map((character, index) => <img key={character.id} className={hidden.includes(character.id) ? 'is-hidden' : undefined} src={character.stage?.image ?? character.image} alt="" style={{ animationDelay: `${0.25 + index * 0.12}s` }} />)}
    </div>
    <div className="title-panel">
      <h1 id="title-heading"><img src="/logo-sidebar-transparent.png" alt="技女 GIKANO" /></h1>
      <p className="title-tagline">技術から生まれた、彼女たちと話そう。</p>
      {step === 'menu' && <div className="title-actions">
        {isFirstVisit
          ? <button type="button" className="title-button title-button--primary" onClick={() => setStep('name')}><Play size={16} aria-hidden="true" /> はじめる</button>
          : <>
            <button type="button" className="title-button title-button--primary" onClick={onContinue}><Play size={16} aria-hidden="true" /> つづきから</button>
            <button type="button" className="title-button" onClick={onChooseCharacter}>キャラを選ぶ <ChevronRight size={16} aria-hidden="true" /></button>
            <button type="button" className="title-link" onClick={() => setStep('name')}><UserRound size={13} aria-hidden="true" /> {name ? `${name} さん` : '名前を決める'}</button>
          </>}
      </div>}
      {step === 'name' && <form className="title-name" onSubmit={submitName}>
        <label htmlFor="player-name">彼女たちに、なんて呼ばれたい？</label>
        <input id="player-name" ref={inputRef} value={draft} maxLength={MAX_PLAYER_NAME} onChange={(event) => setDraft(event.target.value)} placeholder="例: ゆう" autoComplete="nickname" />
        <p>あとから設定で変えられます。空欄のままなら「あなた」と呼ばれます。</p>
        <div className="title-name-actions">
          <button type="submit" className="title-button title-button--primary">{isFirstVisit ? 'この名前ではじめる' : '決定'}</button>
          {!isFirstVisit && <button type="button" className="title-link" onClick={() => { setDraft(name); setStep('menu') }}>戻る</button>}
        </div>
      </form>}
    </div>
  </div>
}
