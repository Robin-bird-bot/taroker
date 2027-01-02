import { PERKS as PERK_TEXTS } from '../../data'
import { TAROTS as TAROT_CARDS, type Slot } from '../../data'
import { RANKS, type Rank, type Suit } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { random, randomBelow, shuffle, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { copiesIn, leftFor, taken, waitingFor } from './decks'
import { perksIn, settingsOf, tarotsIn, type WarotSettings } from './settings'
import { hasTarot, note, withPlayer, type Attaching, type Offer, type OwnedTarot, type Perk, type PerkId, type Player, type TarotId, type WarotState } from './state'

/** How many Tarots there are to pick from before the first round. */
export const FIRST_TAROTS = 3
/** How many cards Judgement shows. */
export const JUDGED = 3
/** The chance that a card to pick is a Tarot. */
const TAROT_CHANCE = 0.08
/** The chance that a perk has two or three numbers, after round 1, 2, 3, and 4 or later. */
const TWO_NUMBERS = [0.1, 0.25, 0.35, 0.42]
const THREE_NUMBERS = [0, 0.03, 0.08, 0.15]

const SLOTS = new Map(TAROT_CARDS.warot.map(({ id, perkSlots }) => [id, perkSlots]))
export const slotsOf = (id: TarotId): Slot[] => SLOTS.get(id)!
const PERK_TEXT = new Map(PERK_TEXTS.map((text) => [text.id, text]))
export const suitOf = (id: PerkId): Suit => PERK_TEXT.get(id)!.suit
/** Every rank a perk can be made for: "4-10" is 4, 5, 6, 7, 8, 9 and 10. */
export const ranksFor = (id: PerkId): Rank[] => {
  const [from, to = from] = PERK_TEXT.get(id)!.ranks.split('-') as Rank[]
  return RANKS.slice(RANKS.indexOf(from), RANKS.indexOf(to) + 1)
}
const byRank = (a: Rank, b: Rank) => RANKS.indexOf(a) - RANKS.indexOf(b)

const isForQueens = (id: PerkId) => ranksFor(id).includes('Q')
/** Does a perk fit in this slot of a Tarot? The Lovers can hold any perk for Queens, next to their own suit. */
export const fits = (id: PerkId, tarot: TarotId, slot: number) => {
  const suit = slotsOf(tarot)[slot]
  return suit === 'any' || suit === suitOf(id) || (tarot === 'lovers' && isForQueens(id))
}
export const newTarot = (id: TarotId): OwnedTarot => ({ id, perks: slotsOf(id).map(() => null) })

// ---- cards to pick from

/** Tarots this player does not have yet, in a random order. `taken` are others that cannot turn up now. */
export function otherTarots(settings: WarotSettings, player: Player, count: number, seed: Seed, taken: TarotId[] = []): [TarotId[], Seed] {
  const [ids, next] = shuffle(tarotsIn(settings).filter((id) => !hasTarot(player, id) && !taken.includes(id)), seed)
  return [ids.slice(0, count), next]
}
/** The same from their own deck, if they have brought one with any left in it. A card that is in it more often is more likely. */
function tarotsFor(state: WarotState, seat: Seat, count: number, seed: Seed): [TarotId[], Seed] {
  const own = leftFor(state, seat, 'tarot') as TarotId[]
  if (own.length === 0) return otherTarots(settingsOf(state), state.players[seat], count, seed, waitingFor(state, seat).flatMap((ware) => ('tarot' in ware ? [ware.tarot] : [])))
  const [ids, next] = shuffle(own, seed)
  return [[...new Set(ids)].slice(0, count), next]
}

export function newPerk(state: WarotState, ids: PerkId[], round: number): [Perk, WarotState] {
  let { seed } = state
  let pick: number
  let luck: number
  let ranks: Rank[]
  ;[pick, seed] = randomBelow(ids.length, seed)
  ;[luck, seed] = random(seed)
  const stage = Math.min(Math.max(round, 1), TWO_NUMBERS.length) - 1
  const count = luck < THREE_NUMBERS[stage] ? 3 : luck < THREE_NUMBERS[stage] + TWO_NUMBERS[stage] ? 2 : 1
  ;[ranks, seed] = shuffle(ranksFor(ids[pick]), seed)
  return [{ key: `perk-${state.made}`, id: ids[pick], ranks: ranks.slice(0, count).sort(byRank) }, { ...state, seed, made: state.made + 1 }]
}

/** The Tarots to pick from before the first round. */
export function firstTarots(settings: WarotSettings, player: Player, seed: Seed): [Offer[], Seed] {
  const own = player.own ? (copiesIn(player.own, 'tarot') as TarotId[]) : []
  const [ids, next] = own.length > 0 ? shuffle(own, seed) : otherTarots(settings, player, FIRST_TAROTS, seed)
  return [[...new Set(ids)].slice(0, FIRST_TAROTS).map((tarot) => ({ tarot })), next]
}

/**
 * The cards to pick from after a round: perks, and now and then one Tarot. No perk is there twice, and one of
 * them fits a free slot if there is one. There are fewer, or none at all, when not enough of them are in the game. A Tarot
 * that waits in the auction is not there. Whoever has brought a deck is offered what is in it.
 */
export function offers(state: WarotState, seat: Seat, count: number): [Offer[], WarotState] {
  const settings = settingsOf(state)
  const perks = perksIn(settings)
  const own = leftFor(state, seat, 'perk') as PerkId[]
  const player = state.players[seat]
  const hasRoom = (id: PerkId) => player.tarots.some((tarot) => tarot.perks.some((old, slot) => !old && fits(id, tarot.id, slot)))
  const list: Offer[] = []
  let next = state
  for (let i = 0; i < count; i++) {
    const [luck, seed] = random(next.seed)
    next = { ...next, seed }
    if ((i > 0 || perks.length === 0) && luck < TAROT_CHANCE && !list.some((offer) => 'tarot' in offer)) {
      const [[tarot], after] = tarotsFor(state, seat, 1, next.seed)
      next = { ...next, seed: after }
      if (tarot) {
        list.push({ tarot })
        continue
      }
    }
    const isNew = (id: PerkId) => !list.some((offer) => 'perk' in offer && offer.perk.id === id)
    // Once there is nothing more of it in their deck, it is any one.
    const unused = own.some(isNew) ? own.filter(isNew) : perks.filter(isNew)
    if (unused.length === 0) continue
    const fitting = unused.filter(hasRoom)
    const [perk, made] = newPerk(next, i === 0 && fitting.length > 0 ? fitting : unused, state.round)
    next = made
    list.push({ perk })
  }
  const [shuffled, seed] = shuffle(list, next.seed)
  return [shuffled, { ...next, seed }]
}

/** Gives a player the card they picked. The others are gone. */
export function take(state: WarotState, seat: Seat, offer: Offer): WarotState {
  const { tarots, spare, todo } = state.players[seat]
  const change = 'tarot' in offer ? { tarots: [...tarots, newTarot(offer.tarot)] } : { spare: [...spare, offer.perk] }
  const left = todo.map((step) => (step.type === 'arrange' ? { ...step, options: null } : step))
  return note(withPlayer(taken(state, seat, offer), seat, { ...change, todo: left }), { type: 'took', seat, offer })
}

// ---- putting perks on Tarots

/** The cards a player can still take after a round. */
const offered = ({ todo: [step] }: Player) => (step?.type === 'arrange' ? (step.options ?? []) : [])
export const offerWith = (player: Player, key: string) => offered(player).find((offer) => 'perk' in offer && offer.perk.key === key)
const attachedPerks = ({ tarots }: Player) => tarots.flatMap(({ perks }) => perks.filter((perk) => perk !== null))
export const findPerk = (player: Player, key: string) => [...player.spare, ...attachedPerks(player)].find((perk) => perk.key === key)
/** A perk that can go into a slot: a spare one, or one of the cards to take. */
export function loosePerk(player: Player, key: string): Perk | undefined {
  const offer = offerWith(player, key)
  return offer && 'perk' in offer ? offer.perk : player.spare.find((perk) => perk.key === key)
}

/** Starts putting a perk in a slot. Nothing changes until everything that has to be decided about it is. */
export function startAttaching(player: Player, key: string, tarot: TarotId, slot: number): Attaching | string {
  const perk = loosePerk(player, key)
  const on = player.tarots.find(({ id }) => id === tarot)
  if (!perk || !on || !(slot in on.perks)) return 'You do not have that.'
  if (!fits(perk.id, tarot, slot)) return 'That perk does not fit there.'
  // On The Lovers several perks for Queens work together. Anywhere else a rank has one perk at most.
  const together = tarot === 'lovers' ? on.perks : []
  const others = attachedPerks(player).filter((old) => old !== on.perks[slot] && !(isForQueens(perk.id) && isForQueens(old.id) && together.includes(old)))
  const asks = perk.ranks.flatMap((rank) => others.filter((old) => old.ranks.includes(rank)).map((old) => ({ rank, old: old.key })))
  return { perk: key, tarot, slot, asks, answers: [] }
}

/** The ranks the new perk keeps, going by what was picked so far. */
export const ranksKept = (perk: Perk, { asks, answers }: Attaching) =>
  perk.ranks.filter((rank) => !asks.some((ask, i) => ask.rank === rank && answers[i] === 'old'))
/** The perk that is destroyed because the new one takes its slot, if there is one. */
export const replaced = (player: Player, { tarot, slot }: Attaching) => player.tarots.find(({ id }) => id === tarot)?.perks[slot] ?? null

/** Is everything about this perk decided, apart from destroying the one in its slot? */
export const isDecided = ({ asks, answers }: Attaching) => answers.length === asks.length
/** Does its owner still have to agree that the perk in its slot is destroyed? */
export const mustConfirm = (player: Player, attaching: Attaching) =>
  isDecided(attaching) && replaced(player, attaching) !== null && ranksKept(loosePerk(player, attaching.perk)!, attaching).length > 0

/**
 * Puts the perk in its slot, once everything is decided. A perk with no numbers left is destroyed, the new one too.
 * If it is one of the cards to take, this takes it.
 */
export function attach(before: WarotState, seat: Seat, attaching: Attaching): WarotState {
  const offer = offerWith(before.players[seat], attaching.perk)
  const state = offer ? take(before, seat, offer) : before
  const player = state.players[seat]
  const perk = findPerk(player, attaching.perk)!
  const { asks, answers, tarot, slot } = attaching
  const ranks = ranksKept(perk, attaching)
  const spare = player.spare.filter((other) => other !== perk)
  const lost = (old: Perk) => asks.filter((ask, i) => ask.old === old.key && answers[i] === 'new').map(({ rank }) => rank)
  const destroyed: Perk[] = ranks.length === 0 ? [perk] : []
  const tarots = player.tarots.map((owned) => ({
    ...owned,
    perks: owned.perks.map((old, i) => {
      const isHere = owned.id === tarot && i === slot && ranks.length > 0
      const left = old && { ...old, ranks: old.ranks.filter((rank) => !lost(old).includes(rank)) }
      if (old && (isHere || left!.ranks.length === 0)) destroyed.push(old)
      return isHere ? { ...perk, ranks } : left && left.ranks.length > 0 ? left : null
    }),
  }))
  return note(
    withPlayer(state, seat, { tarots, spare }),
    ...(ranks.length > 0 ? [{ type: 'attached' as const, seat, perk: { ...perk, ranks }, tarot }] : []),
    ...destroyed.map((gone) => ({ type: 'deleted' as const, seat, perk: gone })),
  )
}

export function deletePerk(state: WarotState, seat: Seat, key: string): Outcome<WarotState> {
  const player = state.players[seat]
  const perk = findPerk(player, key)
  if (!perk) return refused('You do not have that perk.')
  const tarots = player.tarots.map((owned) => ({ ...owned, perks: owned.perks.map((old) => (old === perk ? null : old)) }))
  return allowed(note(withPlayer(state, seat, { tarots, spare: player.spare.filter((old) => old !== perk) }), { type: 'deleted', seat, perk }))
}
/** Deleting a Tarot deletes the perks on it. */
export function deleteTarot(state: WarotState, seat: Seat, id: TarotId): Outcome<WarotState> {
  const player = state.players[seat]
  if (!hasTarot(player, id)) return refused('You do not have that Tarot.')
  return allowed(note(withPlayer(state, seat, { tarots: player.tarots.filter((owned) => owned.id !== id) }), { type: 'deleted', seat, tarot: id }))
}
