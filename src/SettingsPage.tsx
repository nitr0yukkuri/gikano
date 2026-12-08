import { ArrowLeft, Sparkles, Volume2 } from 'lucide-react'
import type { Preferences } from './types'

export function SettingsPage({ preferences, onChange, onChat }: { preferences: Preferences; onChange: (p: Preferences) => void; onChat: () => void }) {
  return <section className="page-content settings-page">
    <button className="back-link" onClick={onChat}><ArrowLeft size={16} /> 会話に戻る</button>
    <header className="page-header"><span className="eyebrow eyebrow--line">PREFERENCES</span><h1>設定</h1></header>
    <div className="settings-list">
      <section className="settings-group"><h2>サウンド</h2>
        <div className="setting-row"><div className="setting-label"><Volume2 /><div><strong>キャラクターの声</strong><p>Rust の台詞を読み上げます。BGM は準備中です</p></div></div>
          <button type="button" className={`switch ${preferences.voice ? 'is-on' : ''}`} role="switch" aria-checked={preferences.voice} aria-label="キャラクターの声" onClick={() => onChange({ ...preferences, voice: !preferences.voice })}><span /></button>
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
