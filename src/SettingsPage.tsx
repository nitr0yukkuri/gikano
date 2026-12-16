import { useEffect, useState } from 'react'
import { ArrowLeft, Home, Sparkles, UserRound, Volume2 } from 'lucide-react'
import { MAX_PLAYER_NAME } from './storage'
import type { Preferences } from './types'

export function SettingsPage({ preferences, onChange, onChat, playerName = '', onPlayerNameChange, onTitle }: { preferences: Preferences; onChange: (p: Preferences) => void; onChat: () => void; playerName?: string; onPlayerNameChange?: (name: string) => void; onTitle?: () => void }) {
  // Saved when the field loses focus, so spaces typed in the middle are kept.
  const [nameDraft, setNameDraft] = useState(playerName)
  useEffect(() => setNameDraft(playerName), [playerName])
  return <section className="page-content settings-page">
    <button className="back-link" onClick={onChat}><ArrowLeft size={16} /> 会話に戻る</button>
    <header className="page-header"><span className="eyebrow eyebrow--line">PREFERENCES</span><h1>設定</h1></header>
    <div className="settings-list">
      <section className="settings-group"><h2>あなた</h2>
        <div className="setting-row"><div className="setting-label"><UserRound /><div><strong>呼ばれ方</strong><p>空欄なら「あなた」と呼ばれます</p></div></div>
          <input className="setting-input" aria-label="呼ばれ方" value={nameDraft} maxLength={MAX_PLAYER_NAME} placeholder="あなた" onChange={(event) => setNameDraft(event.target.value)} onBlur={() => onPlayerNameChange?.(nameDraft)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        </div>
        {onTitle && <div className="setting-row"><div className="setting-label"><Home /><div><strong>タイトル画面</strong><p>はじめの画面に戻ります</p></div></div>
          <button type="button" className="setting-button" onClick={onTitle}>タイトルへ</button>
        </div>}
      </section>
      <section className="settings-group"><h2>サウンド</h2>
        <div className="setting-row"><div className="setting-label"><Volume2 /><div><strong>キャラクターの声</strong><p>会話や物語、手紙の台詞を読み上げます</p></div></div>
          <button type="button" className={`switch ${preferences.voice ? 'is-on' : ''}`} role="switch" aria-checked={preferences.voice} aria-label="キャラクターの声" onClick={() => onChange({ ...preferences, voice: !preferences.voice })}><span /></button>
        </div>
        <div className="setting-row"><div className="setting-label"><Sparkles /><div><strong>操作音</strong><p>ボタンを押すと小さな音が鳴ります</p></div></div>
          <button type="button" className={`switch ${preferences.effects ? 'is-on' : ''}`} role="switch" aria-checked={preferences.effects} aria-label="操作音" onClick={() => onChange({ ...preferences, effects: !preferences.effects })}><span /></button>
        </div>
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
