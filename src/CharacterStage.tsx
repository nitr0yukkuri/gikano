import { useState, type CSSProperties } from 'react'
import { Heart } from 'lucide-react'
import affinityPolicy from '../shared/affinity-policy.json'
import type { Outfit } from './types'
import type { Character } from './characters'
import { AvatarView } from './avatar/AvatarView'
import { StageInteraction } from './StageInteraction'
import { milestonesFor, nextMilestone } from './memories'
import type { MemoryCard } from './use-memories'
import type { AvatarBinding } from './avatar/use-avatar-director'

const initialAffinity = affinityPolicy.initial

export type StageAvatarProps = { binding: AvatarBinding; reduceMotion: boolean; voiceError: string }

export function CharacterStage({ character, affinity, avatar, outfit, relationshipLabel, fullBody = false, memories = [], memoryCard = null }: { character: Character; affinity: number | null; avatar?: StageAvatarProps; outfit: Outfit; relationshipLabel?: string; fullBody?: boolean; memories?: number[]; memoryCard?: MemoryCard | null }) {
  const value = affinity ?? initialAffinity
  const [canRotate, setCanRotate] = useState(false)
  const percentage = (value - affinityPolicy.min) / (affinityPolicy.max - affinityPolicy.min) * 100
  const style = { '--character-accent': character.accent, '--stage-background': character.stage ? `url("${character.stage.background}")` : undefined } as CSSProperties
  return <section className={`stage ${character.stage ? 'stage--scene' : ''}`} style={style} aria-label={`${character.name}の表示`}>
    <div className="stage-top">
      <div
        className="affinity"
        role="meter"
        aria-label={`${character.name}への好感度`}
        aria-valuemin={affinityPolicy.min}
        aria-valuemax={affinityPolicy.max}
        aria-valuenow={value}
        aria-valuetext={affinity === null ? `表示例 ${value} / ${affinityPolicy.max}` : `${value} / ${affinityPolicy.max}`}
      >
        <div className="affinity-label"><span><Heart size={13} aria-hidden="true" /> {relationshipLabel ?? '好感度'}</span>{affinity !== null && <span>{affinity}</span>}</div>
        <div className="affinity-track" aria-hidden="true">
          <span style={{ width: `${percentage}%` }} />
          {milestonesFor(character.id).map((milestone) => <i key={milestone.at} className={memories.includes(milestone.at) ? 'is-unlocked' : undefined} style={{ left: `${(milestone.at - affinityPolicy.min) / (affinityPolicy.max - affinityPolicy.min) * 100}%` }} />)}
        </div>
        {(() => {
          const next = nextMilestone(character.id, memories)
          return <p className="affinity-next">{next ? <>次の思い出まで あと <strong>{Math.max(0, next.at - value)}</strong></> : 'すべての思い出を解放'}</p>
        })()}
      </div>
    </div>
    {outfit !== 'usual' ? <div className={`illustrated-outfit look-${outfit} sender-${character.id}`} role="img" aria-label={`${character.name}の特別衣装`}><span /></div> : <StageInteraction
      key={character.id}
      characterName={character.name}
      fullBody={fullBody}
      canRotate={canRotate}
      reduceMotion={avatar?.reduceMotion ?? false}
      onPet={(x, y, width, height) => avatar ? avatar.binding.pet(x, y, width, height) : y < height * 0.32}
      onRotate={(radians) => avatar ? avatar.binding.rotate(radians) : false}
    >
      {(() => {
        const image = <img key={character.id} src={character.stage?.image ?? character.image} alt={`${character.name}のキャラクターイメージ`} />
        return character.avatar && avatar
          ? <AvatarView affinity={value} key={character.id} character={character} binding={avatar.binding} reduceMotion={avatar.reduceMotion} fullBody={fullBody} onReadyChange={setCanRotate} fallback={image} />
          : image
      })()}
    </StageInteraction>}
    {memoryCard && <div className="memory-card" role="status">
      <span>✦ 思い出 {memoryCard.index + 1} / {memoryCard.total} を解放 ✦</span>
      <strong>「{memoryCard.title}」</strong>
    </div>}
    {avatar?.voiceError && character.avatar?.voice && <p className="stage-voice-error" role="status">声: {avatar.voiceError}</p>}
  </section>
}
