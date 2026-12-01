import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronRight, Heart, MessageCircle, Send, Settings2, Sparkles, UserRound, Volume2 } from 'lucide-react'
import { characters, type Character, type CharacterId, type DemoChoice } from './characters'

type Page = 'chat' | 'characters' | 'profile' | 'settings'
type Message = { role: 'character' | 'user'; text: string }
type Conversations = Record<CharacterId, Message[]>
type Preferences = { textSize: 'standard' | 'large'; reduceMotion: boolean }

const defaultPreferences: Preferences = { textSize: 'standard', reduceMotion: false }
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
  const [drafts, setDrafts] = useState<Partial<Record<CharacterId, string>>>({})
  const endRef = useRef<HTMLDivElement>(null)
  const active = characters.find((character) => character.id === activeId)!
  const selected = characters.find((character) => character.id === selectedId)!
  const draft = drafts[activeId] ?? ''
  const showChoices = !conversations[activeId].some((message) => message.role === 'user')

  function setDraft(value: string) {
    setDrafts((previous) => ({ ...previous, [activeId]: value }))
  }

  useEffect(() => { save('gikano.preferences.v1', preferences) }, [preferences])
  useEffect(() => { save('gikano.conversations.v1', conversations) }, [conversations])
  useEffect(() => { try { localStorage.setItem('gikano.character.v1', activeId) } catch { /* Storage is optional. */ } }, [activeId])
  useEffect(() => { if (page === 'chat') endRef.current?.scrollIntoView({ block: 'nearest' }) }, [conversations, activeId, page])

  function addExchange(text: string, reply: string) {
    setConversations((previous) => ({
      ...previous,
      [activeId]: [...previous[activeId], { role: 'user', text }, { role: 'character', text: reply }],
    }))
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (text) {
      addExchange(text, active.demoReply)
      setDraft('')
    }
  }

  function chooseReply(choice: DemoChoice) {
    addExchange(choice.text, choice.reply)
  }

  function startConversation() {
    setActiveId(selectedId)
    setPage('chat')
  }

  return (
    <div className={`app ${preferences.textSize === 'large' ? 'text-large' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`}>
      <a className="skip-link" href="#main-content">本文へ移動</a>
      <aside className="sidebar" aria-label="メインナビゲーション">
        <button className="brand" onClick={() => setPage('chat')} aria-label="技女 会話画面へ">
          <img src="/logo-sidebar.png" alt="技女 GIKANO" />
        </button>
        <nav className="navigation" aria-label="画面を切り替える">
          <NavButton current={page} page="chat" onClick={setPage} icon={<MessageCircle />} label="会話" />
          <NavButton current={page} page="characters" onClick={setPage} icon={<UserRound />} label="キャラ" />
          <NavButton current={page} page="settings" onClick={setPage} icon={<Settings2 />} label="設定" />
        </nav>
        <div className="sidebar-foot"><span className="foot-line" /> <span>技術と、少しずつ。</span></div>
      </aside>
      <main id="main-content" className={`main main--${page}`}>
        {page === 'chat' && <div className="conversation-layout">
          <CharacterStage character={active} />
          <section className="chat-panel" aria-label={`${active.name}との会話`}>
            <header className="chat-header">
              <div className="chat-identity"><img src={active.image} alt="" /><div><span className="eyebrow">YOUR CONVERSATION</span><h1>{active.name}</h1></div></div>
              <button className="change-character" onClick={() => { setSelectedId(activeId); setPage('characters') }}>相手を選ぶ <ChevronRight size={15} /></button>
            </header>
            <div className="chat-messages" aria-live="polite" aria-label="会話の履歴">
              <div className="conversation-start"><span /> はじめまして <span /></div>
              {conversations[activeId].map((message, index) => (
                <div key={`${index}-${message.role}`} className={`message message--${message.role}`}>
                  {message.role === 'character' && <img className="message-avatar" src={active.image} alt="" />}
                  <div className="message-body">
                    {message.role === 'character' && <span className="message-name">{active.name}</span>}
                    <p>{message.text}</p>
                  </div>
                </div>
              ))}
              {showChoices && <div className="reply-choices" aria-label="返事の選択肢">
                <p>返事を選ぶ <span>または、自由に入力</span></p>
                {active.demoChoices.map((choice) => <button key={choice.text} type="button" onClick={() => chooseReply(choice)}><span aria-hidden="true">◆</span>{choice.text}</button>)}
              </div>}
              <div ref={endRef} />
            </div>
            <div className="composer-wrap">
              <p className="demo-note"><Sparkles size={13} aria-hidden="true" /> いまはデモ会話です。自由な返答は準備中です。</p>
              <form className="composer" onSubmit={sendMessage}>
                <label className="sr-only" htmlFor="message">メッセージ</label>
                <input id="message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} placeholder="メッセージを入力…" autoComplete="off" />
                <button type="submit" disabled={!draft.trim()}><Send size={17} aria-hidden="true" /> <span>送信</span></button>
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

function CharacterStage({ character }: { character: Character }) {
  return <section className={`stage ${character.id === 'rust' ? 'stage--rust' : ''}`} style={{ '--character-accent': character.accent } as React.CSSProperties} aria-label={`${character.name}の表示`}>
    <div className="stage-top">
      <span className="stage-badge"><span /> {character.name}</span>
      <div className="affinity" aria-label="好感度の表示例。値は固定です。">
        <div className="affinity-label"><span><Heart size={13} aria-hidden="true" /> 好感度</span></div>
        <div className="affinity-track" aria-hidden="true"><span /></div>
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
