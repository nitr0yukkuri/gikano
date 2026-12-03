import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronRight, Heart, MessageCircle, Send, Settings2, Sparkles, UserRound, Volume2 } from 'lucide-react'
import { characters, type Character, type CharacterId } from './characters'
import affinityPolicy from '../shared/affinity-policy.json'
import { prepareChatHistory } from './chat-history'
import { useDialogueReveal, useSystemReducedMotion } from './use-dialogue-reveal'

type Page = 'chat' | 'characters' | 'profile' | 'settings'
type Message = { role: 'character' | 'user'; text: string; choices?: string[] }
type Conversations = Record<CharacterId, Message[]>
type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean }

const defaultPreferences: Preferences = { textSize: 'standard', reduceMotion: false }
const initialAffinity = affinityPolicy.initial
const initialConversations = (): Conversations => Object.fromEntries(
  characters.map((character) => [character.id, [{ role: 'character', text: character.greeting }]]),
) as Conversations

function readPreferences(): Preferences {
  try {
    const data: unknown = JSON.parse(localStorage.getItem('gikano.preferences.v1') ?? 'null')
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>
      return {
        textSize: record.textSize === 'large' ? 'large' : 'standard',
        reduceMotion: record.reduceMotion === true,
      }
    }
  } catch { /* Storage can be unavailable; keep the defaults. */ }
  return defaultPreferences
}

function readActiveCharacter(): CharacterId {
  try {
    const saved = localStorage.getItem('gikano.character.v1')
    if (characters.some((character) => character.id === saved)) return saved as CharacterId
  } catch { /* Use the default character when storage is unavailable. */ }
  return 'rust'
}

function readAffinities(): Record<CharacterId, number> {
  const values = Object.fromEntries(characters.map((character) => [character.id, initialAffinity])) as Record<CharacterId, number>
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('gikano.affinities.v1') ?? 'null')
    if (typeof saved === 'object' && saved !== null) {
      for (const character of characters) {
        const value = (saved as Record<string, unknown>)[character.id]
        if (typeof value === 'number' && Number.isInteger(value) && value >= affinityPolicy.min && value <= affinityPolicy.max) values[character.id] = value
      }
    } else {
      // Preserve existing Rust progress when upgrading from the old single-character store.
      const old: unknown = JSON.parse(localStorage.getItem('gikano.rust-affinity.v1') ?? 'null')
      if (typeof old === 'number' && Number.isInteger(old) && old >= affinityPolicy.min && old <= affinityPolicy.max) values.rust = old
    }
  } catch { /* Keep defaults if storage is unavailable or invalid. */ }
  return values
}

function readConversations(): Conversations {
  const fallback = initialConversations()
  try {
    const data: unknown = JSON.parse(localStorage.getItem('gikano.conversations.v1') ?? 'null')
    if (typeof data !== 'object' || data === null) return fallback
    for (const character of characters) {
      const messages = (data as Record<string, unknown>)[character.id]
      if (Array.isArray(messages) && messages.length && messages.every((item: unknown) =>
        typeof item === 'object' && item !== null &&
        ((item as Message).role === 'character' || (item as Message).role === 'user') &&
        typeof (item as Message).text === 'string')) {
        fallback[character.id] = messages as Message[]
      }
    }
  } catch { /* A broken or blocked store should not block the app. */ }
  return fallback
}

function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* App remains usable without storage. */ }
}

function App() {
  const [page, setPage] = useState<Page>('chat')
  const [activeId, setActiveId] = useState<CharacterId>(readActiveCharacter)
  const [selectedId, setSelectedId] = useState<CharacterId>(readActiveCharacter)
  const [conversations, setConversations] = useState<Conversations>(readConversations)
  const [preferences, setPreferences] = useState<Preferences>(readPreferences)
  const [affinities, setAffinities] = useState(readAffinities)
  const [drafts, setDrafts] = useState<Partial<Record<CharacterId, string>>>({})
  const [pendingByCharacter, setPendingByCharacter] = useState<Partial<Record<CharacterId, boolean>>>({})
  const [errors, setErrors] = useState<Partial<Record<CharacterId, string>>>({})
  const [announcement, setAnnouncement] = useState('')
  const systemReducedMotion = useSystemReducedMotion()
  const reveal = useDialogueReveal(preferences.reduceMotion || systemReducedMotion)
  const pendingRef = useRef(new Set<CharacterId>())
  const activeIdRef = useRef(activeId)
  activeIdRef.current = activeId
  const endRef = useRef<HTMLDivElement>(null)
  const chatPinnedRef = useRef(true)
  const active = characters.find((character) => character.id === activeId)!
  const selected = characters.find((character) => character.id === selectedId)!
  const draft = drafts[activeId] ?? ''
  const pending = pendingByCharacter[activeId] === true
  const showChoices = !conversations[activeId].some((message) => message.role === 'user')
  const activeReveal = reveal.playback?.characterId === activeId ? reveal.playback : null
  const latestMessage = conversations[activeId].at(-1)
  const choices: string[] = !pending && !(activeReveal && reveal.isRevealing) && latestMessage?.role === 'character'
    ? showChoices ? active.demoChoices.map((choice) => choice.text)
      : Array.isArray(latestMessage.choices)
        ? latestMessage.choices.filter((choice): choice is string => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 30).slice(0, 3)
        : []
    : []

  function setDraft(value: string) {
    setDrafts((previous) => ({ ...previous, [activeId]: value }))
  }

  useEffect(() => { save('gikano.preferences.v1', preferences) }, [preferences])
  useEffect(() => { save('gikano.conversations.v1', conversations) }, [conversations])
  useEffect(() => { save('gikano.affinities.v1', affinities) }, [affinities])
  useEffect(() => { try { localStorage.setItem('gikano.character.v1', activeId) } catch { /* Storage is optional. */ } }, [activeId])
  useEffect(() => {
    if (page !== 'chat') return
    chatPinnedRef.current = true
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeId, page])
  useEffect(() => {
    if (page === 'chat' && chatPinnedRef.current) endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [conversations, page])
  useEffect(() => {
    if (page === 'chat' && chatPinnedRef.current) endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [reveal.text, reveal.isRevealing, page])

  async function sendText(text: string, source: 'draft' | 'choice' | 'retry' = 'draft') {
    const characterId = activeId
    if (pendingRef.current.has(characterId)) return
    reveal.showAll()
    const history = source === 'retry' ? conversations[characterId] : [...conversations[characterId], { role: 'user' as const, text }]
    pendingRef.current.add(characterId)
    chatPinnedRef.current = true
    setPendingByCharacter((previous) => ({ ...previous, [characterId]: true }))
    setErrors((previous) => ({ ...previous, [characterId]: '' }))
    if (source !== 'retry') setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], { role: 'user', text }] }))
    if (source === 'draft') setDraft('')
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, affinity: affinities[characterId], messages: prepareChatHistory(history) }),
      })
      const data: unknown = await response.json().catch(() => null)
      if (typeof data !== 'object' || data === null) throw new Error('返事を受け取れませんでした。')
      const result = data as { text?: unknown; error?: unknown; affinityDelta?: unknown; choices?: unknown }
      if (!response.ok || typeof result.text !== 'string' || !result.text.trim()) {
        throw new Error(typeof result.error === 'string' ? result.error : '返事を受け取れませんでした。')
      }
      const reply = result.text
      const replyChoices = Array.isArray(result.choices) ? result.choices.filter((choice): choice is string => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 30).slice(0, 3) : []
      // A background reply must not interrupt the currently visible character.
      if (activeIdRef.current === characterId) {
        reveal.start(characterId, history.length, reply)
        setAnnouncement(`${active.name}: ${reply}`)
      }
      setConversations((previous) => ({ ...previous, [characterId]: [...previous[characterId], { role: 'character', text: reply, choices: replyChoices }] }))
      const delta = result.affinityDelta
      if (typeof delta === 'number' && Number.isInteger(delta) && delta >= -affinityPolicy.maxDelta && delta <= affinityPolicy.maxDelta) {
        setAffinities((previous) => ({ ...previous, [characterId]: Math.max(affinityPolicy.min, Math.min(affinityPolicy.max, previous[characterId] + delta)) }))
      }
    } catch (error) {
      // Keep the failed message in history so it stays visible and can be retried.
      setErrors((previous) => ({ ...previous, [characterId]: error instanceof Error ? error.message : '通信に失敗しました。' }))
    } finally {
      pendingRef.current.delete(characterId)
      setPendingByCharacter((previous) => ({ ...previous, [characterId]: false }))
    }
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (text) {
      void sendText(text)
    }
  }

  function chooseReply(choice: string) {
    void sendText(choice, 'choice')
  }

  function startConversation() {
    setActiveId(selectedId)
    setPage('chat')
  }

  return (
    <div className={`app ${preferences.textSize === 'large' ? 'text-large' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <a className="skip-link" href="#main-content">本文へ移動</a>
      <aside className="sidebar" aria-label="メインナビゲーション">
        <button className="brand" onClick={() => setPage('chat')} aria-label="技女 会話画面へ">
          <img src="/logo-sidebar-transparent.png" alt="技女 GIKANO" />
        </button>
        <nav className="navigation" aria-label="画面を切り替える">
          <NavButton current={page} page="chat" onClick={setPage} icon={<MessageCircle />} label="会話" />
          <NavButton current={page} page="characters" onClick={setPage} icon={<UserRound />} label="キャラ" />
          <NavButton current={page} page="settings" onClick={setPage} icon={<Settings2 />} label="設定" />
        </nav>
      </aside>
      <main id="main-content" className={`main main--${page}`}>
        {page === 'chat' && <div className="conversation-layout" style={{ '--character-accent': active.accent } as React.CSSProperties}>
          <CharacterStage character={active} affinity={affinities[activeId]} />
          <section className="chat-panel" aria-label={`${active.name}との会話`}>
            <header className="chat-header">
              <div className="chat-identity"><img src={active.image} alt="" /><div><span className="chat-overline"><Heart size={10} fill="currentColor" aria-hidden="true" /> ふたりの会話</span><h1>{active.name}</h1></div></div>
              <button className="change-character" onClick={() => { setSelectedId(activeId); setPage('characters') }}>相手を選ぶ <ChevronRight size={15} /></button>
            </header>
            <div className="chat-messages" aria-label="会話の履歴" onScroll={(event) => {
              const element = event.currentTarget
              chatPinnedRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
            }}>
              <div className="conversation-start"><span /> <Heart size={11} aria-hidden="true" /> ふたりの時間 <span /></div>
              {conversations[activeId].map((message, index) => (
                <div key={`${index}-${message.role}`} className={`message message--${message.role}`}>
                  {message.role === 'character' && <img className="message-avatar" src={active.image} alt="" />}
                  <div className="message-body">
                    <span className="message-name">{message.role === 'character' ? active.name : 'あなた'}</span>
                    <p className={activeReveal?.messageIndex === index && reveal.isRevealing ? 'is-revealing' : undefined} aria-hidden={activeReveal?.messageIndex === index && reveal.isRevealing || undefined} onClick={activeReveal?.messageIndex === index && reveal.isRevealing ? reveal.showAll : undefined}>{activeReveal?.messageIndex === index ? reveal.text : message.text}{activeReveal?.messageIndex === index && reveal.isRevealing && <span className="reveal-remaining">{reveal.remaining}</span>}</p>
                    {activeReveal?.messageIndex === index && reveal.isRevealing && <button type="button" className="reveal-all" onClick={reveal.showAll}>すべて表示</button>}
                  </div>
                </div>
              ))}
              {choices.length > 0 && <div className="reply-choices" aria-label="返事の選択肢">
                <p>返事を選ぶ</p>
                {choices.map((choice) => <button key={choice} type="button" disabled={pending} onClick={() => chooseReply(choice)}><span aria-hidden="true">◆</span>{choice}</button>)}
              </div>}
              <div ref={endRef} />
            </div>
            <div className="composer-wrap">
              {errors[activeId] && <p className="demo-note" role="status"><Sparkles size={13} aria-hidden="true" /> {errors[activeId]}</p>}
              {!pending && latestMessage?.role === 'user' && latestMessage.text.trim() && <div className="retry-note"><span>返事が届いていません。</span><button type="button" onClick={() => void sendText(latestMessage.text, 'retry')}>もう一度送信</button></div>}
              <form className="composer" onSubmit={sendMessage}>
                <label className="sr-only" htmlFor="message">メッセージ</label>
                <input id="message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} placeholder="メッセージを入力…" autoComplete="off" />
                <button type="submit" disabled={pending || !draft.trim()}><Send size={17} aria-hidden="true" /> <span>送信</span></button>
              </form>
            </div>
          </section>
        </div>}
        {page === 'characters' && <section className="page-content character-page">
          <header className="page-header"><span className="eyebrow eyebrow--line">LANGUAGE SELECT</span><h1>技術から生まれた、彼女たち。</h1><p>気になる子を選んで、話しかけてみよう。</p></header>
          <div className="character-grid" role="group" aria-label="会話するキャラクター">
            {characters.map((character) => <button key={character.id} className={`character-card ${selectedId === character.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(character.id)} aria-pressed={selectedId === character.id}>
              <div className="card-visual" style={{ '--character-accent': character.accent } as React.CSSProperties}>
                <img src={character.image} alt="" />
                {selectedId === character.id && <span className="selected-mark"><Check size={18} aria-hidden="true" /></span>}
              </div>
              <div className="card-content"><span className="card-category">{character.category}</span><h2>{character.name}</h2><p>{character.description}</p><span className="card-quote">「{character.quote}」</span></div>
            </button>)}
          </div>
          <div className="character-actions"><div><span className="selection-label">SELECTED</span><strong>{selected.name}</strong></div><button className="primary-button" onClick={() => setPage('profile')}>紹介を見る <ChevronRight size={17} /></button></div>
        </section>}
        {page === 'profile' && <section className="page-content profile-page">
          <button className="back-link" onClick={() => setPage('characters')}><ArrowLeft size={16} /> キャラ一覧に戻る</button>
          <div className="profile-layout">
            <div className="profile-visual"><img src={selected.image} alt={`${selected.name}のキャラクターイメージ`} /></div>
            <div className="profile-details">
              <span className="eyebrow eyebrow--line">CHARACTER PROFILE</span>
              <p className="profile-category">{selected.category}</p>
              <h1>{selected.name}</h1>
              <p className="profile-quote">「{selected.quote}」</p>
              <p className="profile-introduction">{selected.introduction}</p>
              <div className="profile-topics"><h2>こんな話ができるかも</h2><ul>{selected.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul></div>
              <button className="primary-button profile-start" onClick={startConversation}><MessageCircle size={18} /> この子と話す <ChevronRight size={17} /></button>
            </div>
          </div>
        </section>}
        {page === 'settings' && <SettingsPage preferences={preferences} onChange={setPreferences} onChat={() => setPage('chat')} />}
      </main>
      <nav className="mobile-nav" aria-label="画面を切り替える">
        <NavButton current={page} page="chat" onClick={setPage} icon={<MessageCircle />} label="会話" />
        <NavButton current={page} page="characters" onClick={setPage} icon={<UserRound />} label="キャラ" />
        <NavButton current={page} page="settings" onClick={setPage} icon={<Settings2 />} label="設定" />
      </nav>
    </div>
  )
}

function NavButton({ current, page, onClick, icon, label }: { current: Page; page: Page; onClick: (page: Page) => void; icon: React.ReactNode; label: string }) {
  const isActive = current === page || (current === 'profile' && page === 'characters')
  return <button className={`nav-item ${isActive ? 'is-active' : ''}`} aria-current={isActive ? 'page' : undefined} onClick={() => onClick(page)}>{icon}<span>{label}</span></button>
}

function CharacterStage({ character, affinity }: { character: Character; affinity: number | null }) {
  return <section className={`stage ${character.id === 'rust' ? 'stage--rust' : ''}`} style={{ '--character-accent': character.accent } as React.CSSProperties} aria-label={`${character.name}の表示`}>
    <div className="stage-top">
      <span className="stage-badge"><span /> {character.name}</span>
      <div
        className="affinity"
        role="meter"
        aria-label={`${character.name}への好感度`}
        aria-valuemin={affinityPolicy.min}
        aria-valuemax={affinityPolicy.max}
        aria-valuenow={affinity ?? initialAffinity}
        aria-valuetext={affinity === null ? `表示例 ${initialAffinity} / 100` : `${affinity} / 100`}
      >
        <div className="affinity-label"><span><Heart size={13} aria-hidden="true" /> 好感度</span>{affinity !== null && <span>{affinity}</span>}</div>
        <div className="affinity-track" aria-hidden="true"><span style={{ width: `${affinity ?? 35}%` }} /></div>
      </div>
    </div>
    <div className="stage-image"><img key={character.id} src={character.id === 'rust' ? '/characters/rust-cutout.png' : character.image} alt={`${character.name}のキャラクターイメージ`} /></div>
  </section>
}

function SettingsPage({ preferences, onChange, onChat }: { preferences: Preferences; onChange: (p: Preferences) => void; onChat: () => void }) {
  return <section className="page-content settings-page">
    <button className="back-link" onClick={onChat}><ArrowLeft size={16} /> 会話に戻る</button>
    <header className="page-header"><span className="eyebrow eyebrow--line">PREFERENCES</span><h1>設定</h1></header>
    <div className="settings-list">
      <section className="settings-group"><h2>サウンド</h2>
        <div className="setting-row setting-row--disabled"><div className="setting-label"><Volume2 /><div><strong>音声・BGM</strong><p>音声の追加後に設定できるようになります</p></div></div><span className="unavailable">準備中</span></div>
      </section>
      <section className="settings-group"><h2>表示</h2>
        <div className="setting-row"><div className="setting-label"><span className="text-icon">Aa</span><div><strong>文字サイズ</strong><p>会話の文字の大きさを変えます</p></div></div>
          <div className="segmented" role="group" aria-label="文字サイズ"><button aria-pressed={preferences.textSize === 'standard'} onClick={() => onChange({ ...preferences, textSize: 'standard' })}>標準</button><button aria-pressed={preferences.textSize === 'large'} onClick={() => onChange({ ...preferences, textSize: 'large' })}>大きく</button></div>
        </div>
        <div className="setting-row"><div className="setting-label"><Sparkles /><div><strong>動きを減らす</strong><p>画面の切り替え時などの動きを抑えます</p></div></div>
          <button type="button" className={`switch ${preferences.reduceMotion ? 'is-on' : ''}`} role="switch" aria-checked={preferences.reduceMotion} aria-label="動きを減らす" onClick={() => onChange({ ...preferences, reduceMotion: !preferences.reduceMotion })}><span /></button>
        </div>
      </section>
    </div>
  </section>
}

export default App
