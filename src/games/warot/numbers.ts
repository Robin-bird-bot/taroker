import { isJoker, type PlayingCard, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isOpen, strength, type Held } from './cards'
import { PERKS, type PerkEffect } from './perks'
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
  /** Where the card with the perk is, if it is not the card itself: next to it, elsewhere in play, or in the hand. */
  where?: 'next' | 'play' | 'hand'
  /** It only counts in this fight, because of the card it fights. */
  against?: true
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

/** What there is to know about a player to work out their cards. */
export type Owner = Pick<Player, 'tarots' | 'lanes' | 'hand' | 'mana' | 'tower' | 'rally' | 'sore'>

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

type HasTarots = Pick<Player, 'tarots'>
/** The perks that change a card, wherever it is. Only a Queen can have more than one, on The Lovers. */
export const perksOf = ({ tarots }: HasTarots, card: PlayingCard): Perk[] =>
  isJoker(card) ? [] : tarots.flatMap(({ perks }) => perks.filter((perk) => perk !== null && perk.ranks.includes(card.rank)) as Perk[])
/** The perk of a card that does something, if it has one. */
export const perkWith = (player: HasTarots, card: PlayingCard, does: keyof PerkEffect): Perk | null => perksOf(player, card).find(({ id }) => PERKS[id][does]) ?? null
/** What that perk does. */
export const effectWith = <Does extends keyof PerkEffect>(player: HasTarots, card: PlayingCard, does: Does): PerkEffect[Does] | undefined => {
  const perk = perkWith(player, card, does)
  return perk ? PERKS[perk.id][does] : undefined
}
/** Lets every perk of a card change it at some moment, such as when its owner's turn begins. */
export const changedBy = (player: HasTarots, held: Held, moment: 'enters' | 'turnInPlay' | 'turnInHand' | 'friendDied' | 'killed'): Held =>
  perksOf(player, held.card).reduce((now, { id }) => PERKS[id][moment]?.(now) ?? now, held)

/**
 * The one place that works out attack and defense. The numbers on the cards, the fights, the windows and the
 * log all come from here. A Joker has no numbers.
 *
 * In this order: the Lovers, the other Tarots, the card's own perks, the cards next to it, Queens in the hand,
 * the other cards in play, what happened this round, and Linked. Then nothing is below 0, and Glass Cannon
 * comes last. What only counts against one other card is added by the fight.
 */
export function numbers(players: readonly Owner[], seat: Seat, held: Held, lane: Lane | null, isLinked = true): Numbers | null {
  const { card, marks } = held
  if (isJoker(card)) return null
  const owner = players[seat]
  const start = strength(card.rank)
  const result: Numbers = { start, attack: start, defense: start, changes: [] }
  const add = (from: Source, delta: Delta | null | undefined, more?: Pick<Change, 'where' | 'unseenBy'>) => {
    if (!delta || (delta[0] === 0 && delta[1] === 0)) return
    result.attack += delta[0]
    result.defense += delta[1]
    result.changes.push({ from, attack: delta[0], defense: delta[1], ...more })
  }
  const subject = (): Subject => ({ held, rank: card.rank, owner, lane, attack: result.attack, defense: result.defense })
  /** The other player may not know about a perk while the card that has it lies face down. */
  const secret = (near: Held, whose: Seat) => (isOpen(near) ? {} : { unseenBy: other(whose) })

  const tarots = owner.tarots.map(({ id }) => id).sort((a, b) => (TAROTS[a].order ?? 0) - (TAROTS[b].order ?? 0))
  for (const id of tarots) add({ by: 'tarot', id }, TAROTS[id].numbers?.(subject()))

  const own = perksOf(owner, card)
  for (const perk of own) add({ by: 'perk', perk }, PERKS[perk.id].numbers?.(subject()))
  if (lane !== null) {
    for (const side of [-1, 1] as const) {
      const near = owner.lanes[lane + side]
      // Seen from the card with the perk, this one is on the other side.
      if (near) for (const perk of perksOf(owner, near.card)) add({ by: 'perk', perk }, PERKS[perk.id].nextToIt?.(side === -1 ? 'right' : 'left'), { where: 'next', ...secret(near, seat) })
    }
    for (const id of ['inspiring', 'beloved'] as const) {
      // Several Queens do not add up, but each gives the bonus to her own suit.
      const queens = owner.hand.flatMap((queen) => (isJoker(queen.card) ? [] : perksOf(owner, queen.card).filter((perk) => perk.id === id).map((perk) => ({ perk, suit: isJoker(queen.card) ? null : queen.card.suit }))))
      if (queens.length > 0) add({ by: 'perk', perk: queens[0].perk }, PERKS[id].inHand!(queens.some(({ suit }) => suit === card.suit)), { where: 'hand', unseenBy: other(seat) })
    }
    players.forEach(({ lanes, tarots: theirs }, whose) =>
      lanes.forEach((giver, at) => {
        if (!giver || isJoker(giver.card) || (whose === seat && at === lane)) return
        const { suit } = giver.card
        for (const perk of perksOf({ tarots: theirs }, giver.card)) {
          add({ by: 'perk', perk }, PERKS[perk.id].toOthers?.({ isMine: whose === seat, isSameSuit: suit === card.suit }), { where: 'play', ...secret(giver, whose) })
        }
      }),
    )
  }
  if (owner.rally?.now) add({ by: 'perk', perk: owner.rally.perk }, [4, 0], owner.rally.unseenBy === undefined ? {} : { unseenBy: owner.rally.unseenBy })
  for (const { perk, attack, defense, unseenBy } of marks?.effects ?? []) add({ by: 'perk', perk }, [attack, defense], unseenBy === undefined ? {} : { unseenBy })
  const link = isLinked && lane !== null && own.find(({ id }) => PERKS[id].linked)
  if (link) {
    const near = [lane - 1, lane + 1].flatMap((at) => (owner.lanes[at] ? (numbers(players, seat, owner.lanes[at], at, false)?.defense ?? []) : []))
    if (near.length > 0) add({ by: 'perk', perk: link }, [0, Math.min(...near) - result.defense])
  }

  add({ by: 'floor' }, [Math.max(0, -result.attack), Math.max(0, -result.defense)])
  for (const perk of own) add({ by: 'perk', perk }, PERKS[perk.id].last?.(subject()))
  return result
}

const total = (start: number, changes: Change[], which: 'attack' | 'defense') => changes.reduce((sum, change) => sum + change[which], start)
/** These numbers with other changes. Nothing goes below 0. */
function rebuilt({ start }: Numbers, changes: Change[]): Numbers {
  const [attack, defense] = [total(start, changes, 'attack'), total(start, changes, 'defense')]
  const floor: Change[] = attack < 0 || defense < 0 ? [{ from: { by: 'floor' }, attack: Math.max(0, -attack), defense: Math.max(0, -defense) }] : []
  return { start, attack: Math.max(0, attack), defense: Math.max(0, defense), changes: [...changes, ...floor] }
}
/** Adds something that only counts in one fight. */
export const plus = (before: Numbers, change: Change): Numbers => rebuilt(before, [...before.changes, change])
/** The same card, without what only counts against the card it fights. */
export const alone = (numbers: Numbers): Numbers =>
  numbers.changes.some(({ against }) => against) ? rebuilt(numbers, numbers.changes.filter(({ against }) => !against)) : numbers

/** Has a perk of its own, or is changed by the perk of another card. */
export const isChanged = (owner: HasTarots, card: PlayingCard, now: Numbers | null) =>
  perksOf(owner, card).length > 0 || now?.changes.some(({ from }) => from.by === 'perk') === true
