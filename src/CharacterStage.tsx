import type { CSSProperties } from 'react'
import { Heart } from 'lucide-react'
import affinityPolicy from '../shared/affinity-policy.json'
import type { Character } from './characters'

const initialAffinity = affinityPolicy.initial

export function CharacterStage({ character, affinity }: { character: Character; affinity: number | null }) {
  const value = affinity ?? initialAffinity
  const percentage = (value - affinityPolicy.min) / (affinityPolicy.max - affinityPolicy.min) * 100
  const style = { '--character-accent': character.accent, '--stage-background': character.stage ? `url("${character.stage.background}")` : undefined } as CSSProperties
  return <section className={`stage ${character.stage ? 'stage--scene' : ''}`} style={style} aria-label={`${character.name}の表示`}>
    <div className="stage-top">
      <span className="stage-badge"><span /> {character.name}</span>
      <div
        className="affinity"
        role="meter"
        aria-label={`${character.name}への好感度`}
        aria-valuemin={affinityPolicy.min}
        aria-valuemax={affinityPolicy.max}
        aria-valuenow={value}
        aria-valuetext={affinity === null ? `表示例 ${value} / ${affinityPolicy.max}` : `${value} / ${affinityPolicy.max}`}
      >
        <div className="affinity-label"><span><Heart size={13} aria-hidden="true" /> 好感度</span>{affinity !== null && <span>{affinity}</span>}</div>
        <div className="affinity-track" aria-hidden="true"><span style={{ width: `${percentage}%` }} /></div>
      </div>
    </div>
    <div className="stage-image"><img key={character.id} src={character.stage?.image ?? character.image} alt={`${character.name}のキャラクターイメージ`} /></div>
  </section>
}
