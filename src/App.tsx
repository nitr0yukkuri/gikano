import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { House, MessageCircle, Settings2, Sparkles, UserRound } from 'lucide-react'
import { AlbumPage, HomePage, StoryPage } from './StoryPages'
import { ending, episodes, relationship } from './story'
import { playClick } from './voice/voice-player'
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
import { useUnlocks } from './use-unlocks'
import { UnlockNotice } from './UnlockNotice'
import { GachaPage, GachaResult } from './GachaPage'
import { useRoster } from './use-roster'
import { availableLetters, BASE_CHARACTERS, isBaseCharacter, type Letter } from './roster'
import { greetingLine, lastPartner, JEALOUS_WITHIN_MS } from './greetings'
import { HIDDEN_CHARACTER } from './unlocks'

function App() {
  const [page, setPage] = useState<Page>('chat')
  const [chapter, setChapter] = useState({ index: 0, replay: false })
  const [openAlbum, setOpenAlbum] = useState(false)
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
  const visitsRef = useRef<ReturnType<typeof useGreetings>['visits']>({})
  const contextFor = useRef<(id: CharacterId) => Record<string, unknown> | undefined>(() => undefined)
  const conversation = useConversation(activeId, active, reveal, chatPinnedRef, storage, reportStorage, {
    onSend: (id) => { markTalked.current(id); avatarEvents.current.onSend?.(id) },
    onReply: (id, reply) => avatarEvents.current.onReply?.(id, reply),
    onError: (id) => avatarEvents.current.onError?.(id),
    getContext: (id) => contextFor.current(id),
  })
  const { conversations, announcement, story } = conversation
  const activeMessages = conversations[activeId]
  const { slot, day } = useTimeSlot()
  const result = ending(story)
  const reminder = conversation.storyDay && conversation.storyDay < day ? episodes[story.length - 1]?.reminder : undefined
  const welcome = useMemo(() => {
    if (activeId === 'rust' && reminder) return reminder
    if (activeId === 'rust' && result) {
      return result === '恋人' ? 'おかえり。……今日も、手をつないで帰っていい？' : '次に交換する本、選んでおいたわ。窓際の席、空けてあるから。'
    }
    return greetingLine(activeId, slot, { name: profile?.name })
  }, [activeId, slot, profile?.name, result, reminder])
  const director = useAvatarDirector({
    active,
    voiceEnabled: preferences.voice,
    reveal,
    greeting: showTitle ? null : page === 'home' ? welcome : page === 'chat' && activeMessages.length === 1 && activeMessages[0].role === 'character' ? activeMessages[0].text : null,
    onChat: page === 'chat',
  })
  avatarEvents.current = director.events
  const memoryNotes = useRecollections({ storage, reportStorage, conversations, activeId, pending: conversation.pending })
  contextFor.current = (id) => {
    const context = {
      ...(profile?.name ? { playerName: profile.name } : {}),
      ...(memoryNotes.recollections[id]?.text ? { recollection: memoryNotes.recollections[id]!.text } : {}),
      ...(id === 'rust' && story.length ? result ? { rustEnding: result } : { rustPromise: episodes[story.length - 1].promise } : {}),
      ...partnerContext(id),
    }
    return Object.keys(context).length ? context : undefined
  }
  // Who the person was talking with just before, so she can notice (and maybe sulk a little).
  function partnerContext(id: CharacterId) {
    const visits = visitsRef.current
    const partner = lastPartner(visits, id)
    const own = Date.parse(visits[id]?.talkedAt ?? '') || 0
    const minutesAgo = partner ? Math.floor((Date.now() - partner.at) / 60_000) : -1
    return partner && partner.at > own && Date.now() - partner.at <= JEALOUS_WITHIN_MS ? { lastPartner: { characterId: partner.characterId, minutesAgo } } : {}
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
  const quizSolved = BASE_CHARACTERS.reduce((sum, id) => sum + quiz.progress[id].solved.length, 0)
  const roster = useRoster({
    existingUser: profile !== null || Object.values(conversations).some((messages) => messages.some((message) => message.role === 'user')) || quizSolved > 0 || Boolean(storage.read('gikano.unlocks.v1')) || Boolean(storage.read('gikano.visits.v1')),
    previousId: activeId,
    solved: quizSolved,
  })
  const greetings = useGreetings({
    storage,
    reportStorage,
    activeId,
    messages: activeMessages,
    visible: page === 'chat' && !showTitle,
    idle: !conversation.pending && !reveal.isRevealing,
    playerName: profile?.name,
    rustEnding: result,
    addLocalLines: conversation.addLocalLines,
    play: director.playGreeting,
  })
  markTalked.current = greetings.markTalked
  visitsRef.current = greetings.visits
  const memoryState = useMemories({
    storage,
    reportStorage,
    affinities: conversation.affinities,
    activeId,
    onChat: page === 'chat' && !quiz.current,
    busy: conversation.pending || reveal.isRevealing,
    reduceMotion: preferences.reduceMotion || systemReducedMotion,
    addEventMessage: conversation.addEventMessage,
    playMemory: director.playMemory,
  })
  const unlocks = useUnlocks({
    storage,
    reportStorage,
    memories: memoryState.memories,
    quizSolved: Object.fromEntries(characters.map((character) => [character.id, quiz.progress[character.id].solved.length])),
    hiddenConversation: conversations[HIDDEN_CHARACTER],
  })
  const hidden = characters.filter((character) => unlocks.isLocked(character.id)).map((character) => character.id)
  const starterMode = roster.status === 'ready' && !roster.roster?.starterId
  const [letterSender, setLetterSender] = useState<CharacterId | null>(null)
  const [archived, setArchived] = useState<Letter | null>(null)
  const record = roster.roster
  const pending = record?.pendingReveal
  const reading = pending ? { id: pending, festival: record.festival.includes(pending) } : archived
  const badge = record ? availableLetters(record, quizSolved) : 0
  const notice = unlocks.notice && page !== 'story'
  const blocked = showTitle || notice || Boolean(reading)
  const yukata = isBaseCharacter(activeId) && Boolean(record?.festival.includes(activeId))
  const savedOutfit = preferences.outfits[activeId]
  const outfit = savedOutfit === 'knit' && activeId === 'rust' && story.length >= 4 ? 'knit' : savedOutfit === 'yukata' && yukata ? 'yukata' : 'usual'
  const avatar = { binding: director.binding, reduceMotion: preferences.reduceMotion || systemReducedMotion, voiceError: director.voiceError }
  const hiddenUnsaved = characters.filter((character) => (page !== 'chat' || character.id !== activeId) && conversations[character.id].some((message) => message.pendingValidation))
  const hasStorageErrors = Object.values(storageErrors).some((result) => result && result !== 'ok')
  const hasStorageConflict = Object.values(storageErrors).includes('conflict')

  useEffect(() => {
    if (roster.status === 'loading' || starterMode || (!unlocks.isLocked(activeId) && roster.isOwned(activeId))) return
    const next = roster.roster?.owned[0] ?? 'rust'
    setActiveId(next)
    setSelectedId(next)
  }, [activeId, unlocks, roster.status, roster.roster, starterMode])
  useEffect(() => { reportStorage('preferences', save(storage, 'gikano.preferences.v1', preferences)) }, [preferences, storage, reportStorage])
  useEffect(() => { reportStorage('character', saveActiveCharacter(storage, activeId)) }, [activeId, storage, reportStorage])
  useEffect(() => { if (profile) reportStorage('profile', save(storage, 'gikano.profile.v1', profile)) }, [profile, storage, reportStorage])
  useEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
  }, [page])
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


  function navigate(next: Page) {
    setOpenAlbum(false)
    setLetterSender(null)
    setPage(next)
  }

  function visitRust(next: Page) {
    if (!roster.isOwned('rust')) {
      setOpenAlbum(false)
      setLetterSender('rust')
      setPage('gacha')
      return
    }
    setActiveId('rust')
    setSelectedId('rust')
    setPage(next)
  }

  function startStory(index: number) {
    if (!episodes[index] || index > story.length) return
    if (index === story.length && (conversation.rustPending || conversation.affinities.rust < episodes[index].required)) {
      visitRust('chat')
      return
    }
    setChapter({ index, replay: index < story.length })
    visitRust('story')
  }

  function leaveTitle(next: Page) {
    setShowTitle(false)
    setSelectedId(activeId)
    setPage(starterMode ? 'characters' : next)
  }

  function changePlayerName(name: string) {
    setProfile({ name: cleanPlayerName(name) })
  }

  function startConversation() {
    if (unlocks.isLocked(selectedId) || !roster.isOwned(selectedId)) { setPage('gacha'); return }
    setActiveId(selectedId)
    setPage('chat')
  }

  async function startWithSelected() {
    if (!isBaseCharacter(selectedId)) return
    const saved = await roster.chooseStarter(selectedId)
    if (saved) {
      setActiveId(selectedId)
      setPage('home')
    }
  }

  async function dismissGachaResult(next: 'talk' | 'profile' | 'later') {
    if (!reading) return
    const { id } = reading
    if (pending && !await roster.dismissReveal(reading)) return
    setArchived(null)
    if (next === 'talk') { setSelectedId(id); setActiveId(id); setPage('chat') }
    if (next === 'profile') { setSelectedId(id); setPage('profile') }
  }

  function startLetterQuiz() {
    if (!isBaseCharacter(activeId)) {
      const partner = record?.owned[0] ?? 'rust'
      setActiveId(partner)
      setSelectedId(partner)
    } else if (quiz.canStart) {
      quiz.start()
    }
    setPage('chat')
  }

  function retryStorage() {
    if (storageErrors.preferences && storageErrors.preferences !== 'ok') reportStorage('preferences', save(storage, 'gikano.preferences.v1', preferences))
    if (storageErrors.character && storageErrors.character !== 'ok') reportStorage('character', saveActiveCharacter(storage, activeId))
    if (storageErrors.conversations && storageErrors.conversations !== 'ok') reportStorage('conversations', saveConversations(storage, conversations))
    if (storageErrors.affinities && storageErrors.affinities !== 'ok') reportStorage('affinities', conversation.saveProgress())
    if (storageErrors.recollections && storageErrors.recollections !== 'ok') reportStorage('recollections', save(storage, 'gikano.recollections.v1', memoryNotes.recollections))
    if (storageErrors.visits && storageErrors.visits !== 'ok') reportStorage('visits', save(storage, 'gikano.visits.v1', greetings.visits))
    if (storageErrors.unlocks && storageErrors.unlocks !== 'ok') reportStorage('unlocks', save(storage, 'gikano.unlocks.v1', unlocks.unlocks))
    if (storageErrors.quiz && storageErrors.quiz !== 'ok') reportStorage('quiz', save(storage, 'gikano.quiz.v1', quiz.progress))
    if (storageErrors.profile && storageErrors.profile !== 'ok' && profile) reportStorage('profile', save(storage, 'gikano.profile.v1', profile))
    if (storageErrors.memories && storageErrors.memories !== 'ok') reportStorage('memories', save(storage, 'gikano.memories.v1', memoryState.memories))
  }

  if (roster.status === 'loading') return <div className="app-loading" role="status">技女を準備しています…</div>

  const navigation = <>
    <NavButton current={page} page="home" onClick={navigate} icon={<House />} label="ホーム" />
    <NavButton current={page} page="chat" onClick={navigate} icon={<MessageCircle />} label="会話" />
    <NavButton current={page} page="characters" onClick={navigate} icon={<UserRound />} label="キャラ" />
    {!starterMode && <NavButton current={page} page="gacha" onClick={navigate} icon={<Sparkles />} label="ガチャ" badge={badge} />}
    <NavButton current={page} page="settings" onClick={navigate} icon={<Settings2 />} label="設定" />
  </>
  return (
    <div onClickCapture={event => { if (preferences.effects && (event.target as Element).closest('button')) playClick() }} className={`app ${page === 'gacha' ? 'app--gacha' : ''} ${preferences.textSize === 'large' ? 'text-large' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`} data-time={slot}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <a className="skip-link" href="#main-content">本文へ移動</a>
      {hasStorageErrors && <div className="storage-warning" role="alert">{hasStorageConflict ? '保存内容が変更されたか確認できないため、上書きを停止しました。別タブを確認し、未保存の内容をコピーしてから再読み込みしてください。' : '会話や設定を保存できません。ブラウザの保存設定や空き容量を確認してください。'}<button type="button" onClick={retryStorage}>保存を再試行</button></div>}
      <aside className="sidebar" aria-label="メインナビゲーション" inert={blocked || starterMode}>
        <button className="brand" onClick={() => navigate('home')} aria-label="技女 ホームへ">
          <img src="/logo-sidebar-transparent.png" alt="技女 GIKANO" />
        </button>
        <nav className="navigation" aria-label="画面を切り替える">{navigation}</nav>
      </aside>
      <main id="main-content" className={`main main--${page} ${hiddenUnsaved.length ? 'main--has-unsaved' : ''}`} inert={blocked}>
        {hiddenUnsaved.length > 0 && <div className="unsaved-global" role="status">{hiddenUnsaved.map((character) => character.name).join('・')}に未保存の発言があります。再読み込みすると消えます。<button type="button" onClick={() => { setActiveId(hiddenUnsaved[0].id); setSelectedId(hiddenUnsaved[0].id); setPage('chat') }}>会話を確認</button></div>}
        {page === 'home' && <HomePage
          active={active} avatar={avatar} affinity={conversation.affinities[activeId]} rustAffinity={conversation.affinities.rust}
          rustOwned={roster.isOwned('rust')} story={story} slot={slot} welcome={welcome} memories={memoryState.memories[activeId]}
          solved={quiz.solvedCount} outfit={outfit} yukata={yukata}
          onOutfit={value => setPreferences({ ...preferences, outfits: { ...preferences.outfits, [activeId]: value } })}
          onPage={navigate} onStory={startStory} onMeetRust={() => visitRust('home')}
          onQuiz={() => { if (quiz.canStart) quiz.start(); setPage('chat') }}
        />}
        {page === 'story' && <StoryPage {...chapter} story={story} affinity={conversation.affinities.rust}
          voice={preferences.voice && !blocked} onComplete={conversation.finishEpisode}
          onLeave={() => navigate(chapter.replay ? 'album' : 'home')} onTalk={() => visitRust('chat')} />}
        {page === 'album' && <AlbumPage story={story} memories={memoryState.memories}
          owned={id => roster.isOwned(id) && !unlocks.isLocked(id)} onReplay={startStory}
          onHome={() => navigate('home')} onLetters={() => { setOpenAlbum(true); setPage('gacha') }} />}
        {page === 'chat' && <ChatPage outfit={outfit} relationshipLabel={relationship(activeId, conversation.affinities[activeId], story)} active={active} conversation={conversation} reveal={reveal} endRef={endRef} chatPinnedRef={chatPinnedRef} onChangeCharacter={() => { setSelectedId(activeId); setPage('characters') }} avatar={avatar} onComposerFocus={director.setComposerFocus} memories={memoryState.memories[activeId]} memoryCard={memoryState.card?.characterId === activeId ? memoryState.card : null} quiz={quiz} />}
        {page === 'characters' && <CharacterPage selectedId={selectedId} onSelect={setSelectedId} onProfile={() => { if (starterMode) void startWithSelected(); else setPage('profile') }} onLocked={(id) => { setPage('gacha'); setLetterSender(id) }} isLocked={(id) => !roster.isOwned(id)} isSecretLocked={unlocks.isLocked} starterMode={starterMode} busy={roster.busy} error={roster.error} />}
        {page === 'profile' && <ProfilePage selected={selected} affinity={conversation.affinities[selectedId]} memories={memoryState.memories[selectedId]} quizSolved={quiz.progress[selectedId].solved.length} recollection={memoryNotes.recollections[selectedId]?.text ?? ''} onForget={() => memoryNotes.forget(selectedId)} onBack={() => setPage('characters')} onStart={startConversation} />}
        {page === 'gacha' && <GachaPage
          roster={roster.roster} busy={roster.busy} error={roster.error} quizSolved={quizSolved}
          assemblyLocked={unlocks.isLocked(HIDDEN_CHARACTER)} initialSender={letterSender} initialAlbum={openAlbum}
          onOpen={(letter) => { void roster.open(letter) }} onRead={setArchived}
          onChat={startLetterQuiz}
          onCollection={() => setPage('characters')}
        />}
        {page === 'settings' && <SettingsPage preferences={preferences} onChange={setPreferences} onChat={() => setPage('chat')} playerName={profile?.name ?? ''} onPlayerNameChange={changePlayerName} onTitle={() => setShowTitle(true)} />}
      </main>
      <nav className="mobile-nav" aria-label="画面を切り替える" inert={blocked || starterMode}>{navigation}</nav>
      {!showTitle && notice && !reading && <UnlockNotice
        character={characters.find((character) => character.id === HIDDEN_CHARACTER)!}
        onMeet={() => { unlocks.dismissNotice(); setSelectedId(HIDDEN_CHARACTER); setActiveId(HIDDEN_CHARACTER); setPage('chat') }}
        onLater={unlocks.dismissNotice}
      />}
      {!showTitle && reading && <GachaResult
        key={reading.id + reading.festival} letter={reading} fresh={Boolean(pending)}
        voice={preferences.voice} busy={roster.busy} error={roster.error}
        onClose={(next) => { void dismissGachaResult(next) }}
      />}
      {showTitle && <TitleScreen
        name={profile?.name ?? ''}
        isFirstVisit={profile === null}
        hidden={hidden}
        reduceMotion={preferences.reduceMotion || systemReducedMotion}
        onStart={(name) => { const first = profile === null; changePlayerName(name); if (first) leaveTitle('characters') }}
        onContinue={() => leaveTitle('home')}
        onChooseCharacter={() => leaveTitle('characters')}
      />}
    </div>
  )
}

function NavButton({ current, page, onClick, icon, label, badge }: { current: Page; page: Page; onClick: (page: Page) => void; icon: React.ReactNode; label: string; badge?: number }) {
  const isActive = current === page || (page === 'home' && (current === 'album' || current === 'story')) || (current === 'profile' && page === 'characters')
  return <button className={`nav-item ${isActive ? 'is-active' : ''}`} aria-current={isActive ? 'page' : undefined} onClick={() => onClick(page)}>{icon}<span>{label}</span>{badge && badge > 0 ? <b className="nav-badge" aria-label={`開けられる手紙${badge}通`}>{badge}</b> : null}</button>
}


export default App
