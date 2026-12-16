import type { CSSProperties } from 'react'
import { ArrowLeft, Brain, Check, ChevronRight, Lock, MessageCircle, Sparkles } from 'lucide-react'
import { characters, type Character, type CharacterId } from './characters'
import { milestonesFor } from './memories'
import { quizFor } from './quiz'
import { UNLOCK_HINT } from './unlocks'
import { Silhouette } from './Silhouette'

export function CharacterPage({ selectedId, onSelect, onProfile, onLocked, isLocked = () => false, isSecretLocked = () => false, starterMode = false, busy = false, error = '' }: { selectedId: CharacterId; onSelect: (id: CharacterId) => void; onProfile: () => void; onLocked: (id: CharacterId) => void; isLocked?: (id: CharacterId) => boolean; isSecretLocked?: (id: CharacterId) => boolean; starterMode?: boolean; busy?: boolean; error?: string }) {
  return (
    <section className="page-content character-page">
      <header className="page-header"><h1>{starterMode ? '最初に話す子を選ぼう' : '技術から生まれた、彼女たち。'}</h1><p>{starterMode ? '選んだ子とはすぐに話せます。ほかの子とはガチャで手紙を開くと出会えます。' : '気になる子を選んで、話しかけてみよう。'}</p></header>
      <div className="character-grid" role="group" aria-label="会話するキャラクター">
        {characters.map((character, index) => isSecretLocked(character.id)
          ? <button key={character.id} className="character-card character-card--locked" style={{ '--card-index': index } as CSSProperties} disabled aria-label="まだ眠っている女の子">
            <div className="card-visual"><Silhouette id={character.id} /><span className="locked-mark"><Lock size={18} aria-hidden="true" /></span></div>
            <div className="card-content"><h2>???</h2><p>まだ眠っている。</p><span className="card-quote">{UNLOCK_HINT}</span></div>
          </button>
          : isLocked(character.id) && !starterMode
          ? <button key={character.id} className="character-card character-card--unowned" style={{ '--card-index': index } as CSSProperties} onClick={() => onLocked(character.id)} aria-label={`${character.name} 未加入・手紙を開く`}>
            <div className="card-visual"><Silhouette id={character.id} /><span className="locked-mark"><Lock size={18} aria-hidden="true" /></span></div>
            <div className="card-content"><h2>{character.name}</h2><p>未加入・手紙を開く</p><span className="card-quote">出会いチケットでこの子の手紙を開こう</span></div>
          </button>
          : <button key={character.id} className={`character-card ${selectedId === character.id ? 'is-selected' : ''}`} style={{ '--card-index': index } as CSSProperties} onClick={() => onSelect(character.id)} aria-pressed={selectedId === character.id}>
          <div className="card-visual" style={{ '--character-accent': character.accent } as CSSProperties}>
            {isLocked(character.id) ? <Silhouette id={character.id} /> : <img src={character.image} alt="" />}
            {selectedId === character.id && <span className="selected-mark"><Check size={18} aria-hidden="true" /></span>}
          </div>
          <div className="card-content"><h2>{character.name}</h2><p>{character.description}</p><span className="card-quote">「{character.quote}」</span></div>
        </button>)}
      </div>
      {error && <p className="character-error" role="alert">{error}</p>}
      <div className="character-actions">{starterMode && <p>最初の相手は選択後に変更できません。</p>}<button className="primary-button" onClick={onProfile} disabled={busy}>{starterMode ? 'この子と始める' : '紹介を見る'} <ChevronRight size={17} /></button></div>
    </section>
  )
}

export function ProfilePage({ selected, affinity, memories = [], quizSolved, recollection = '', onForget, onBack, onStart }: { selected: Character; affinity?: number; memories?: number[]; quizSolved?: number; recollection?: string; onForget?: () => void; onBack: () => void; onStart: () => void }) {
  return (
    <section className="page-content profile-page">
      <button className="back-link" onClick={onBack}><ArrowLeft size={16} /> キャラ一覧に戻る</button>
      <div className="profile-layout">
        <div className="profile-visual"><img src={selected.image} alt={`${selected.name}のキャラクターイメージ`} /></div>
        <div className="profile-details">
          <h1>{selected.name}</h1>
          <p className="profile-quote">「{selected.quote}」</p>
          <p className="profile-introduction">{selected.introduction}</p>
          <div className="profile-topics"><h2>こんな話ができるかも</h2><ul>{selected.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul></div>
          {quizSolved !== undefined && quizFor(selected.id) && <p className="profile-quiz">クイズ 正解 <strong>{quizSolved}</strong> / {quizFor(selected.id)!.questions.length} 問</p>}
          <div className="profile-recollection">
            <h2><Brain size={15} aria-hidden="true" /> {selected.name}が覚えていること</h2>
            {recollection
              ? <><p>{recollection}</p>{onForget && <button type="button" className="title-link" onClick={onForget}>忘れてもらう</button>}</>
              : <p className="profile-recollection-empty">まだ何も覚えていません。たくさん話すと、名前や好きなものを覚えてくれます。</p>}
          </div>
          <div className="profile-memories">
            <h2><Sparkles size={15} aria-hidden="true" /> 思い出 <span>{memories.length} / {milestonesFor(selected.id).length}</span></h2>
            <ol>{milestonesFor(selected.id).map((milestone) => memories.includes(milestone.at)
              ? <li key={milestone.at} className="is-unlocked"><strong>「{milestone.title}」</strong><p>{milestone.line}</p></li>
              : <li key={milestone.at}><Lock size={13} aria-hidden="true" /> 好感度 {milestone.at} で解放{affinity !== undefined && affinity < milestone.at ? `（あと ${milestone.at - affinity}）` : ''}</li>)}</ol>
          </div>
          <button className="primary-button profile-start" onClick={onStart}><MessageCircle size={18} /> この子と話す <ChevronRight size={17} /></button>
        </div>
      </div>
    </section>
  )
}
