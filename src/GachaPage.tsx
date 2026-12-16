import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BookHeart, BookOpen, Check, Cog, Heart, Mail, MailOpen, Star, Ticket, Volume2, X } from 'lucide-react'
import { characters, type CharacterId } from './characters'
import { availableLetters, FESTIVAL_GOALS, QUIZ_TICKET_GOAL, unownedCharacters, type BaseCharacterId, type Letter, type Roster } from './roster'
import { afterSchool, summerFestival } from './letters'
import { voicePlayer } from './voice/voice-player'
import { UNLOCK_HINT } from './unlocks'
import { Silhouette } from './Silhouette'
import './letters.css'

type Props = {
  roster: Roster | null
  busy: boolean
  error: string
  quizSolved: number
  assemblyLocked: boolean
  initialAlbum: boolean
  initialSender: CharacterId | null
  onOpen: (letter: Letter) => void
  onRead: (letter: Letter) => void
  onChat: () => void
  onCollection: () => void
}

// Left-to-right order of the three portraits in both panoramic illustrations.
const portraits = ['rust', 'c', 'javascript'] as const
const nameOf = (id: BaseCharacterId) => characters.find(character => character.id === id)!.name
const artwork = (festival: boolean) => festival ? 'festival' : 'school'

function Envelope({ id, festival }: Letter) {
  const Seal = { rust: Cog, c: BookOpen, javascript: Star }[id]
  return <span className={`envelope paper-${id}`} aria-hidden="true">
    <span className="fold" />
    <span className="inscription">{(festival ? summerFestival : afterSchool)[id].hint}</span>
    <span className="seal"><Seal /></span>
    {id === 'c' && <span className="bookmark"><BookOpen /></span>}
  </span>
}

export function GachaPage({ roster, busy, error, quizSolved, assemblyLocked, initialAlbum, initialSender, onOpen, onRead, onChat, onCollection }: Props) {
  const [choice, setChoice] = useState(initialSender)
  const [album, setAlbum] = useState(initialAlbum)
  if (!roster) return <section className="page-content"><h1>放課後のラブレター</h1>
    <p role="alert">このブラウザでは加入記録を保存できません。{error}</p>
    <button className="primary-button" onClick={onCollection}>キャラ一覧を見る</button></section>

  const pool = unownedCharacters(roster)
  const festival = !pool.length
  const senders = portraits.filter(id => festival ? !roster.festival.includes(id) : pool.includes(id))
  const selected = senders.find(id => id === choice) ?? senders[0]
  const count = availableLetters(roster, quizSolved)
  const goal = festival ? FESTIVAL_GOALS[roster.festival.length] : QUIZ_TICKET_GOAL
  const collected = roster.owned.length + roster.festival.length
  const title = festival ? '夏祭りの手紙' : '放課後のラブレター'

  if (album || !selected) return <section className="letter-album">
    <header><h1><BookHeart /> 手紙帳</h1><span>{collected} / {portraits.length * 2} 通</span></header>
    {selected ? <button className="back-link" onClick={() => setAlbum(false)}>← {title}に戻る</button> : <p>すべての手紙がそろいました。何度でも読み返せます。</p>}
    {[false, true].map(special => {
      const ids = special ? roster.festival : roster.owned
      return <section key={artwork(special)}><h2>{special ? '夏祭りの手紙' : '放課後のラブレター'}</h2>
        {!ids.length && <p>{festival ? '夏祭りの手紙を開くと、ここに届きます。' : '3人と出会うと、夏祭りの手紙が届きます。'}</p>}
        <div className="letter-grid">{ids.map(id => <button key={id} onClick={() => onRead({ id, festival: special })}>
          <span className={`portrait ${artwork(special)} sender-${id}`} />
          <strong><MailOpen size={16} /> {nameOf(id)}</strong>
          <span>{(special ? summerFestival : afterSchool)[id].hint}</span>
        </button>)}</div>
      </section>
    })}
    {assemblyLocked && <p>{UNLOCK_HINT}</p>}
    <button className="primary-button" onClick={onCollection}>キャラ一覧を見る</button>
  </section>

  return <section className={`letter-page ${artwork(festival)}`} aria-labelledby="letter-heading">
    <div className={`letter-stage senders-${senders.length}`}>
      <header className="letter-header">
        <div><h1 id="letter-heading">{title}<Heart aria-hidden="true" /></h1>
          <p>{senders.length === 1 ? 'あなた宛てに手紙が届きました' : '気になる手紙を1通選んでね'}</p>
        </div>
        <div className="letter-tools">
          <span><Ticket size={19} />{festival ? `開封できる手紙 ${count}通` : `出会いチケット ${count}枚`}</span>
          <button onClick={() => setAlbum(true)}><BookHeart size={18} /> 手紙帳 {collected}</button>
        </div>
      </header>
      <div className="letter-choices" role="group" aria-label="手紙を選ぶ">
        {senders.map(id => <button key={id} className={`letter-choice sender-${id}`} disabled={busy}
          aria-pressed={selected === id} aria-label={nameOf(id) + 'の手紙　' + (festival ? summerFestival : afterSchool)[id].hint}
          onClick={() => setChoice(id)}>
          {festival ? <span className="portrait" /> : <Silhouette id={id} />}
          <span className="mail-piece">
            <Envelope id={id} festival={festival} />
            {selected === id && <span className="letter-check"><Check strokeWidth={3} /></span>}
          </span>
        </button>)}
      </div>
      <footer className="letter-actions">
        {count > 0 ? <>
          <button disabled={busy} onClick={() => onOpen({ id: selected, festival })}><Mail /> この手紙を開く</button>
          <p aria-live="polite">{nameOf(selected)} の手紙　{festival ? (roster.festival.length ? '夏祭りの招待状' : '最初の1通は無料') : 'チケットを1枚使います'}</p>
        </> : <>
          <button disabled={busy} onClick={onChat}><Star /> クイズに挑戦する</button>
          <p>通常キャラのクイズであと{Math.max(0, goal - quizSolved)}問正解すると開けます（累計{goal}問）</p>
        </>}
        {error && <p role="alert">{error}</p>}
      </footer>
    </div>
  </section>
}

type ResultAction = 'talk' | 'profile' | 'later'

export function GachaResult({ letter, fresh, busy, error, voice, onClose }: {
  letter: Letter; fresh: boolean; busy: boolean; error: string; voice: boolean; onClose: (action: ResultAction) => void
}) {
  const { id, festival } = letter
  const dialog = useRef<HTMLDialogElement>(null)
  const [reply, setReply] = useState('')
  const [silent, setSilent] = useState(false)
  const text = reply || (festival ? summerFestival : afterSchool)[id].text
  const name = nameOf(id)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  const readAloud = useCallback(async () => {
    setSilent(false)
    try {
      await voicePlayer.speak(id, text)
    } catch { setSilent(true) }
  }, [id, text])
  useEffect(() => {
    if (!voice) return
    const timer = fresh || reply ? window.setTimeout(readAloud, reply ? 0 : 320) : undefined
    return () => { window.clearTimeout(timer); voicePlayer.stop() }
  }, [readAloud, voice, fresh, reply])

  return <dialog ref={dialog} className={`letter-reader ${artwork(festival)} ${fresh ? 'is-opening' : ''}`}
    aria-labelledby="received-title" onCancel={event => { event.preventDefault(); if (!busy) onClose('later') }}>
    {fresh && <div className="opening-fx" aria-hidden="true">
      <Envelope {...letter} />
      {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--angle': i * 22.5 + 'deg', '--distance': 22 + i % 4 * 5 + 'vmin' } as CSSProperties} />)}
    </div>}
    <article>
      <div className={`portrait sender-${id}`} />
      <div className="letter-copy">
        <small>{festival ? '夏祭りの手紙 ・ 浴衣を獲得' : '放課後のラブレター'}</small>
        <h2 id="received-title">{name}{fresh && !festival ? ' と出会った！' : ' からの手紙'}</h2>
        <p aria-live="polite">{text}</p>
        {voice && <button className="listen-letter" onClick={readAloud}><Volume2 size={16} />{silent ? '音声を再試行' : '声で聴く'}</button>}
        {festival && !reply && <div className="letter-replies">{summerFestival[id].replies.map(option =>
          <button key={option.choice} onClick={() => setReply(option.answer)}>{option.choice}</button>)}</div>}
        {error && <p role="alert">{error}</p>}
        <button className="primary-button" disabled={busy} onClick={() => onClose('talk')}><Heart size={17} /> この子と話す</button>
        <div className="reader-links">
          <button disabled={busy} onClick={() => onClose('profile')}>紹介を見る</button>
          <button disabled={busy} onClick={() => onClose('later')}>{fresh ? 'あとで' : '手紙帳に戻る'}</button>
        </div>
      </div>
    </article>
    <button className="close-letter" aria-label="閉じる" disabled={busy} onClick={() => onClose('later')}><X size={19} /></button>
  </dialog>
}
