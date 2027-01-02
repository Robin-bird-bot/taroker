import { WAROT_ECONOMY, type PackText } from '../../data'
import { everyPlayingCard, isJoker, SUITS, type PlayingCard, type Rank } from '../../engine/cards'
import { random, randomBelow, shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { plain } from './cards'
import { leftFor, waitingFor } from './decks'
import { goodsOf, itemText, packText, pickOne, spellText, weighted, withGoods } from './goods'
import { newPerk, newTarot, otherTarots } from './picks'
import { packsIn, perksIn, settingsOf, spellsIn, spellsOf, tarotsIn, warItemsIn, type WarotSettings } from './settings'
import { hasTarot, WARE_KINDS, withPlayer, type Lot, type OwnKind, type Packed, type Perk, type PerkId, type TarotId, type Ware, type WareKind, type WarotState } from './state'

/*
 * What can be bid on, and what is in a pack. All of it is made by chance from what is in the game. How likely each thing
 * is, and the least it goes for, is in src/data/.
 */

const { minimumBids: LEAST, cardLots, lotChances, copiesByStars } = WAROT_ECONOMY
const CHANCES: Record<WareKind, number> = { ...lotChances, item: lotChances.warItem }

export const kindOf = (ware: Ware): WareKind => ('each' in ware ? ware.each : WARE_KINDS.find((kind) => kind in ware)!)
/** What makes two lots alike. */
const sameness = (ware: Ware): string =>
  'each' in ware ? `any ${ware.each}` : 'tarot' in ware ? `tarot ${ware.tarot}` : 'perk' in ware ? ware.perk.id : 'spell' in ware ? ware.spell : 'item' in ware ? ware.item : 'pack' in ware ? ware.pack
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
    tarot: settings.decks ? state.players.every((_, seat) => canSeeTarot(state, seat)) : freeTarots(state).length > 0, perk: perksIn(settings).length > 0, spell: spellsIn(settings).length > 0,
    pack: packsNow(state).length > 0, item: warItemsIn(settings).length > 0, cards: true,
  }
  return WARE_KINDS.filter((kind) => isThere[kind])
}

/** With decks of their own each player has different Tarots to look forward to, so only their own count. */
const canSeeTarot = (state: WarotState, seat: Seat) => leftFor(state, seat, 'tarot').length > 0 || otherTarotsFor(state, seat).length > 0
const otherTarotsFor = (state: WarotState, seat: Seat): TarotId[] => {
  const waiting = waitingFor(state, seat)
  return tarotsIn(settingsOf(state)).filter((id) => !hasTarot(state.players[seat], id) && !waiting.some((ware) => 'tarot' in ware && ware.tarot === id))
}

const perkMinimum = ({ ranks }: Perk) => (ranks.length > 2 ? LEAST.perkForThreeRanks : ranks.length > 1 || ['J', 'Q', 'K'].includes(ranks[0]) ? LEAST.perkForTwoRanksOrFaces : LEAST.perk)
/** The least a pack with so much in it goes for. */
export const packMinimum = ({ minimum: { bid = 0, from = 1, each = 0, after = 0 } }: PackText, count: number) => (count >= from ? bid : 0) + each * Math.max(0, count - after)

function somewhere([least, most]: [number, number], state: WarotState): [number, WarotState] {
  const [more, seed] = randomBelow(most - least + 1, state.seed)
  return [least + more, { ...state, seed }]
}
type Made = [ware: Ware, minimum: number, state: WarotState]
/** The least a spell goes for. That of most of them is up to chance. */
function spellMinimum(spell: string, state: WarotState): [number, WarotState] {
  if (spellText(spell).stars === 3) return [LEAST.spellWithThreeStars, state]
  const [minimum, seed] = pickOne(LEAST.otherSpells, state.seed)
  return [minimum, { ...state, seed }]
}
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
    return [{ spell, copies: copiesOf(spell) }, ...spellMinimum(spell, next)]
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

/**
 * What one of them sees in a lot that is different for everybody: a card of their own deck, or any one of its kind when they
 * have none left. As in every auction there are as good as never two alike.
 */
function theirWare(before: WarotState, seat: Seat, kind: OwnKind): Made {
  const own = leftFor(before, seat, kind)
  const seen = waitingFor(before, seat)
  const isNew = (ware: Ware) => !seen.some((other) => isAlike(other, ware))
  let state = before
  for (let i = 0; ; i++) {
    let made: Made
    if (kind === 'tarot') {
      const [tarot, seed] = pickOne(own.length > 0 ? (own as TarotId[]) : otherTarotsFor(state, seat), state.seed)
      return [{ tarot }, LEAST.tarot, { ...state, seed }]
    }
    if (own.length === 0) made = MAKE[kind](state)
    else if (kind === 'perk') {
      const [perk, next] = newPerk(state, own as PerkId[], state.round)
      made = [{ perk }, perkMinimum(perk), next]
    } else {
      const [id, seed] = pickOne(own, state.seed)
      const next = { ...state, seed }
      made = kind === 'item' ? [{ item: id }, itemText(id).minimumBid, next] : [{ spell: id, copies: copiesOf(id) }, ...spellMinimum(id, next)]
    }
    if (isNew(made[0]) || i >= TRIES) return made
    state = made[2]
  }
}
/** One card of a kind for everybody, each from their own deck. It goes for no less than the cheapest of them would. */
function forEveryone(state: WarotState, kind: OwnKind): [theirs: Ware[], minimum: number, WarotState] {
  let least = Infinity
  let next = state
  const theirs = state.players.map((_, seat) => {
    const [ware, minimum, after] = theirWare(next, seat, kind)
    next = after
    least = Math.min(least, minimum)
    return ware
  })
  return [theirs, least, next]
}
/** A lot that was tied comes back. Who was not there then, as can be in a tournament, now sees a card of theirs as well. */
export function seenByAll(state: WarotState, lot: Lot): [Lot, WarotState] {
  const { ware, theirs } = lot
  if (!('each' in ware)) return [lot, state]
  let next = state
  const all = state.players.map((_, seat) => {
    const known = theirs?.[seat]
    if (known) return known
    const [made, , after] = theirWare(next, seat, ware.each)
    next = after
    return made
  })
  return [{ ...lot, theirs: all }, next]
}
/** One more lot, of a kind somebody asked for or of any. There is never a second Tarot by chance, and as good as never two alike. */
export function newLot(state: WarotState, asked?: WareKind): [Lot, WarotState] {
  const lots = state.auction?.lots ?? []
  const able = waresNow(state)
  const hasOne = lots.some(({ ware }) => kindOf(ware) === 'tarot')
  const kinds = able.filter((kind) => kind !== 'tarot' || !hasOne)
  let next = state
  for (let i = 0; ; i++) {
    let kind = asked && able.includes(asked) ? asked : undefined
    if (!kind) {
      let seed: number
      ;[kind, seed] = weighted(kinds, (one) => CHANCES[one], next.seed)
      next = { ...next, seed }
    }
    const lot = (ware: Ware, minimum: number, theirs?: Ware[]): [Lot, WarotState] => [
      { key: `lot-${next.made}`, ware, ...(theirs && { theirs }), minimum: settingsOf(state).min ? minimum : 0, bids: [] }, { ...next, made: next.made + 1 },
    ]
    if (settingsOf(state).decks && kind !== 'pack' && kind !== 'cards') {
      const [theirs, minimum, made] = forEveryone(next, kind)
      next = made
      return lot({ each: kind }, minimum, theirs)
    }
    const [ware, minimum, made] = MAKE[kind](next)
    next = made
    if (i < TRIES && lots.some((lot) => isAlike(lot.ware, ware))) continue
    return lot(ware, minimum)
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
  return 'each' in ware ? state : own(state, seat, ware)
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
    const waiting = waitingFor(state, seat).flatMap((ware) => ('tarot' in ware ? [ware.tarot] : []))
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
