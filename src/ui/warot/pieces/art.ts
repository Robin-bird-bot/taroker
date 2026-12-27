import type { Rank } from '../../../engine/cards'
import { asset } from '../../assets'

export const art = (name: string) => asset(`art/warot/${name}.png`)
export const maskOf = (name: string) => `url("${art(name)}")`

/** How wide each rank's shape is, in its own pixels. They are all as high. */
const RANK_WIDTHS: Record<Rank, number> = { 2: 56, 3: 52, 4: 64, 5: 56, 6: 52, 7: 56, 8: 56, 9: 56, 10: 96, J: 56, Q: 60, K: 64, A: 64 }
const RANK_HEIGHT = 92
/** A rank's width for its height. */
export const rankShape = (rank: Rank) => RANK_WIDTHS[rank] / RANK_HEIGHT

/** What each suit's perks glow like. */
export const SUIT_LINES = { swords: '#cec8e2', pentagrams: '#e8422c', cups: '#3888ec', wands: '#9658e2' }
export const SUIT_GLOWS = { swords: '#cec8e2', pentagrams: '#ff5a4a', cups: '#4a90ff', wands: '#b06cff' }

const SUITS = ['swords', 'pentagrams', 'cups', 'wands']
/** Fetches every small picture up front. */
export function fetchArt() {
  const names = [
    ...SUITS.flatMap((suit) => [`perk-${suit}`, `slot-${suit}`, `slot-${suit}-on`, `suit-${suit}`]),
    ...Object.keys(RANK_WIDTHS).map((rank) => `rank-${rank}`),
    ...['perk-back', 'slot-any', 'mana-r', 'mana-b', 'mana-w', 'mana-none', 'shield', 'shield-cracked', 'm-mine', 'm-moon', 'm-eye', 'm-taunt', 'lamb', 'bomb', 'i-atk', 'i-def'],
  ]
  for (const name of names) new Image().src = art(name)
}
