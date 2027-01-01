import { WAROT_ECONOMY, type PackText } from '../../data'
import { everyPlayingCard, isJoker, SUITS, type PlayingCard, type Rank } from '../../engine/cards'
import { random, randomBelow, shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { plain } from './cards'
import { goodsOf, packText, pickOne, spellText, weighted, withGoods } from './goods'
import { newPerk, newTarot, otherTarots } from './picks'
import { packsIn, perksIn, settingsOf, spellsIn, spellsOf, tarotsIn, warItemsIn, type WarotSettings } from './settings'
import { WARE_KINDS, withPlayer, type Lot, type Packed, type Perk, type PerkId, type TarotId, type Ware, type WareKind, type WarotState } from './state'

/*
 * What can be bid on, and what is in a pack. All of it is made by chance from what is in the game. How likely each thing
 * is, and the least it goes for, is in src/data/.
 */

const { minimumBids: LEAST, cardLots, lotChances, copiesByStars } = WAROT_ECONOMY
const CHANCES: Record<WareKind, number> = { ...lotChances, item: lotChances.warItem }

export const kindOf = (ware: Ware): WareKind => WARE_KINDS.find((kind) => kind in ware)!
/** What makes two lots alike. */
const sameness = (ware: Ware): string =>
  'tarot' in ware ? `tarot ${ware.tarot}` : 'perk' in ware ? ware.perk.id : 'spell' in ware ? ware.spell : 'item' in ware ? ware.item : 'pack' in ware ? ware.pack
  : isJoker(ware.cards[0]) ? 'joker' : ware.cards[0].rank
/** Two lots that should not lie next to each other. */
export const isAlike = (a: Ware, b: Ware) => sameness(a) === sameness(b)

const isIn = (kind: string, card: PlayingCard) => (isJoker(card) ? kind === 'Joker' : card.rank === kind)
const copiesOf = (id: string) => copiesByStars[String(spellText(id).stars) as keyof typeof copiesByStars]
/** Any spell in the game. Those that come as more copies come more often. */
const weighedSpell = (list: { id: string }[], state: WarotState): [string, WarotState] => {
  const [{ id }, seed] = weighted(list, (spell) => copiesOf(spell.id), state.seed)
  return [id, { ...state, seed }]
}

// ---------- Lots ----------

/** The Tarots that nobody here has, and that no lot is about. */
function freeTarots(state: WarotState): TarotId[] {
  const lots = [...(state.auction?.lots ?? []), ...(state.unsold ?? [])]
  const taken = [...state.players.flatMap(({ tarots }) => tarots.map(({ id }) => id)), ...lots.flatMap(({ ware }) => ('tarot' in ware ? [ware.tarot] : []))]
  return tarotsIn(settingsOf(state)).filter((id) => !taken.includes(id))
}
const leastDiscarded = (state: WarotState) => Math.min(...state.players.map(({ lost }) => lost.length))
/** Packs there can be now. One with cards from the discard pile needs something to find in every pile. */
const packsNow = (state: WarotState) => packsIn(settingsOf(state)).filter(({ from, see }) => from !== 'discard' || leastDiscarded(state) >= see![0])

/** Each kind of lot there can be now. */
export function waresNow(state: WarotState): WareKind[] {
  const settings = settingsOf(state)
  const isThere: Record<WareKind, boolean> = {
    tarot: freeTarots(state).length > 0, perk: perksIn(settings).length > 0, spell: spellsIn(settings).length > 0,
    pack: packsNow(state).length > 0, item: warItemsIn(settings).length > 0, cards: true,
  }
  return WARE_KINDS.filter((kind) => isThere[kind])
}

const perkMinimum = ({ ranks }: Perk) => (ranks.length > 2 ? LEAST.perkForThreeRanks : ranks.length > 1 || ['J', 'Q', 'K'].includes(ranks[0]) ? LEAST.perkForTwoRanksOrFaces : LEAST.perk)
/** The least a pack with so much in it goes for. */
export const packMinimum = ({ minimum: { bid = 0, from = 1, each = 0, after = 0 } }: PackText, count: number) => (count >= from ? bid : 0) + each * Math.max(0, count - after)

function somewhere([least, most]: [number, number], state: WarotState): [number, WarotState] {
  const [more, seed] = randomBelow(most - least + 1, state.seed)
  return [least + more, { ...state, seed }]
}
type Made = [ware: Ware, minimum: number, state: WarotState]
const MAKE: Record<WareKind, (state: WarotState) => Made> = {
  tarot(state) {
    const [tarot, seed] = pickOne(freeTarots(state), state.seed)
    return [{ tarot }, LEAST.tarot, { ...state, seed }]
  },
  perk(state) {
    const [perk, next] = newPerk(state, perksIn(settingsOf(state)), state.round)
    return [{ perk }, perkMinimum(perk), next]
  },
  spell(state) {
    const [spell, next] = weighedSpell(spellsIn(settingsOf(state)), state)
    if (spellText(spell).stars === 3) return [{ spell, copies: copiesOf(spell) }, LEAST.spellWithThreeStars, next]
    const [minimum, seed] = pickOne(LEAST.otherSpells, next.seed)
    return [{ spell, copies: copiesOf(spell) }, minimum, { ...next, seed }]
  },
  item(state) {
    const [{ id, minimumBid }, seed] = weighted(warItemsIn(settingsOf(state)), ({ weight }) => weight, state.seed)
    return [{ item: id }, minimumBid, { ...state, seed }]
  },
  pack(state) {
    const [pack, seed] = weighted(packsNow(state), ({ weight }) => weight, state.seed)
    const [count, next] = somewhere(pack.howMany ?? pack.keep!, { ...state, seed })
    if (!pack.see) return [{ pack: pack.id, count }, packMinimum(pack, count), next]
    const [see, after] = somewhere(pack.see, next)
    return [{ pack: pack.id, count, see: pack.from === 'discard' ? Math.min(see, leastDiscarded(state)) : see }, packMinimum(pack, count), after]
  },
  cards(state) {
    const { joke } = settingsOf(state)
    let { seed } = state
    let luck: number
    let kind: string
    ;[luck, seed] = random(seed)
    ;[kind, seed] = pickOne(cardLots.kinds.filter((one) => one !== 'Joker' || joke > 0), seed)
    let cards: PlayingCard[]
    ;[cards, seed] = shuffle(wholeDeck(settingsOf(state)).filter((card) => isIn(kind, card)), seed)
    cards = cards.slice(0, luck < cardLots.twoOfThem ? 2 : 1)
    return [{ cards }, cards.length * (kind === 'A' ? LEAST.ace : LEAST.card), { ...state, seed }]
  },
}
const wholeDeck = ({ joke }: WarotSettings) => everyPlayingCard().filter((card) => !('joker' in card) || card.joker <= joke)

/** After so many tries two lots may be alike. */
const TRIES = 60
/** One more lot, of a kind somebody asked for or of any. There is never a second Tarot by chance, and as good as never two alike. */
export function newLot(state: WarotState, asked?: WareKind): [Lot, WarotState] {
  const lots = state.auction?.lots ?? []
  const able = waresNow(state)
  const hasTarot = lots.some(({ ware }) => 'tarot' in ware)
  const kinds = able.filter((kind) => kind !== 'tarot' || !hasTarot)
  let next = state
  for (let i = 0; ; i++) {
    let kind = asked && able.includes(asked) ? asked : undefined
    if (!kind) {
      let seed: number
      ;[kind, seed] = weighted(kinds, (one) => CHANCES[one], next.seed)
      next = { ...next, seed }
    }
    const [ware, minimum, made] = MAKE[kind](next)
    next = made
    if (i < TRIES && lots.some((lot) => isAlike(lot.ware, ware))) continue
    return [{ key: `lot-${next.made}`, ware, minimum: settingsOf(state).min ? minimum : 0, bids: [] }, { ...next, made: next.made + 1 }]
  }
}

// ---------- Winning something ----------

/** Cards join a deck. Nobody knows where, so the whole deck is shuffled. */
function joinDeck(state: WarotState, seat: Seat, cards: PlayingCard[]): WarotState {
  const held = cards.map((card, i) => ({ key: `new-${state.made + i}`, card }))
  const [deck, seed] = shuffle([...state.players[seat].deck, ...held], state.seed)
  return withPlayer({ ...state, seed, made: state.made + cards.length }, seat, { deck })
}
function learn(state: WarotState, seat: Seat, id: string, copies: number): WarotState {
  const tomes = Array.from({ length: copies }, (_, i) => ({ key: `tome-${state.made + i}`, id }))
  return withGoods({ ...state, made: state.made + copies }, seat, { tomes: [...goodsOf(state.players[seat]).tomes, ...tomes] })
}
const own = (state: WarotState, seat: Seat, thing: { tarot: TarotId } | { perk: Perk }): WarotState => {
  const { tarots, spare } = state.players[seat]
  return withPlayer(state, seat, 'tarot' in thing ? { tarots: [...tarots, newTarot(thing.tarot)] } : { spare: [...spare, thing.perk] })
}
/** Gives somebody what they won. A pack stays shut until all lots are settled. */
export function give(state: WarotState, seat: Seat, ware: Ware): WarotState {
  if ('cards' in ware) return joinDeck(state, seat, ware.cards)
  if ('spell' in ware) return learn(state, seat, ware.spell, ware.copies)
  if ('item' in ware) return withGoods(state, seat, { items: [...goodsOf(state.players[seat]).items, ware.item] })
  if ('pack' in ware) {
    const { todo } = state.players[seat]
    const at = todo.findLastIndex(({ type }) => type === 'settled' || type === 'pack') + 1
    return withPlayer(state, seat, { todo: todo.toSpliced(at, 0, { type: 'pack', ...ware }) })
  }
  return own(state, seat, ware)
}

// ---------- Packs ----------

/** What is in a pack when it is opened. */
export function openPack(state: WarotState, seat: Seat, { pack: id, count, see }: Extract<Ware, { pack: string }>): [Packed[], WarotState] {
  const settings = settingsOf(state)
  const pack = packText(id)
  const size = see ?? count
  let next = state
  const list: Packed[] = []
  if (pack.from === 'discard') {
    const [lost, seed] = shuffle(state.players[seat].lost, next.seed)
    return [lost.slice(0, size).map(({ key, card }) => ({ card, key })), { ...next, seed }]
  }
  if (pack.of === 'card') {
    const { ranks, suits } = pack
    if (!ranks && !suits) {
      const [cards, seed] = shuffle(wholeDeck(settings), next.seed)
      return [cards.slice(0, size).map((card) => ({ card })), { ...next, seed }]
    }
    const pool = everyPlayingCard().filter((card) => !isJoker(card) && (ranks ?? [card.rank]).includes(card.rank as Rank) && (suits ?? SUITS).includes(card.suit))
    for (let i = 0; i < size; i++) {
      const [card, seed] = pickOne(pool, next.seed)
      next = { ...next, seed }
      list.push({ card })
    }
    return [list, next]
  }
  if (pack.of === 'spell') {
    const pool = spellsOf(settings, pack)
    // To pick from: all different. Otherwise whatever comes.
    if (see !== undefined) {
      const [spells, seed] = shuffle(pool, next.seed)
      return [spells.slice(0, size).map(({ id: spell }) => ({ spell })), { ...next, seed }]
    }
    for (let i = 0; i < size && pool.length > 0; i++) {
      let spell: string
      ;[spell, next] = weighedSpell(pool, next)
      list.push({ spell })
    }
    return [list, next]
  }
  if (pack.of === 'tarot') {
    const waiting = (state.unsold ?? []).flatMap(({ ware }) => ('tarot' in ware ? [ware.tarot] : []))
    const [tarots, seed] = otherTarots(settings, state.players[seat], size, next.seed, waiting)
    return [tarots.map((tarot) => ({ tarot })), { ...next, seed }]
  }
  let ids: PerkId[] = perksIn(settings)
  for (let i = 0; i < size && ids.length > 0; i++) {
    let perk: Perk
    ;[perk, next] = newPerk(next, ids, state.round)
    ids = ids.filter((id) => id !== perk.id)
    list.push({ perk })
  }
  return [list, next]
}
/** Keeps these cards out of a pack. Those from a discard pile leave it. */
export function unpack(state: WarotState, seat: Seat, kept: Packed[]): WarotState {
  const back = kept.flatMap((one) => ('card' in one && one.key ? [one.key] : []))
  const { lost, deck } = state.players[seat]
  let next = state
  if (back.length > 0) {
    const [mixed, seed] = shuffle([...deck, ...lost.filter(({ key }) => back.includes(key)).map(plain)], state.seed)
    next = withPlayer({ ...state, seed }, seat, { deck: mixed, lost: lost.filter(({ key }) => !back.includes(key)) })
  }
  const cards = kept.flatMap((one) => ('card' in one && !one.key ? [one.card] : []))
  if (cards.length > 0) next = joinDeck(next, seat, cards)
  for (const one of kept) {
    if ('spell' in one) next = learn(next, seat, one.spell, 1)
    else if (!('card' in one)) next = own(next, seat, one)
  }
  return next
}
