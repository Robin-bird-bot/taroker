import { isJoker, type PlayingCard, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isOpen, strength, type Held } from './cards'
import { PERKS } from './perks'
import { other, type Lane, type Perk, type Player, type TarotId } from './state'
import { TAROTS } from './tarots'

/** How much something adds to a card's attack and defense. */
export type Delta = readonly [attack: number, defense: number]

/** Where a change comes from. `floor` stops a number at 0. `unseen` is something this player may not know. */
export type Source = { by: 'tarot'; id: TarotId } | { by: 'perk'; perk: Perk } | { by: 'floor' } | { by: 'unseen' }
export interface Change {
  from: Source
  attack: number
  defense: number
  /** It comes from the card next to it. */
  nextTo?: true
  /** This player may not know what it comes from. Their view leaves it out. */
  unseenBy?: Seat
}
/** A card's attack and defense, and everything that made them so. The start plus the changes is always the total. */
export interface Numbers {
  start: number
  attack: number
  defense: number
  changes: Change[]
}

/** What there is to know about a player to work out their cards. All of it can be seen by both players, apart from the cards. */
export type Owner = Pick<Player, 'tarots' | 'lanes' | 'mana' | 'tower' | 'rally'>

/** A card while its numbers are being worked out. */
export interface Subject {
  held: Held
  rank: Rank
  owner: Owner
  /** Where it is in play, or null in the hand and in the discard pile. */
  lane: Lane | null
  /** Its numbers so far. */
  attack: number
  defense: number
}

/** The perk that changes a card, wherever it is. A card never has more than one. */
export const perkOf = ({ tarots }: Pick<Player, 'tarots'>, card: PlayingCard): Perk | null =>
  isJoker(card) ? null : tarots.flatMap(({ perks }) => perks).find((perk) => perk?.ranks.includes(card.rank)) ?? null
/** What a card's perk does, if it has one. */
export const effectOf = (player: Pick<Player, 'tarots'>, card: PlayingCard) => {
  const perk = perkOf(player, card)
  return perk ? PERKS[perk.id] : null
}

/**
 * The one place that works out attack and defense. The numbers on the cards, the fights, the windows and the
 * log all come from here. A Joker has no numbers.
 *
 * In this order: the Lovers, the other Tarots, the card's own perk, the cards next to it, what happened this
 * round. Then nothing is below 0, and Glass Cannon comes last.
 */
export function numbers(players: readonly Owner[], seat: Seat, held: Held, lane: Lane | null): Numbers | null {
  const { card, marks } = held
  if (isJoker(card)) return null
  const owner = players[seat]
  const start = strength(card.rank)
  const result: Numbers = { start, attack: start, defense: start, changes: [] }
  const add = (from: Source, delta: Delta | null | undefined, more?: Pick<Change, 'nextTo' | 'unseenBy'>) => {
    if (!delta || (delta[0] === 0 && delta[1] === 0)) return
    result.attack += delta[0]
    result.defense += delta[1]
    result.changes.push({ from, attack: delta[0], defense: delta[1], ...more })
  }
  const subject = (): Subject => ({ held, rank: card.rank, owner, lane, attack: result.attack, defense: result.defense })

  const tarots = owner.tarots.map(({ id }) => id).sort((a, b) => (TAROTS[a].order ?? 0) - (TAROTS[b].order ?? 0))
  for (const id of tarots) add({ by: 'tarot', id }, TAROTS[id].numbers?.(subject()))

  const perk = perkOf(owner, card)
  if (perk) add({ by: 'perk', perk }, PERKS[perk.id].numbers?.(subject()))
  if (lane !== null) {
    for (const side of [-1, 1] as const) {
      const near = owner.lanes[lane + side]
      const nearPerk = near && perkOf(owner, near.card)
      // Seen from the card with the perk, this one is on the other side.
      if (nearPerk) {
        const hidden = isOpen(near) ? {} : { unseenBy: other(seat) }
        add({ by: 'perk', perk: nearPerk }, PERKS[nearPerk.id].nextToIt?.(side === -1 ? 'right' : 'left'), { nextTo: true, ...hidden })
      }
    }
  }
  if (owner.rally?.now) add({ by: 'perk', perk: owner.rally.perk }, [4, 0], owner.rally.unseenBy === undefined ? {} : { unseenBy: owner.rally.unseenBy })
  for (const { perk: curse, unseenBy } of marks?.curses ?? []) add({ by: 'perk', perk: curse }, [-4, 0], unseenBy === undefined ? {} : { unseenBy })

  add({ by: 'floor' }, [Math.max(0, -result.attack), Math.max(0, -result.defense)])
  if (perk) add({ by: 'perk', perk }, PERKS[perk.id].last?.(subject()))
  return result
}

/** The Fool's luck, added when the attack happens. */
export function withRoll(before: Numbers, roll: number): Numbers {
  const changes: Change[] = [...before.changes, { from: { by: 'tarot', id: 'fool' }, attack: roll, defense: 0 }]
  const attack = before.attack + roll
  if (attack < 0) changes.push({ from: { by: 'floor' }, attack: -attack, defense: 0 })
  return { ...before, attack: Math.max(0, attack), changes }
}
