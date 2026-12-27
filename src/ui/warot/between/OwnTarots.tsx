import type { CSSProperties } from 'react'
import type { Shape } from '../../table/screen'
import { offerTitle, type PerkInfo, type TarotInfo } from '../info'
import { PerkCard } from '../pieces/Perk'
import { TarotCard } from '../pieces/TarotCard'

/** What is being looked at: a Tarot, a perk in one of its slots, or a perk that is not on a Tarot. */
export type Chosen = { tarot: string } | { tarot: string; slot: number } | { perk: string }

/** How wide the cards are, in u: the Tarots, four of them, and the perks below. */
const WIDE: Record<Shape, [tarot: number, four: number, perk: number]> = { computer: [19, 17, 11], sideways: [10.6, 10, 6.2], upright: [14.4, 11, 9.6] }

interface Props {
  tarots: TarotInfo[]
  spare: PerkInfo[]
  shape: Shape
  chosen?: Chosen | null
  /** Its places light up. */
  trying?: PerkInfo | null
  /** Only its free places. */
  freeOnly?: boolean
  onChoose: (chosen: Chosen) => void
}

/** A player's Tarots in a row, with the perks that are not on one below them. */
export function OwnTarots({ tarots, spare, shape, chosen, trying, freeOnly, onChoose }: Props) {
  const [three, four, perkWidth] = WIDE[shape]
  const width = tarots.length > 3 ? four : three
  const isOn = (at: Chosen) => JSON.stringify(at) === JSON.stringify(chosen)
  return (
    <>
      <div className="own-tarots" style={{ '--wide': width } as CSSProperties}>
        {tarots.length === 0 && <span className="dim">No Tarots</span>}
        {tarots.map((tarot) => (
          <div key={tarot.id} className={`own-tarot ${isOn({ tarot: tarot.id }) ? 'on' : ''}`} data-own={tarot.id}>
            <button className="own-open" aria-label={tarot.name} aria-pressed={isOn({ tarot: tarot.id })} onClick={() => onChoose({ tarot: tarot.id })} />
            <TarotCard tarot={tarot} showText trying={trying} freeOnly={freeOnly} onSlot={(slot) => onChoose({ tarot: tarot.id, slot })} />
          </div>
        ))}
      </div>
      {spare.length > 0 && (
        <div className="own-perks" style={{ '--wide': perkWidth } as CSSProperties}>
          {spare.map((perk) => (
            <button key={perk.key} className={`own-perk ${isOn({ perk: perk.key }) ? 'on' : ''}`} aria-label={offerTitle({ perk })} aria-pressed={isOn({ perk: perk.key })} onClick={() => onChoose({ perk: perk.key })}>
              <PerkCard perk={perk} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
/** The perk that was chosen, wherever it is. */
export const chosenPerk = (chosen: Chosen | null, tarots: TarotInfo[], spare: PerkInfo[]): PerkInfo | null => {
  if (!chosen) return null
  if ('perk' in chosen) return spare.find(({ key }) => key === chosen.perk) ?? null
  return 'slot' in chosen ? (tarots.find(({ id }) => id === chosen.tarot)?.slots[chosen.slot]?.perk ?? null) : null
}
export const chosenTarot = (chosen: Chosen | null, tarots: TarotInfo[]): TarotInfo | null =>
  chosen && 'tarot' in chosen ? (tarots.find(({ id }) => id === chosen.tarot) ?? null) : null
