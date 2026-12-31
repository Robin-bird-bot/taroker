import type { CSSProperties } from 'react'
import { RANKS } from '../../../engine/cards'

/** The little cards have room for this many. With more of a rank, all of them get narrower. */
const ROOM = 4

/**
 * How many cards of each rank are left in your deck, never in which order: which perks will do the most, and which nothing.
 * `lit` are the ranks of the perk that is picked or pointed at.
 */
export function DeckByRank({ left, lit, isNew }: { left: number[]; lit: readonly string[]; isNew: boolean }) {
  const room = Math.max(ROOM, ...left)
  return (
    <div className={`deck-ranks ${lit.length > 0 ? 'any-lit' : ''} ${isNew ? 'new' : ''}`} role="group" aria-label="Cards left in your deck" style={{ '--room': room } as CSSProperties}>
      <h3>Your deck</h3>
      {RANKS.map((rank, i) => (
        <div key={rank} className={`deck-rank ${left[i] ? '' : 'none'} ${lit.includes(rank) ? 'lit' : ''}`} role="img" aria-label={`${rank}: ${left[i]}`} style={{ '--i': i } as CSSProperties}>
          <b>{rank}</b>
          <span>
            {Array.from({ length: left[i] }, (_, card) => (
              <i key={card} />
            ))}
          </span>
          <em>{left[i]}</em>
        </div>
      ))}
    </div>
  )
}
