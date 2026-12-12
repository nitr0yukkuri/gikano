import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, Settings2, UserRound } from 'lucide-react'
import { characters, type CharacterId } from './characters'
import { useDialogueReveal, useSystemReducedMotion } from './use-dialogue-reveal'

import type { Page, PlayerProfile, Preferences, StorageArea, StorageResult } from './types'
import { cleanPlayerName, createStorageStore, readPlayerProfile, readPreferences, readActiveCharacter, save, saveActiveCharacter, saveConversations } from './storage'
import { useConversation } from './use-conversation'
import { CharacterPage, ProfilePage } from './CharacterPages'
import { ChatPage } from './ChatPage'
import { SettingsPage } from './SettingsPage'
import { TitleScreen } from './TitleScreen'
import { useAvatarDirector } from './avatar/use-avatar-director'
import { useMemories } from './use-memories'
import { useQuiz } from './use-quiz'
import { useRecollections } from './use-recollections'
import { useGreetings } from './use-greetings'
import { useTimeSlot } from './use-time-slot'

function App() {
  const [page, setPage] = useState<Page>('chat')
  const [storage] = useState(createStorageStore)
  const [activeId, setActiveId] = useState<CharacterId>(() => readActiveCharacter(storage))
  const [selectedId, setSelectedId] = useState<CharacterId>(() => readActiveCharacter(storage))
  const [preferences, setPreferences] = useState<Preferences>(() => readPreferences(storage))
  const [profile, setProfile] = useState<PlayerProfile | null>(() => readPlayerProfile(storage))
  // The title screen opens on every visit and closes for the rest of it.
  const [showTitle, setShowTitle] = useState(true)
  const [storageErrors, setStorageErrors] = useState<Partial<Record<StorageArea, StorageResult>>>({})
  const reportStorage = useCallback((area: StorageArea, result: StorageResult) => {
    setStorageErrors((previous) => previous[area] === result ? previous : { ...previous, [area]: result })
  }, [])
  const systemReducedMotion = useSystemReducedMotion()
  const reveal = useDialogueReveal(preferences.reduceMotion || systemReducedMotion)
  const endRef = useRef<HTMLDivElement>(null)
  const chatPinnedRef = useRef(true)
  const active = characters.find((character) => character.id === activeId)!
  const selected = characters.find((character) => character.id === selectedId)!
  const avatarEvents = useRef<ReturnType<typeof useAvatarDirector>['events']>({})
  const markTalked = useRef<(id: CharacterId) => void>(() => {})
  const contextFor = useRef<(id: CharacterId) => Record<string, unknown> | undefined>(() => undefined)
  const conversation = useConversation(activeId, active, reveal, chatPinnedRef, storage, reportStorage, {
    onSend: (id) => { markTalked.current(id); avatarEvents.current.onSend?.(id) },
    onReply: (id, reply) => avatarEvents.current.onReply?.(id, reply),
    onError: (id) => avatarEvents.current.onError?.(id),
    getContext: (id) => contextFor.current(id),
  })
  const { conversations, announcement } = conversation
  const activeMessages = conversations[activeId]
  const director = useAvatarDirector({
    active,
    voiceEnabled: preferences.voice,
    reveal,
    greeting: activeMessages.length === 1 && activeMessages[0].role === 'character' ? activeMessages[0].text : null,
    onChat: page === 'chat',
  })
  avatarEvents.current = director.events
  const memoryNotes = useRecollections({ storage, reportStorage, conversations, activeId, pending: conversation.pending })
  contextFor.current = (id) => {
    const context = {
      ...(profile?.name ? { playerName: profile.name } : {}),
      ...(memoryNotes.recollections[id]?.text ? { recollection: memoryNotes.recollections[id]!.text } : {}),
    }
    return Object.keys(context).length ? context : undefined
  }
  const quiz = useQuiz({
    storage,
    reportStorage,
    activeId,
    messages: activeMessages,
    busy: conversation.pending || reveal.isRevealing,
    addLocalLines: conversation.addLocalLines,
    changeAffinity: conversation.changeAffinity,
    play: director.playQuiz,
  })
  const greetings = useGreetings({
    storage,
    reportStorage,
    activeId,
    messages: activeMessages,
    visible: page === 'chat' && !showTitle,
    idle: !conversation.pending && !reveal.isRevealing,
    playerName: profile?.name,
    addLocalLines: conversation.addLocalLines,
    play: director.playGreeting,
  })
  markTalked.current = greetings.markTalked
  const slot = useTimeSlot()
  const memoryState = useMemories({
    storage,
    reportStorage,
    affinities: conversation.affinities,
    activeId,
    onChat: page === 'chat',
    busy: conversation.pending || reveal.isRevealing,
    reduceMotion: preferences.reduceMotion || systemReducedMotion,
    addEventMessage: conversation.addEventMessage,
    playMemory: director.playMemory,
  })
  const hiddenUnsaved = characters.filter((character) => (page !== 'chat' || character.id !== activeId) && conversations[character.id].some((message) => message.pendingValidation))
  const hasStorageErrors = Object.values(storageErrors).some((result) => result && result !== 'ok')
  const hasStorageConflict = Object.values(storageErrors).includes('conflict')

  useEffect(() => { reportStorage('preferences', save(storage, 'gikano.preferences.v1', preferences)) }, [preferences, storage, reportStorage])
  useEffect(() => { reportStorage('character', saveActiveCharacter(storage, activeId)) }, [activeId, storage, reportStorage])
  useEffect(() => { if (profile) reportStorage('profile', save(storage, 'gikano.profile.v1', profile)) }, [profile, storage, reportStorage])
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


  function leaveTitle(next: Page) {
    setShowTitle(false)
    setSelectedId(activeId)
    setPage(next)
  }

  function changePlayerName(name: string) {
    setProfile({ name: cleanPlayerName(name) })
  }

  function startConversation() {
    setActiveId(selectedId)
    setPage('chat')
  }

  function retryStorage() {
    if (storageErrors.preferences && storageErrors.preferences !== 'ok') reportStorage('preferences', save(storage, 'gikano.preferences.v1', preferences))
    if (storageErrors.character && storageErrors.character !== 'ok') reportStorage('character', saveActiveCharacter(storage, activeId))
    if (storageErrors.conversations && storageErrors.conversations !== 'ok') reportStorage('conversations', saveConversations(storage, conversations))
    if (storageErrors.affinities && storageErrors.affinities !== 'ok') reportStorage('affinities', save(storage, 'gikano.affinities.v1', conversation.affinities))
    if (storageErrors.recollections && storageErrors.recollections !== 'ok') reportStorage('recollections', save(storage, 'gikano.recollections.v1', memoryNotes.recollections))
    if (storageErrors.visits && storageErrors.visits !== 'ok') reportStorage('visits', save(storage, 'gikano.visits.v1', greetings.visits))
    if (storageErrors.quiz && storageErrors.quiz !== 'ok') reportStorage('quiz', save(storage, 'gikano.quiz.v1', quiz.progress))
    if (storageErrors.profile && storageErrors.profile !== 'ok' && profile) reportStorage('profile', save(storage, 'gikano.profile.v1', profile))
    if (storageErrors.memories && storageErrors.memories !== 'ok') reportStorage('memories', save(storage, 'gikano.memories.v1', memoryState.memories))
  }

  return (
    <div className={`app ${preferences.textSize === 'large' ? 'text-large' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`} data-time={slot}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <a className="skip-link" href="#main-content">本文へ移動</a>
      {hasStorageErrors && <div className="storage-warning" role="alert">{hasStorageConflict ? '保存内容が変更されたか確認できないため、上書きを停止しました。別タブを確認し、未保存の内容をコピーしてから再読み込みしてください。' : '会話や設定を保存できません。ブラウザの保存設定や空き容量を確認してください。'}<button type="button" onClick={retryStorage}>保存を再試行</button></div>}
      <aside className="sidebar" aria-label="メインナビゲーション" inert={showTitle}>
        <button className="brand" onClick={() => setPage('chat')} aria-label="技女 会話画面へ">
          <img src="/logo-sidebar-transparent.png" alt="技女 GIKANO" />
        </button>
        <nav className="navigation" aria-label="画面を切り替える">
          <NavButton current={page} page="chat" onClick={setPage} icon={<MessageCircle />} label="会話" />
          <NavButton current={page} page="characters" onClick={setPage} icon={<UserRound />} label="キャラ" />
          <NavButton current={page} page="settings" onClick={setPage} icon={<Settings2 />} label="設定" />
        </nav>
      </aside>
      <main id="main-content" className={`main main--${page} ${hiddenUnsaved.length ? 'main--has-unsaved' : ''}`} inert={showTitle}>
        {hiddenUnsaved.length > 0 && <div className="unsaved-global" role="status">{hiddenUnsaved.map((character) => character.name).join('・')}に未保存の発言があります。再読み込みすると消えます。<button type="button" onClick={() => { setActiveId(hiddenUnsaved[0].id); setSelectedId(hiddenUnsaved[0].id); setPage('chat') }}>会話を確認</button></div>}
        {page === 'chat' && <ChatPage active={active} conversation={conversation} reveal={reveal} endRef={endRef} chatPinnedRef={chatPinnedRef} onChangeCharacter={() => { setSelectedId(activeId); setPage('characters') }} avatar={{ binding: director.binding, reduceMotion: preferences.reduceMotion || systemReducedMotion, voiceError: director.voiceError }} onComposerFocus={director.setComposerFocus} memories={memoryState.memories[activeId]} memoryCard={memoryState.card?.characterId === activeId ? memoryState.card : null} quiz={quiz} />}
        {page === 'characters' && <CharacterPage selectedId={selectedId} onSelect={setSelectedId} onProfile={() => setPage('profile')} />}
        {page === 'profile' && <ProfilePage selected={selected} affinity={conversation.affinities[selectedId]} memories={memoryState.memories[selectedId]} quizSolved={quiz.progress[selectedId].solved.length} recollection={memoryNotes.recollections[selectedId]?.text ?? ''} onForget={() => memoryNotes.forget(selectedId)} onBack={() => setPage('characters')} onStart={startConversation} />}
        {page === 'settings' && <SettingsPage preferences={preferences} onChange={setPreferences} onChat={() => setPage('chat')} playerName={profile?.name ?? ''} onPlayerNameChange={changePlayerName} onTitle={() => setShowTitle(true)} />}
      </main>
      <nav className="mobile-nav" aria-label="画面を切り替える" inert={showTitle}>
        <NavButton current={page} page="chat" onClick={setPage} icon={<MessageCircle />} label="会話" />
        <NavButton current={page} page="characters" onClick={setPage} icon={<UserRound />} label="キャラ" />
        <NavButton current={page} page="settings" onClick={setPage} icon={<Settings2 />} label="設定" />
      </nav>
      {showTitle && <TitleScreen
        name={profile?.name ?? ''}
        isFirstVisit={profile === null}
        reduceMotion={preferences.reduceMotion || systemReducedMotion}
        onStart={(name) => { const first = profile === null; changePlayerName(name); if (first) leaveTitle('characters') }}
        onContinue={() => leaveTitle('chat')}
        onChooseCharacter={() => leaveTitle('characters')}
      />}
    </div>
  )
}

function NavButton({ current, page, onClick, icon, label }: { current: Page; page: Page; onClick: (page: Page) => void; icon: React.ReactNode; label: string }) {
  const isActive = current === page || (current === 'profile' && page === 'characters')
  return <button className={`nav-item ${isActive ? 'is-active' : ''}`} aria-current={isActive ? 'page' : undefined} onClick={() => onClick(page)}>{icon}<span>{label}</span></button>
}


export default App
