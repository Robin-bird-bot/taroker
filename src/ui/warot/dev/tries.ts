import { isJoker, type PlayingCard, type Rank, type Suit } from '../../../engine/cards'
import { PERKS } from '../../../data'
import { withGoods } from '../../../games/warot/goods'
import { legalActions, type WarotAction } from '../../../games/warot/rules'
import { settingsOf } from '../../../games/warot/settings'
import { betweenRounds, deal, endRound as finish } from '../../../games/warot/rounds'
import { changedBy } from '../../../games/warot/numbers'
import { newTarot, ranksFor } from '../../../games/warot/picks'
import { withPlayer, type Perk, type PerkId, type Player, type TarotId, type WarotState } from '../../../games/warot/state'
import { RIVAL, YOU } from '../store'

/*
 * For the Test panel: puts a game into a certain position, so that something can be seen without waiting for it.
 * Everything after that still goes through the rules.
 */

/** A position, and the moves that then show something. */
export interface Try {
  before: (state: WarotState) => WarotState
  moves?: (state: WarotState) => WarotAction[]
}

let made = 0
const held = (card: PlayingCard) => ({ key: `test-${++made}-${Math.floor(performance.now())}`, card })
export const card = (rank: Rank, suit: Suit): PlayingCard => ({ rank, suit })
const JOKER: PlayingCard = { joker: 1 }

/** The middle of a round, with your turn to come and cards on both sides. */
export function yourTurn(state: WarotState): WarotState {
  const ready = [YOU, RIVAL].reduce((now, seat) => {
    const { deck, hand, lanes } = now.players[seat]
    const pile = [...deck]
    const take = () => pile.shift() ?? held(card('7', 'cups'))
    const filled = Array.from({ length: Math.max(3, lanes.length) }, (_, lane) => lanes[lane] ?? (lane < 3 ? take() : null))
    const cards = [...hand]
    while (cards.length < 4) cards.push(take())
    return withPlayer(now, seat, { lanes: filled, hand: cards, deck: pile, todo: [], used: [], begun: true })
  }, state)
  return { ...ready, phase: 'playing', pending: null, winner: null, champion: null, turn: YOU, round: Math.max(1, state.round) }
}

const you = (state: WarotState, change: (player: Player) => Partial<Player>) => withPlayer(state, YOU, change(state.players[YOU]))
const lay = (state: WarotState, seat: number, cards: (PlayingCard | null)[]) =>
  withPlayer(state, seat, { lanes: state.players[seat].lanes.map((old, lane) => (lane in cards ? (cards[lane] ? held(cards[lane]) : null) : old)) })
const give = (state: WarotState, ...cards: PlayingCard[]) => you(state, ({ hand }) => ({ hand: [...cards.map(held), ...hand].slice(0, 7) }))
export const fullMana = (state: WarotState) => you(state, () => ({ mana: { red: 2, blue: 2, white: 0 } }))

/** Puts a Tarot beside the table. The oldest makes room for it. */
export function giveTarot(state: WarotState, id: TarotId, seat = YOU): WarotState {
  const { tarots } = state.players[seat]
  if (tarots.some((tarot) => tarot.id === id)) return state
  return withPlayer(state, seat, { tarots: [...tarots.slice(tarots.length > 2 ? 1 : 0), newTarot(id)] })
}

const attack = (lane = 1, target = 1): WarotAction => ({ type: 'attack', seat: YOU, lane, target })
const playFirst = (lane: number) => (state: WarotState): WarotAction[] => [{ type: 'play', seat: YOU, card: state.players[YOU].hand[0].key, lane }]
const use = (tarot: TarotId) => (): WarotAction[] => [{ type: 'useTarot', seat: YOU, tarot }]
const again = (state: WarotState) => deal({ ...state, phase: 'between', pending: null, winner: null, champion: null })
const KING = card('K', 'wands')
/** You have just lost a round, with something on your discard pile. */
const lost = (state: WarotState) =>
  betweenRounds({ ...you(yourTurn(state), (player) => ({ lanes: player.lanes.map(() => null), lost: [...player.lost, ...[KING, card('9', 'cups'), card('5', 'cups')].map(held)] })), winner: RIVAL })

/** Somebody owns these tomes, and nothing else. */
const own = (state: WarotState, seat: number, ids: string[]) => withGoods(state, seat, { tomes: ids.map((id, i) => ({ key: `test-${seat}-${i}-${++made}`, id })) })
/** One spell in your slots and mana for it, or the other side uses it at once. An empty lane each, as some need one. */
export function trySpell(id: string, seat = YOU): Try {
  return {
    before(state) {
      const ready = own({ ...yourTurn(state), turn: seat, settings: { ...settingsOf(state), spell: 1 } }, seat, [id])
      const { lanes } = ready.players[seat]
      return withPlayer(ready, seat, {
        slots: [ready.players[seat].goods!.tomes[0].key], mana: { red: 2, blue: 2, white: 3 }, used: [], ...(id === 'ambush' && { lanes: lanes.with(2, null) }),
      })
    },
    ...(seat !== YOU && {
      moves: (state) => legalActions(state, seat).filter(({ type }) => type === 'cast').slice(0, 1),
    }),
  }
}

/** A round begins, and somebody has this War item and nothing else. You choose for yourself. The other side plays it at once. */
export function tryItem(id: string, seat = YOU): Try {
  const has = (state: WarotState, items: string[], who: number) => withGoods(state, who, { items })
  return {
    before(state) {
      // Golden is only there together with auctions.
      const ready = { ...yourTurn(state), settings: { ...settingsOf(state), field: 1, auc: 1 } }
      // Null needs a Tarot of the other side.
      const able = ready.players[1 - seat].tarots.length > 0 ? ready : giveTarot(ready, 'star', 1 - seat)
      return again(has(has(able, seat === YOU ? [id] : [], YOU), seat === YOU ? [] : [id], RIVAL))
    },
    ...(seat !== YOU && { moves: (state) => legalActions(state, seat).filter((move) => move.type === 'arm' && move.items.length > 0).slice(0, 1) }),
  }
}

/** How to see what each Tarot does. */
const TAROT_TRIES: Record<TarotId, Try> = {
  fool: { before: (state) => lay(lay(state, YOU, [, card('8', 'wands')] as never), RIVAL, [, card('7', 'cups')] as never), moves: () => [attack()] },
  magician: { before: again },
  'high-priestess': { before: (state) => state },
  empress: { before: (state) => give(lay(state, YOU, [null]), card('Q', 'cups')), moves: playFirst(0) },
  emperor: { before: (state) => give(lay(state, YOU, [null]), KING), moves: playFirst(0) },
  hierophant: { before: (state) => again(own(state, YOU, ['firebolt', 'ward', 'gale', 'warp'])) },
  lovers: { before: (state) => give(lay(state, YOU, [null, card('6', 'cups')]), card('6', 'swords')), moves: playFirst(0) },
  chariot: { before: (state) => lay(lay(state, YOU, [card('3', 'cups'), KING, card('J', 'swords')]), RIVAL, [card('4', 'cups'), card('3', 'wands'), KING]), moves: () => [attack()] },
  strength: { before: (state) => ({ ...give(lay(state, YOU, [null]), card('7', 'pentagrams')), round: state.round + 100 }), moves: playFirst(0) },
  hermit: { before: (state) => give(lay(state, YOU, [null, null, null]), card('8', 'cups')), moves: playFirst(1) },
  'wheel-of-fortune': { before: (state) => picks(false)(state) },
  justice: { before: (state) => you(fullMana(state), (player) => ({ lost: [...player.lost, held(KING)] })), moves: use('justice') },
  'hanged-man': { before: (state) => lay(lay(state, YOU, [, card('4', 'cups')] as never), RIVAL, [, KING] as never), moves: () => [attack()] },
  death: { before: fullMana, moves: use('death') },
  temperance: { before: lost },
  devil: { before: (state) => state, moves: use('devil') },
  tower: { before: again },
  star: { before: (state) => lay(state, YOU, [null, KING, null]), moves: () => [{ type: 'draw', seat: YOU }] },
  moon: { before: again },
  sun: { before: again },
  judgement: { before: lost },
  world: { before: again },
}
export const tryTarot = (id: TarotId): Try => {
  const { before, moves } = TAROT_TRIES[id]
  return { before: (state) => before(giveTarot(yourTurn({ ...state, players: state.players.map((player) => ({ ...player, lanes: player.lanes.slice(0, 3) })) }), id)), moves }
}

/** What makes a perk do something: the card across from it, cards for your hand, and where the card with the perk is. */
interface Setup {
  theirs?: PlayingCard
  mine?: PlayingCard
  hand?: PlayingCard[]
  /** The card with the perk is in your hand, with a free lane to put it in. */
  inHand?: true
  /** Ash attacks it at once. */
  isHit?: true
  more?: (state: WarotState) => WarotState
}
const [LOW, NINE, QUEEN] = [card('4', 'wands'), card('9', 'cups'), card('Q', 'swords')]
const NEAR = (state: WarotState) => lay(state, YOU, [card('7', 'swords'), , card('8', 'wands')] as never)
const WEAK = (state: WarotState) => lay(state, RIVAL, [card('5', 'cups'), , card('6', 'pentagrams')] as never)
const SETUPS: Partial<Record<PerkId, Setup>> = {
  ranged: { inHand: true, theirs: LOW },
  bodyguard: { inHand: true },
  'warm-up': { inHand: true },
  subterfuge: { inHand: true, mine: LOW },
  inspiring: { inHand: true },
  beloved: { inHand: true },
  demoralizing: { inHand: true },
  'shield-pack': { inHand: true },
  curse: { theirs: KING },
  counter: { theirs: KING },
  backup: { theirs: KING },
  infinite: { theirs: KING },
  scout: { theirs: KING },
  revolutionary: { theirs: QUEEN },
  unyielding: { theirs: card('J', 'cups'), isHit: true },
  trap: { theirs: NINE, isHit: true },
  cautious: { theirs: NINE, isHit: true },
  slippery: { theirs: NINE, isHit: true },
  'armor-piercing': { theirs: LOW, more: (state) => withPlayer(state, RIVAL, { lanes: state.players[RIVAL].lanes.map((each) => each && { ...each, marks: { ...each.marks, shield: 9 } }) }) },
  'sore-loser': { more: (state) => you(state, () => ({ sore: true })) },
  shapeshifter: { hand: [KING] },
  kamikaze: { theirs: NINE },
  poisoner: { theirs: LOW },
  relentless: { theirs: LOW, more: WEAK },
  commander: { theirs: LOW, more: (state) => WEAK(NEAR(state)) },
  sanguine: { theirs: LOW },
  knight: { theirs: KING, hand: [NINE] },
  organize: { theirs: LOW, more: (state) => WEAK(NEAR(state)) },
  mighty: { hand: [card('4', 'cups'), card('6', 'cups')], mine: card('K', 'cups') },
}
/** A perk on a card in play or in your hand, on a Tarot it fits. Your mana is full, so that it can be used. */
export function tryPerk(id: PerkId): Try {
  const { suit } = PERKS.find((perk) => perk.id === id)!
  const { theirs, mine, hand = [], inHand, isHit, more = (state: WarotState) => state } = SETUPS[id] ?? {}
  return {
    before: (state) => {
      let next = fullMana(yourTurn(state))
      const old = next.players[YOU].lanes[1]!.card
      const able = ranksFor(id)
      const has = mine ?? old
      const isFine = !inHand && !isJoker(has) && able.includes(has.rank)
      const rank = isFine ? has.rank : able[Math.floor(able.length / 2)]
      const picked = isFine ? has : card(rank, suit)
      next = lay(next, YOU, [inHand ? null : next.players[YOU].lanes[0]!.card, inHand ? has : picked])
      next = give(next, ...(inHand ? [picked] : []), ...hand)
      if (theirs) next = lay(next, RIVAL, [next.players[RIVAL].lanes[0]!.card, theirs])
      const perk: Perk = { key: `test-${++made}`, id, ranks: [rank] }
      const free = giveTarot(next, 'fool').players[YOU].tarots.map((tarot) => ({ ...tarot, perks: tarot.perks.map((each) => (each?.ranks.includes(rank) ? null : each)) }))
      const at = free.findIndex((tarot) => tarot.id === 'fool')
      const slot = Math.max(0, free[at].perks.indexOf(null))
      free[at] = { ...free[at], perks: free[at].perks.map((each, i) => (i === slot ? perk : each)) }
      next = you(next, ({ lost }) => ({ tarots: free, lost: lost.length > 0 ? lost : [held(KING)] }))
      // As if the card had been put in play with the perk.
      next = you(next, (player) => ({ lanes: player.lanes.map((each, lane) => (each && lane === 1 ? changedBy(player, each, 'enters') : each)) }))
      return { ...more(next), turn: isHit ? RIVAL : YOU }
    },
    ...(isHit && { moves: () => [{ type: 'attack', seat: RIVAL, lane: 1, target: 1 }] }),
  }
}

export const tryFight = (mine: PlayingCard, theirs: PlayingCard): Try => ({
  before: (state) => {
    const ready = yourTurn(state)
    return lay(lay(ready, YOU, [ready.players[YOU].lanes[0]?.card ?? null, mine]), RIVAL, [ready.players[RIVAL].lanes[0]?.card ?? null, theirs])
  },
  moves: () => [attack()],
})
const useCard = (mine: PlayingCard, ability: string): Try => ({
  before: tryFight(mine, KING).before,
  moves: () => [{ type: 'useAbility', seat: YOU, lane: 1, ability }],
})
export const tryJoker = useCard(JOKER, 'joker')
export const tryTwo = useCard(card('2', 'cups'), 'two')
/** You win a round with a 2 that was used, and it is that 2 again. */
export const tryTwoBack: Try = {
  before(state) {
    const ready = lay(lay(yourTurn(state), YOU, [card('9', 'swords'), KING, card('7', 'pentagrams')]), RIVAL, [null, card('3', 'cups'), null])
    return you(ready, ({ lanes }) => ({ lanes: lanes.map((each, lane) => (each && lane === 1 ? { ...each, marks: { two: card('2', 'cups') } } : each)) }))
  },
  moves: () => [attack()],
}

export const shieldAll = (state: WarotState): WarotState =>
  [YOU, RIVAL].reduce((now, seat) => withPlayer(now, seat, { lanes: now.players[seat].lanes.map((each) => each && { ...each, marks: { ...each.marks, shield: 3 + Math.floor(Math.random() * 7) } }) }), yourTurn(state))

/** The end of a round that you won or lost. */
export const endRound = (won: boolean, isGame = false) => (state: WarotState): WarotState => {
  const ready = yourTurn(state)
  const winner = won ? YOU : RIVAL
  return finish(withPlayer(ready, 1 - winner, { lanes: ready.players[1 - winner].lanes.map(() => null), ...(isGame && { deck: [] }) }), winner)
}
/** Straight to the picks after a round. */
export const picks = (won: boolean) => (state: WarotState) => betweenRounds({ ...yourTurn(state), winner: won ? YOU : RIVAL })
/** Two perks that want the same numbers, one of them on a Tarot already. */
export function twoPerks(state: WarotState): WarotState {
  const [shield, bolster]: Perk[] = [{ key: `test-${++made}`, id: 'shield', ranks: ['5', '8'] }, { key: `test-${++made}`, id: 'bolster', ranks: ['4', '5', '8'] }]
  const [priestess, fool] = [newTarot('high-priestess'), newTarot('fool')]
  const next = you(yourTurn(state), () => ({ tarots: [{ ...priestess, perks: priestess.perks.map((_, i) => (i === 0 ? shield : null)) }, fool], spare: [bolster], todo: [{ type: 'arrange', options: null, attaching: null }] }))
  return { ...next, phase: 'between' }
}
