import type { ReactNode } from 'react'
import { Card } from '../../cards/Card'
import type { PerkInfo, TarotInfo } from '../info'
import { TarotSlots } from './Perk'

interface Props {
  tarot: TarotInfo
  showText?: boolean
  trying?: PerkInfo | null
  freeOnly?: boolean
  onSlot?: (slot: number) => void
  children?: ReactNode
}

/** A Warot Tarot with whatever is in its slots. The slots hang over its bottom edge. As wide as what it is in. */
export function TarotCard({ tarot, showText = false, trying, freeOnly, onSlot, children }: Props) {
  return (
    <div className="owned-tarot" data-tarot={tarot.id}>
      <Card item={{ kind: 'tarot', id: tarot.id, tarot: tarot.tarot }} game="warot" showText={showText} />
      <TarotSlots tarot={tarot} trying={trying} freeOnly={freeOnly} onSlot={onSlot} />
      {children}
    </div>
  )
}
