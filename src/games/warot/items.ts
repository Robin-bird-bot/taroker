import { WAROT_ECONOMY, WAROT_WAR_ITEMS } from '../../data'
import { isJoker } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { randomBelow, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { addEffect, backToDeck, itself, type Held } from './cards'
import { goodsOf, itemText, ranksIn, several, weighted, withGoods } from './goods'
import { settingsOf, warItemsIn, type WarotSettings } from './settings'
import { fewerSlots } from './spells'
import { note, other, withPlayer, type Banner, type ItemChoice, type Plan, type Player, type WarotState } from './state'
import { drawsOf } from './tarots'

/*
 * War items: what is played before the opening cards. Both choose in secret, then all of them are turned over and work, in
 * the order of the data. What a Battlefield does during the round is in weather.ts, what the numbers of a card gain in
 * itemNumbers.ts, and the plans that wait for something are asked for where that happens.
 */

/** One at random, each as likely as its weight says. */
export function drawItems(settings: WarotSettings, count: number, seed: Seed): [string[], Seed] {
  const list = warItemsIn(settings)
  if (list.length === 0) return [[], seed]
  return several(count, (now) => {
    const [{ id }, next] = weighted(list, ({ weight }) => weight, now)
    return [id, next]
  }, seed)
}

const isField = ({ item }: ItemChoice) => itemText(item).kind === 'battlefield'

/** Every way to play one War item now: one for each thing its player can pick. */
export function choicesFor(state: WarotState, seat: Seat, id: string): ItemChoice[] {
  const { side, picks, times } = itemText(id)
  if (times && !settingsOf(state).auc) return []
  if (side === 'its player picks') return [0, 1].map((side) => ({ item: id, side }))
  if (picks === 'tarot') return state.players[other(seat)].tarots.map(({ id: tarot }) => ({ item: id, tarot }))
  return picks ? ranksIn(picks).map((rank) => ({ item: id, rank })) : [{ item: id }]
}
/** The same for everything this player has. Two of the same kind are there once. */
export const allChoices = (state: WarotState, seat: Seat): ItemChoice[] =>
  settingsOf(state).field ? [...new Set(goodsOf(state.players[seat]).items)].flatMap((id) => choicesFor(state, seat, id)) : []

const isSame = (a: ItemChoice, b: ItemChoice) => a.item === b.item && a.side === b.side && a.rank === b.rank && a.tarot === b.tarot
/** Somebody has chosen. It counts once both have. */
export function arm(state: WarotState, seat: Seat, items: ItemChoice[]): Outcome<WarotState> {
  const able = allChoices(state, seat)
  const { wper } = settingsOf(state)
  if (items.length > wper) return refused(`You can use ${wper} War items in one round.`)
  if (!items.every((choice) => able.some((one) => isSame(one, choice)))) return refused('You cannot use that now.')
  if (new Set(items.map(({ item }) => item)).size < items.length) return refused('Each has to be a different one.')
  if (items.filter(isField).length > 1) return refused('There can only be one Battlefield.')
  return allowed(withPlayer(state, seat, { chosen: items }))
}

/** Who still has to choose. Somebody without War items has nothing to choose. */
export const arming = ({ players }: WarotState): Seat[] => players.flatMap(({ chosen }, seat) => (chosen ? [] : [seat]))
/** Both begin to choose, if at least one of them can. */
export function startArming(state: WarotState): WarotState {
  const players = state.players.map((player, seat): Player => (allChoices(state, seat).length > 0 ? player : { ...player, chosen: [] }))
  return players.every(({ chosen }) => chosen) ? state : { ...state, players, phase: 'arming' }
}

/** What some of them do the moment they are turned over. Every plan and orb also lies on the table for the round. */
const AT_ONCE: Record<string, (state: WarotState, seat: Seat, choice: ItemChoice) => WarotState> = {
  tactics(state, seat) {
    const { hand, deck } = state.players[seat]
    const { cards = 0 } = itemText('tactics')
    return withPlayer(state, seat, { hand: [...hand, ...deck.slice(0, cards)], deck: deck.slice(cards) })
  },
  null(state, seat, { tarot: id }) {
    const them = other(seat)
    const { tarots } = state.players[them]
    const at = tarots.findIndex((tarot) => tarot.id === id)
    const next = withPlayer(state, them, { tarots: tarots.toSpliced(at, 1), asleep: { tarot: tarots[at], at } })
    return id === 'hierophant' ? fewerSlots(next, them) : next
  },
  chaos(state, seat) {
    const { most = 0 } = itemText('chaos')
    let { seed } = state
    const hand = state.players[seat].hand.map((held): Held => {
      if (isJoker(held.card)) return held
      let pick: number
      ;[pick, seed] = randomBelow(2 * most, seed)
      // Never 0.
      const amount = pick < most ? pick - most : pick - most + 1
      return addEffect(held, { item: 'chaos', attack: amount, defense: amount })
    })
    return withPlayer({ ...state, seed }, seat, { hand })
  },
}

/** Puts up a banner. The same one again starts anew, and there is only room for so many: the one with the fewest rounds left makes way. */
function hang(banners: Banner[], id: string): Banner[] {
  const rounds = itemText(id).rounds ?? WAROT_ECONOMY.bannerRounds
  if (banners.some((banner) => banner.id === id)) return banners.map((banner) => (banner.id === id ? { id, rounds } : banner))
  const fewest = Math.min(...banners.map((banner) => banner.rounds))
  const room = banners.length < WAROT_ECONOMY.bannersEachSide ? banners : banners.toSpliced(banners.findIndex((banner) => banner.rounds === fewest), 1)
  return [...room, { id, rounds }]
}

const ORDER = new Map(WAROT_WAR_ITEMS.map(({ id }, i) => [id, i]))
/** Turns over what both have chosen, and lets it work. Of two Battlefields only one counts, and the other goes back to its owner. */
export function turnOver(state: WarotState): WarotState {
  let next = state
  const fields = state.players.flatMap(({ chosen = [] }, seat) => (chosen.some(isField) ? [seat] : []))
  let owner: Seat | null = fields[0] ?? null
  if (fields.length > 1) {
    const sore = fields.filter((seat) => state.players[seat].sore)
    if (sore.length === 1) owner = sore[0]
    else {
      const [coin, seed] = randomBelow(2, next.seed)
      ;[owner, next] = [coin, { ...next, seed }]
    }
  }
  for (const seat of [state.turn, other(state.turn)]) {
    for (const choice of (state.players[seat].chosen ?? []).toSorted((a, b) => (ORDER.get(a.item) ?? 0) - (ORDER.get(b.item) ?? 0))) {
      const { item, side, rank, tarot } = choice
      const isKept = isField(choice) && seat !== owner
      next = note(next, { type: 'item', seat, ...choice, ...(isKept && { kept: true }) })
      if (isKept) continue
      const { items, banners } = goodsOf(next.players[seat])
      next = withGoods(next, seat, { items: items.toSpliced(items.indexOf(item), 1), ...(itemText(item).kind === 'banner' && { banners: hang(banners, item) }) })
      if (isField(choice)) {
        for (const at of side === undefined ? [0, 1] : [side]) next = withPlayer(next, at, { ground: item })
      } else if (itemText(item).kind !== 'banner') {
        const plan: Plan = { id: item, ...(rank && { rank }), ...(tarot && { tarot }) }
        next = withPlayer(next, seat, { plans: [...(next.players[seat].plans ?? []), plan] })
        next = AT_ONCE[item]?.(next, seat, choice) ?? next
      }
    }
  }
  return { ...next, players: next.players.map((player) => ({ ...player, chosen: undefined })) }
}

/** Lanes a plan adds for this round. */
export const lanesFrom = ({ plans = [] }: Pick<Player, 'plans'>) => plans.reduce((sum, { id }) => sum + (itemText(id).lanes ?? 0), 0)

// ---- Morphing

/** Why a player cannot use Morphing now, or null when they can. */
export function morphProblem(state: WarotState, seat: Seat): string | null {
  const { plans, used, hand, deck } = state.players[seat]
  if (!plans?.some(({ id }) => id === 'morphing')) return 'You cannot do that in this round.'
  if (used.includes('morphing')) return 'It works once per turn.'
  return hand.length === 0 ? 'You have no cards in your hand.' : deck.length === 0 ? 'Your deck is empty.' : null
}
/** One card goes under the deck, and then there is a new one. It takes no turn. */
export function morph(state: WarotState, seat: Seat, key: string): Outcome<WarotState> {
  const problem = morphProblem(state, seat)
  if (problem) return refused(problem)
  const player = state.players[seat]
  const out = player.hand.find((held) => held.key === key)
  if (!out) return refused('That card is not in your hand.')
  const deck = [...player.deck, backToDeck(out)]
  const drawn = deck.slice(0, drawsOf(player))
  const next = withPlayer(state, seat, { hand: [...player.hand.filter((held) => held !== out), ...drawn], deck: deck.slice(drawn.length), used: [...player.used, 'morphing'] })
  return allowed(note(next, { type: 'morphed', seat, card: itself(out).card, cards: drawn.map(({ card }) => card) }))
}
