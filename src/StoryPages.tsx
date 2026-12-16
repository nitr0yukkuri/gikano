import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowLeft, BookOpen, CalendarDays, Camera, ChevronRight, Heart, LockKeyhole, Mail, MessageCircle, Puzzle, Shirt, Volume2 } from 'lucide-react'
import { CharacterStage, type StageAvatarProps } from './CharacterStage'
import { Silhouette } from './Silhouette'
import { characters, type Character, type CharacterId } from './characters'
import type { TimeSlot } from './greetings'
import { milestonesFor, type Memories } from './memories'
import { ending, episodes, relationship, storyLine, type Story } from './story'
import { voicePlayer } from './voice/voice-player'
import type { Outfit, Page } from './types'

const slotNames = { morning: '朝', day: '昼', evening: '放課後', night: '夜' }
const chapter = (index: number) => index === episodes.length - 1 ? '最終話' : `第${index + 1}話`

export function Scene({ index }: { index: number }) {
  return <span className="story-art" role="img" aria-label={episodes[index].place}
    style={{ '--col': index % 2, '--row': Math.floor(index / 2) } as CSSProperties} />
}

type HomeProps = {
  active: Character
  avatar: StageAvatarProps
  affinity: number
  rustAffinity: number
  rustOwned: boolean
  story: Story
  slot: TimeSlot
  welcome: string
  memories: number[]
  solved: number
  outfit: Outfit
  yukata: boolean
  onOutfit: (value: Outfit) => void
  onPage: (page: Page) => void
  onStory: (index: number) => void
  onQuiz: () => void
  onMeetRust: () => void
}

export function HomePage({ active, avatar, affinity, rustAffinity, rustOwned, story, slot, welcome, memories, solved, outfit, yukata, onOutfit, onPage, onStory, onQuiz, onMeetRust }: HomeProps) {
  const [wardrobe, setWardrobe] = useState(false)
  const index = story.length
  const next = episodes[index]
  const result = ending(story)
  const remaining = next ? Math.max(0, next.required - rustAffinity) : 0
  const knit = active.id === 'rust' && index >= 4
  const date = new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' })
  return <section className="campus">
    <div className="campus-view">
      <CharacterStage character={active} affinity={affinity} avatar={avatar} memories={memories} outfit={outfit} />
      <div className="school-date"><CalendarDays size={17} />{date}<span>{slotNames[slot]}</span></div>
      {(knit || yukata) && <div className="wardrobe">
        <button aria-expanded={wardrobe} onClick={() => setWardrobe(!wardrobe)}><Shirt size={18} /> 衣装</button>
        {wardrobe && <div>{(['usual', 'knit', 'yukata'] as const).map(value => {
          if ((value === 'knit' && !knit) || (value === 'yukata' && !yukata)) return null
          return <button key={value} aria-pressed={value === outfit} onClick={() => { onOutfit(value); setWardrobe(false) }}>
            {{ usual: 'いつもの服', knit: '古書店のニット', yukata: '夏祭りの浴衣' }[value]}
          </button>
        })}<small>特別衣装はイラストで表示</small></div>}
      </div>}
      <div className="campus-greeting">
        <h1>{active.name}<span><Heart size={14} fill="currentColor" /> {relationship(active.id, affinity, story)} ・ {affinity}</span></h1>
        <p>{welcome}</p>
        <button className="primary-button" onClick={() => onPage('chat')}><MessageCircle size={18} /> {active.name} と話す <ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="campus-agenda">
      <header><span>AFTER SCHOOL</span><h2>ふたりの放課後</h2></header>
      <button className="chapter-preview" onClick={() => {
        if (!rustOwned) onMeetRust()
        else if (result) onPage('album')
        else onStory(index)
      }}>
        {rustOwned ? <Scene index={Math.min(index, episodes.length - 1)} /> : <span className="story-art story-art--locked"><Silhouette id="rust" /></span>}
        <span className="chapter-ribbon"><BookOpen size={15} /> Rust 編　{result ? '読了' : chapter(index)}</span>
        <span className="chapter-description">
          <strong>{result ? (result === '恋人' ? 'ふたりの「また明日」' : '窓際の親友') : next.title}</strong>
          <span>{!rustOwned ? '手紙を開いてRustに会う' : result ? 'アルバムで読み返す' : remaining ? `Rustの好感度 あと${remaining}で解放` : index ? '約束の場所へ行く' : '物語を始める'} <ChevronRight size={17} /></span>
        </span>
      </button>
      {rustOwned && index > 0 && !result && <div className="next-promise"><Mail size={17} /><p><b>Rustとの約束</b>{episodes[index - 1].promise}</p></div>}
      <div className="campus-links">
        <button onClick={onQuiz}><Puzzle /><strong>一緒に勉強</strong><small>{active.name} ・ 正解 {solved}問</small></button>
        <button onClick={() => onPage('album')}><Camera /><strong>思い出</strong><small>アルバムを開く</small></button>
      </div>
    </div>
  </section>
}

type StoryProps = {
  index: number; story: Story; voice: boolean; affinity: number; replay: boolean
  onComplete: (index: number, choice: number) => void
  onLeave: () => void; onTalk: () => void
}

export function StoryPage({ index, story, voice, affinity, replay, onComplete, onLeave, onTalk }: StoryProps) {
  const episode = episodes[index]
  const quiz = episode.quiz
  const [step, setStep] = useState<'intro' | 'talk' | 'quiz' | 'hint' | 'solved' | 'answer' | 'end'>('intro')
  const [choice, setChoice] = useState(0)
  const [silent, setSilent] = useState(false)
  const [gain, setGain] = useState(0)
  const final = index === episodes.length - 1
  const text = {
    intro: episode.intro, talk: storyLine(index, story), quiz: quiz?.question, hint: quiz?.hint, solved: quiz?.solved,
    answer: episode.answers[choice], end: final ? (choice === 0 ? '次の放課後も、その次も。今度は恋人として、あなたの隣にいたい。' : '明日、図書室で。読みたい本が、まだたくさんあるの。') : episode.promise,
  }[step]!
  const spoken = step !== 'intro' && step !== 'quiz'
  function speak() {
    setSilent(false)
    void voicePlayer.speak('rust', text, step === 'answer' || step === 'end' ? 'shy' : 'normal').catch(() => setSilent(true))
  }
  useEffect(() => {
    if (!voice || !spoken) return
    const timer = window.setTimeout(speak, 80)
    return () => { window.clearTimeout(timer); voicePlayer.stop() }
  }, [text, spoken, voice])
  function finish() {
    if (!replay) {
      setGain(Math.min(episode.reward, 100 - affinity))
      onComplete(index, choice)
    }
    setStep('end')
  }
  return <section className="story-view">
    <Scene index={index} />
    <header><button className="back-link" onClick={onLeave}><ArrowLeft size={17} />{replay ? 'アルバム' : 'ホーム'}</button>
      <h1>{chapter(index)}　{episode.title}</h1><span>{episode.place}</span></header>
    <div className="story-dialogue">
      <div className="story-speaker">{step === 'intro' ? episode.place : 'Rust'}
        {spoken && voice && <button onClick={speak} aria-label="もう一度聴く"><Volume2 size={17} />{silent && '再試行'}</button>}
      </div>
      <div key={step} className="scene-lines" aria-live="polite">
        {step === 'end' && <h2>{final ? (choice === 0 ? '恋人エンド　ふたりの「また明日」' : '親友エンド　窓際のふたり') : '次の約束'}</h2>}
        <p>{text}</p>
        {quiz && (step === 'quiz' || step === 'hint') && <pre>{quiz.code}</pre>}
        {step === 'end' && !replay && <small>思い出をアルバムに追加{gain > 0 && `　♥ 好感度 +${gain}`}{index === 3 && '　衣装「古書店のニット」を解放'}</small>}
      </div>
      <div className="scene-buttons">
        {step === 'intro' && <button onClick={() => setStep('talk')}>続きを読む <ChevronRight size={16} /></button>}
        {step === 'talk' && quiz && <button onClick={() => setStep('quiz')}>一緒にコードを見る</button>}
        {(step === 'quiz' || step === 'hint') && quiz && quiz.options.map((label, i) =>
          <button key={label} onClick={() => setStep(i === quiz.correct ? 'solved' : 'hint')}>{label}</button>)}
        {((step === 'talk' && !quiz) || step === 'solved') && episode.choices.map((label, i) =>
          <button key={label} onClick={() => { setChoice(i); setStep('answer') }}>{label}</button>)}
        {step === 'answer' && final && !replay && <button onClick={() => setStep('talk')}>選び直す</button>}
        {step === 'answer' && <button onClick={finish}>{final ? 'エンディングへ' : '次の約束を聞く'}</button>}
        {step === 'end' && <>
          <button onClick={onLeave}>{replay ? 'アルバムに戻る' : 'ホームに戻る'}</button>
          <button onClick={onTalk}>Rustと話す</button>
        </>}
      </div>
      {final && !replay && step === 'answer' && <small>エンディングに進むと、これからの関係が「{choice === 0 ? '恋人' : '親友'}」に決まります。</small>}
      {replay && <small>読み返し中 ・ 選択を変えても記録は変わりません</small>}
    </div>
  </section>
}

export function AlbumPage({ story, memories, owned, onReplay, onHome, onLetters }: {
  story: Story; memories: Memories; owned: (id: CharacterId) => boolean
  onReplay: (index: number) => void; onHome: () => void; onLetters: () => void
}) {
  return <section className="page-content school-album">
    <button className="back-link" onClick={onHome}><ArrowLeft size={16} /> ホームへ</button>
    <header className="page-header"><h1>思い出アルバム</h1><p>Rust 編　{story.length} / {episodes.length} 話　{ending(story)}</p></header>
    <div className="photo-grid">{episodes.map((episode, index) => {
      const locked = index >= story.length
      return <button key={episode.title} disabled={locked} onClick={() => onReplay(index)}>
        {locked ? <span className="locked-photo"><LockKeyhole />{index === 0 ? 'ホームからスタート' : `第${index}話読了・好感度${episode.required}`}</span> : <Scene index={index} />}
        <small>{chapter(index)}</small><strong>{locked && index > story.length ? '？？？' : episode.title}</strong>
        {!locked && <span>「{episode.choices[story[index]]}」</span>}
      </button>
    })}</div>
    <h2>会話の思い出</h2>
    {characters.filter(c => owned(c.id)).map(c => <details key={c.id}>
      <summary>{c.name}　{memories[c.id].length} / {milestonesFor(c.id).length}</summary>
      {milestonesFor(c.id).map(m => <p key={m.at}>{memories[c.id].includes(m.at) ? <><b>{m.title}</b>　{m.line}</> : `好感度 ${m.at} で解放`}</p>)}
    </details>)}
    <button className="primary-button" onClick={onLetters}><Mail size={17} /> 手紙帳へ</button>
  </section>
}
