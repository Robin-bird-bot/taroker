import type { CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { fitsIn, offerTitle, perkTitle, type PerkInfo, type TarotInfo } from '../info'
import { PerkCard, SlotPicture } from '../pieces/Perk'
import { fitsEmpty, isSame, type Chosen } from './chosen'
import { slotWidth, type Sizes } from './sizes'

interface Props {
  tarots: TarotInfo[]
  spare: PerkInfo[]
  sizes: Sizes
  chosen: Chosen | null
  /** Every slot it can go into has a frame, also the ones that are taken. */
  trying: PerkInfo | null
  /** Perks that fit an empty slot have an exclamation mark. */
  hasMarks: boolean
  onChoose: (chosen: Chosen) => void
}
export const inUnits = (wide: number) => ({ '--wide': wide.toFixed(2) }) as CSSProperties
/** What pointing at something tells about it. */
export const about = (at: Chosen) => ({ 'data-about': JSON.stringify(at) })

const SUITS = { any: 'Any', swords: 'Swords', pentagrams: 'Pentagrams', cups: 'Cups', wands: 'Wands' }

/** A player's Tarots in a row with their slots below them, and the perks that are not in one. */
export function OwnTarots({ tarots, spare, sizes, chosen, trying, hasMarks, onChoose }: Props) {
  return (
    <div className="own">
      <div className={`own-tarots of-${tarots.length}`}>
        {tarots.length === 0 && <span className="dim">No Tarots</span>}
        {tarots.map((tarot) => {
          const at: Chosen = { tarot: tarot.id }
          return (
            <div key={tarot.id} className={`own-tarot ${isSame(at, chosen) ? 'on' : ''}`} data-own={tarot.id} style={inUnits(sizes.place)} {...about(at)}>
              <button className="own-face" style={inUnits(sizes.tarot)} aria-label={tarot.name} aria-pressed={isSame(at, chosen)} data-moves={tarot.id} onClick={() => onChoose(at)}>
                <Card item={{ kind: 'tarot', id: tarot.id, tarot: tarot.tarot }} game="warot" showText decorative />
              </button>
              <div className="own-slots">
                {tarot.slots.map((slot, i) => {
                  const here: Chosen = { tarot: tarot.id, slot: i }
                  const fits = trying !== null && fitsIn(trying, tarot.id, i)
                  return (
                    <button
                      key={i}
                      className={`own-slot ${slot.perk ? 'full' : ''} ${fits ? 'fits' : ''} ${isSame(here, chosen) ? 'on' : ''}`}
                      style={inUnits(slotWidth(sizes, tarot.slots.length))}
                      data-slot={i}
                      data-moves={`${tarot.id} ${i}`}
                      aria-label={`${tarot.name}, slot ${i + 1}: ${slot.perk ? perkTitle(slot.perk) : 'empty'}`}
                      aria-pressed={isSame(here, chosen)}
                      {...(slot.perk && about(here))}
                      onClick={() => onChoose(here)}
                    >
                      <SlotPicture slot={slot} />
                      <small aria-hidden="true">{slot.perk ? slot.perk.name : SUITS[slot.takes]}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {spare.length > 0 && (
        <div className="own-perks">
          {spare.map((perk) => {
            const at: Chosen = { perk: perk.key }
            return (
              <button key={perk.key} className={`own-perk ${isSame(at, chosen) ? 'on' : ''}`} style={inUnits(sizes.perk)} data-moves={perk.key} aria-label={offerTitle({ perk })} aria-pressed={isSame(at, chosen)} {...about(at)} onClick={() => onChoose(at)}>
                <PerkCard perk={perk} />
                {hasMarks && fitsEmpty(perk, tarots) && <Mark />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** This perk could go into an empty slot right now. */
export const Mark = () => (
  <i className="fits-mark" role="img" aria-label="Fits an empty slot">
    !
  </i>
)
