import type { CSSProperties } from 'react'
import { ArrowLeft, Check, ChevronRight, MessageCircle } from 'lucide-react'
import { characters, type Character, type CharacterId } from './characters'

export function CharacterPage({ selectedId, onSelect, onProfile }: { selectedId: CharacterId; onSelect: (id: CharacterId) => void; onProfile: () => void }) {
  return (
    <section className="page-content character-page">
      <header className="page-header"><h1>技術から生まれた、彼女たち。</h1><p>気になる子を選んで、話しかけてみよう。</p></header>
      <div className="character-grid" role="group" aria-label="会話するキャラクター">
        {characters.map((character) => <button key={character.id} className={`character-card ${selectedId === character.id ? 'is-selected' : ''}`} onClick={() => onSelect(character.id)} aria-pressed={selectedId === character.id}>
          <div className="card-visual" style={{ '--character-accent': character.accent } as CSSProperties}>
            <img src={character.image} alt="" />
            {selectedId === character.id && <span className="selected-mark"><Check size={18} aria-hidden="true" /></span>}
          </div>
          <div className="card-content"><h2>{character.name}</h2><p>{character.description}</p><span className="card-quote">「{character.quote}」</span></div>
        </button>)}
      </div>
      <div className="character-actions"><button className="primary-button" onClick={onProfile}>紹介を見る <ChevronRight size={17} /></button></div>
    </section>
  )
}

export function ProfilePage({ selected, onBack, onStart }: { selected: Character; onBack: () => void; onStart: () => void }) {
  return (
    <section className="page-content profile-page">
      <button className="back-link" onClick={onBack}><ArrowLeft size={16} /> キャラ一覧に戻る</button>
      <div className="profile-layout">
        <div className="profile-visual"><img src={selected.image} alt={`${selected.name}のキャラクターイメージ`} /></div>
        <div className="profile-details">
          <span className="eyebrow eyebrow--line">CHARACTER PROFILE</span>
          <p className="profile-category">{selected.category}</p>
          <h1>{selected.name}</h1>
          <p className="profile-quote">「{selected.quote}」</p>
          <p className="profile-introduction">{selected.introduction}</p>
          <div className="profile-topics"><h2>こんな話ができるかも</h2><ul>{selected.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul></div>
          <button className="primary-button profile-start" onClick={onStart}><MessageCircle size={18} /> この子と話す <ChevronRight size={17} /></button>
        </div>
      </div>
    </section>
  )
}
