import { isJoker, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isOpen, strength, type Held } from './cards'
import { bannerNumbers, fieldNumbers, isZero, orbNumbers } from './itemNumbers'
import { PERKS, type PerkEffect } from './perks'
import { other, type Lane, type Perk, type Player, type TarotId } from './state'
import { TAROTS } from './tarots'

/** How much something adds to a card's attack and defense. */
export type Delta = readonly [attack: number, defense: number]

/**
 * Where a change comes from. An `item` is a War item: a Battlefield, an orb or a banner. `wounds` is damage from spells.
 * `floor` stops a number at 0. `unseen` is something this player may not know.
 */
export type Source =
  | { by: 'tarot'; id: TarotId }
  | { by: 'perk'; perk: Perk }
  | { by: 'spell'; id: string }
  | { by: 'item'; id: string }
  | { by: 'wounds' }
  | { by: 'floor' }
  | { by: 'unseen' }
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
export type Owner = Pick<Player, 'tarots' | 'lanes' | 'hand' | 'mana' | 'tower' | 'rally' | 'sore' | 'plans' | 'ground' | 'goods' | 'struck' | 'sparks'>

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
type Card = Pick<Held, 'card' | 'marks'>
const NO_PERKS: Perk[] = []
/** What somebody's Tarots do. It is asked for all the time, and Tarots never change: there are new ones instead. */
interface Known {
  ranks: Partial<Record<Rank, Perk[]>>
  /** Those that change numbers, in their order. */
  changing: TarotId[]
  /** Whether there is any perk that changes the cards next to it, all others in play, or from the hand. */
  hasNear: boolean
  hasFar: boolean
  hasQueens: boolean
  /** Whether there is any that shows cards of the other player. */
  hasEyes: boolean
}
const KNOWN = new WeakMap<HasTarots['tarots'], Known>()
/** Perks that work from the hand, for cards in play. */
const QUEENS = ['inspiring', 'beloved'] as const
function knownOf(tarots: HasTarots['tarots']): Known {
  let known = KNOWN.get(tarots)
  if (known) return known
  const perks = tarots.flatMap((tarot) => tarot.perks.flatMap((perk) => (perk ? [perk.id] : [])))
  known = {
    ranks: {},
    changing: tarots.map(({ id }) => id).sort((a, b) => (TAROTS[a].order ?? 0) - (TAROTS[b].order ?? 0)).filter((id) => TAROTS[id].numbers),
    hasNear: perks.some((id) => PERKS[id].nextToIt), hasFar: perks.some((id) => PERKS[id].toOthers), hasQueens: perks.some((id) => QUEENS.some((one) => one === id)),
    hasEyes: perks.some((id) => PERKS[id].watches),
  }
  KNOWN.set(tarots, known)
  return known
}
function perksFor(tarots: HasTarots['tarots'], rank: Rank): Perk[] {
  const { ranks } = knownOf(tarots)
  return (ranks[rank] ??= tarots.flatMap(({ perks }) => perks.filter((perk) => perk !== null && perk.ranks.includes(rank)) as Perk[]))
}
/** Whether somebody has a perk that changes the cards of both sides, wherever they are. */
export const reachesAll = ({ tarots }: HasTarots) => knownOf(tarots).hasFar
/** Whether somebody has a perk that shows them cards of the other player. */
export const watchesAll = ({ tarots }: HasTarots) => knownOf(tarots).hasEyes
/** The perks that change a card, wherever it is. Only a Queen can have more than one, on The Lovers. Holy Light turns them off. */
export const perksOf = ({ tarots }: HasTarots, { card, marks }: Card): Perk[] => (isJoker(card) || marks?.noPerks ? NO_PERKS : perksFor(tarots, card.rank))
/** The perk of a card that does something, if it has one. */
export const perkWith = (player: HasTarots, card: Card, does: keyof PerkEffect): Perk | null => perksOf(player, card).find(({ id }) => PERKS[id][does]) ?? null
/** What that perk does. */
export const effectWith = <Does extends keyof PerkEffect>(player: HasTarots, card: Card, does: Does): PerkEffect[Does] | undefined => {
  const perk = perkWith(player, card, does)
  return perk ? PERKS[perk.id][does] : undefined
}
/** Lets every perk of a card change it at some moment, such as when its owner's turn begins. */
export const changedBy = (player: HasTarots, held: Held, moment: 'enters' | 'turnInPlay' | 'turnInHand' | 'friendDied' | 'killed'): Held =>
  perksOf(player, held).reduce((now, { id }) => PERKS[id][moment]?.(now) ?? now, held)

/**
 * The one place that works out attack and defense. The numbers on the cards, the fights, the windows and the
 * log all come from here. A Joker has no numbers.
 *
 * In this order: a Magical field, the Lovers, the other Tarots, the card's own perks, the cards next to it, Queens in
 * the hand, the other cards in play, what happened this round, damage, orbs, banners, the Battlefield, and Linked. An
 * orb of Corruption then takes everything that is left. Nothing is below 0, and Glass Cannon comes last. What only
 * counts against one other card is added by the fight.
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

  const { changing, hasNear, hasQueens } = knownOf(owner.tarots)
  const isOnField = lane !== null && owner.ground !== undefined
  if (isOnField) add({ by: 'item', id: owner.ground! }, fieldNumbers(owner.ground, 'first', subject()))
  for (const id of changing) add({ by: 'tarot', id }, TAROTS[id].numbers?.(subject()))

  const own = perksOf(owner, held)
  for (const perk of own) add({ by: 'perk', perk }, PERKS[perk.id].numbers?.(subject()))
  if (lane !== null) {
    if (hasNear) for (const side of [-1, 1] as const) {
      const near = owner.lanes[lane + side]
      // Seen from the card with the perk, this one is on the other side.
      if (near) for (const perk of perksOf(owner, near)) if (PERKS[perk.id].nextToIt) add({ by: 'perk', perk }, PERKS[perk.id].nextToIt?.(side === -1 ? 'right' : 'left'), { where: 'next', ...secret(near, seat) })
    }
    if (hasQueens) for (const id of QUEENS) {
      // Several Queens do not add up, but each gives the bonus to her own suit.
      const queens = owner.hand.flatMap((queen) => (isJoker(queen.card) ? [] : perksOf(owner, queen).filter((perk) => perk.id === id).map((perk) => ({ perk, suit: isJoker(queen.card) ? null : queen.card.suit }))))
      if (queens.length > 0) add({ by: 'perk', perk: queens[0].perk }, PERKS[id].inHand!(queens.some(({ suit }) => suit === card.suit)), { where: 'hand', unseenBy: other(seat) })
    }
    players.forEach(({ lanes, tarots: theirs }, whose) => {
      if (!knownOf(theirs).hasFar) return
      lanes.forEach((giver, at) => {
        if (!giver || isJoker(giver.card) || (whose === seat && at === lane)) return
        const { suit } = giver.card
        for (const perk of perksFor(theirs, giver.card.rank)) {
          if (!PERKS[perk.id].toOthers || giver.marks?.noPerks) continue
          add({ by: 'perk', perk }, PERKS[perk.id].toOthers?.({ isMine: whose === seat, isSameSuit: suit === card.suit }), { where: 'play', ...secret(giver, whose) })
        }
      })
    })
  }
  if (owner.rally?.now) add({ by: 'perk', perk: owner.rally.perk }, [4, 0], owner.rally.unseenBy === undefined ? {} : { unseenBy: owner.rally.unseenBy })
  for (const { perk, spell, item, attack, defense, unseenBy } of marks?.effects ?? []) {
    add(perk ? { by: 'perk', perk } : spell ? { by: 'spell', id: spell } : { by: 'item', id: item! }, [attack, defense], unseenBy === undefined ? {} : { unseenBy })
  }
  if (marks?.wounds) add({ by: 'wounds' }, [0, -marks.wounds])
  const hasPlans = players.some(({ plans }) => plans && plans.length > 0)
  if (hasPlans) for (const [id, delta] of orbNumbers(players, card.rank)) add({ by: 'item', id }, delta)
  if (owner.goods && owner.goods.banners.length > 0) for (const [id, delta] of bannerNumbers(subject())) add({ by: 'item', id }, delta)
  if (isOnField) add({ by: 'item', id: owner.ground! }, fieldNumbers(owner.ground, 'later', subject()))
  const link = isLinked && lane !== null && own.find(({ id }) => PERKS[id].linked)
  if (link) {
    const near = [lane - 1, lane + 1].flatMap((at) => (owner.lanes[at] ? (numbers(players, seat, owner.lanes[at], at, false)?.defense ?? []) : []))
    if (near.length > 0) add({ by: 'perk', perk: link }, [0, Math.min(...near) - result.defense])
  }

  const zero = hasPlans && isZero(players, card.rank)
  if (zero) add({ by: 'item', id: zero }, [0 - result.attack, 0 - result.defense])
  if (result.attack < 0 || result.defense < 0) add({ by: 'floor' }, [Math.max(0, -result.attack), Math.max(0, -result.defense)])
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
export const isChanged = (owner: HasTarots, held: Card, now: Numbers | null) =>
  perksOf(owner, held).length > 0 || now?.changes.some(({ from }) => from.by === 'perk') === true
