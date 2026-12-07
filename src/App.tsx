import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, Settings2, UserRound } from 'lucide-react'
import { characters, type CharacterId } from './characters'
import { useDialogueReveal, useSystemReducedMotion } from './use-dialogue-reveal'

import type { Page, Preferences, StorageArea } from './types'
import { readPreferences, readActiveCharacter, save, saveActiveCharacter, saveConversations } from './storage'
import { useConversation } from './use-conversation'
import { CharacterPage, ProfilePage } from './CharacterPages'
import { ChatPage } from './ChatPage'
import { SettingsPage } from './SettingsPage'

function App() {
  const [page, setPage] = useState<Page>('chat')
  const [activeId, setActiveId] = useState<CharacterId>(readActiveCharacter)
  const [selectedId, setSelectedId] = useState<CharacterId>(readActiveCharacter)
  const [preferences, setPreferences] = useState<Preferences>(readPreferences)
  const [storageErrors, setStorageErrors] = useState<Partial<Record<StorageArea, boolean>>>({})
  const reportStorage = useCallback((area: StorageArea, success: boolean) => {
    setStorageErrors((previous) => previous[area] === !success ? previous : { ...previous, [area]: !success })
  }, [])
  const systemReducedMotion = useSystemReducedMotion()
  const reveal = useDialogueReveal(preferences.reduceMotion || systemReducedMotion)
  const endRef = useRef<HTMLDivElement>(null)
  const chatPinnedRef = useRef(true)
  const active = characters.find((character) => character.id === activeId)!
  const selected = characters.find((character) => character.id === selectedId)!
  const conversation = useConversation(activeId, active, reveal, chatPinnedRef, reportStorage)
  const { conversations, announcement } = conversation

  useEffect(() => { reportStorage('preferences', save('gikano.preferences.v1', preferences)) }, [preferences, reportStorage])
  useEffect(() => { reportStorage('character', saveActiveCharacter(activeId)) }, [activeId, reportStorage])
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


  function startConversation() {
    setActiveId(selectedId)
    setPage('chat')
  }

  function retryStorage() {
    reportStorage('preferences', save('gikano.preferences.v1', preferences))
    reportStorage('character', saveActiveCharacter(activeId))
    reportStorage('conversations', saveConversations(conversations))
    reportStorage('affinities', save('gikano.affinities.v1', conversation.affinities))
  }

  return (
    <div className={`app ${preferences.textSize === 'large' ? 'text-large' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <a className="skip-link" href="#main-content">本文へ移動</a>
      {Object.values(storageErrors).some(Boolean) && <div className="storage-warning" role="alert">会話や設定を保存できません。ブラウザの保存設定や空き容量を確認してください。<button type="button" onClick={retryStorage}>保存を再試行</button></div>}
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
        {page === 'chat' && <ChatPage active={active} conversation={conversation} reveal={reveal} endRef={endRef} chatPinnedRef={chatPinnedRef} onChangeCharacter={() => { setSelectedId(activeId); setPage('characters') }} />}
        {page === 'characters' && <CharacterPage selectedId={selectedId} onSelect={setSelectedId} onProfile={() => setPage('profile')} />}
        {page === 'profile' && <ProfilePage selected={selected} onBack={() => setPage('characters')} onStart={startConversation} />}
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


export default App
