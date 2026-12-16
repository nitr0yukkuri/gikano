import type { CSSProperties } from 'react'
import { characters, type CharacterId } from './characters'

/** Only the transparent cutout's outline is used, even when the card is selected. */
export function Silhouette({ id }: { id: CharacterId }) {
  const character = characters.find(item => item.id === id)!
  return <span aria-hidden="true" className="silhouette" style={{
    '--cutout': `url("${character.stage?.image}")`,
    '--tint': character.accent,
  } as CSSProperties} />
}
