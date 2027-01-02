import { allowed, refused, type GameRules, type Outcome, type Watchable } from '../../engine/game'
import { takeCards } from '../../engine/piles'
import { WATCHER, type Seat } from '../../engine/turns'
import { atAltar, choosers, type AltarAction } from './altar'
import { thirsting } from './burdens'
import { charge } from './burdens/stacks'
import { isBlind, keyOf, lift, nameOf, open, type TableCard } from './cards'
import { constellation, type ConstellationId } from './constellations'
import { handsPerTurn, throwOut, worksFor } from './drawing'
import { longest, type HandId } from './hands'
import { canPlayMore, costOf, letGo } from './playing'
import { having, RITUALS, worksOf } from './rituals'
import type { PowerUse } from './rituals/effect'
import { throwOff } from './rituals/onTheTable'
import { chooseThemes, nextRound } from './rounds'
import { barred, handsFrom, legalHands, readingOf } from './scoring'
import { isCopy, note, tarotOf, withPlayer, type Attached, type HeldTarot, type RitualId, type TarokerState, type TarotId, type Unseen } from './state'
import { TAROTS, type Answer } from './tarots'
import type { Landed } from './tarots/effect'
import { closeTurn, drawingUp, endTurn, goOn, later } from './tasks'
import { stacksOf, themeOf, type Theme } from './themes'
import { inDeck, unlend } from './underSky'
import { cannotJoin, noTarotsNow, roundScore, settingOf, tableHands, tarotRefusal, viewFor, type Aim, type TarokerView } from './view'

export { canPlayMore } from './playing'
export { createGame, MAX_PLAYERS, MIN_PLAYERS } from './rounds'

export type TarokerAction =
  /** At the start of a game: the themes for your own Tarot deck. */
  | { type: 'themes'; seat: Seat; themes: Theme[] }
  /**
   * `as` is the hand to make of them, when Jokers allow more than one. Left out, it is the best.
   * `tarots` are played as part of the hand and work in the order given.
   * With blind cards there is no saying what it will be: it is the best hand among them, and the rest are discarded.
   * `faceDown` hides it from the others until the round ends. Relic of Shadows allows it.
   */
  | { type: 'play'; seat: Seat; cards: string[]; as?: HandId; tarots?: HeldTarot[]; faceDown?: true }
  | { type: 'discard'; seat: Seat; cards: string[] }
  /** Puts your hand in another order. That is not a turn, so it can be done at any time. `order` names all your cards. */
  | { type: 'arrange'; seat: Seat; order: string[] }
  /** Ends a turn in which another hand could still be played. That hand is let go. */
  | { type: 'done'; seat: Seat }
  /** A Tarot played by itself, on a hand already on the table, or at a player. */
  | ({ type: 'tarot'; seat: Seat; tarot: HeldTarot } & Aim)
  /** A card power that one of your Rituals gives you, or a Tarot on the table, or the Constellation. It does not use the turn. */
  | ({ type: 'power'; seat: Seat } & PowerSource & PowerUse)
  /** The answer to what a Tarot or a Ritual asked. */
  | ({ type: 'choose'; seat: Seat } & Answer)
  | AltarAction
  | { type: 'nextRound' }
/** What a card power comes from. */
export type PowerSource = { ritual: RitualId; tarot?: undefined; sky?: undefined } | { tarot: TarotId; ritual?: undefined; sky?: undefined } | { sky: ConstellationId; ritual?: undefined; tarot?: undefined }
type Move<Type> = Extract<TarokerAction, { type: Type }>

/** Puts a Tarot on a hand. Strength throws off everything that was there. */
function attach(state: TarokerState, on: { seat: Seat; hand: number }, added: Attached): TarokerState {
  const isWar = on.seat !== added.by && having(worksFor(state, added.by), 'reverses').length > 0
  const next = TAROTS[added.tarot].clears ? throwOff(state, on, () => true) : state
  const tarot: Attached = isWar ? { ...added, war: true } : added
  return withPlayer(next, on.seat, ({ played }) => ({ played: played.map((hand, i) => (i === on.hand ? { ...hand, tarots: [...hand.tarots, tarot] } : hand)) }))
}
const attached = (held: HeldTarot, by: Seat, cards: TableCard[], at: number): Attached => ({ tarot: tarotOf(held), held, by, cards, at })

const handsOf = (state: TarokerState, seat: Seat) => tableHands(state.players[seat], state)

/** Everyone's Rituals see a Tarot being played. */
function tarotPlayed(state: TarokerState, by: Seat, on?: Seat): TarokerState {
  const nth = state.soFar.tarots + 1
  let next: TarokerState = { ...state, soFar: { ...state.soFar, tarots: nth } }
  for (const seat of state.inRound) {
    for (const { id } of having(worksFor(state, seat), 'tarotPlayed')) next = RITUALS[id].tarotPlayed!(next, seat, { by, nth, ...(on !== undefined && { on }) })
  }
  return next
}

/** A themed Tarot has its price, whatever comes of it, and before it works. */
function pay(state: TarokerState, seat: Seat, held: HeldTarot): TarokerState {
  const tarot = tarotOf(held)
  const theme = themeOf(tarot)
  return theme ? charge(state, seat, theme, stacksOf(tarot)) : state
}
/** What a Tarot does on its hand comes after everything that is waiting already. */
const landing = (state: TarokerState, at: Landed) => (TAROTS[tarotOf(at.held)].lands ? later(state, { do: 'land', at }) : state)

const unseenIn = (cards: TableCard[]): { unseen?: Unseen } =>
  cards.some(isBlind) ? { unseen: Object.fromEntries(cards.filter(isBlind).map((card) => [nameOf(card), keyOf(card)])) } : {}

function play(state: TarokerState, { seat, cards: keys, as, tarots = [], faceDown }: Move<'play'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  if (cards.taken.length === 0) return refused('Pick at least one card.')
  const setting = settingOf(state, seat)
  const isUnseen = cards.taken.some(isBlind)
  const shown = cards.taken.map(open)
  const most = longest(readingOf(setting.works!, setting.empress, state.constellation))
  if (isUnseen && shown.length > most) return refused(`A hand has ${most} cards at most.`)
  let possible = handsFrom(shown, state.constellation, setting)
  if (isUnseen && possible.length === 0) possible = legalHands(shown, state.constellation, setting)
  if (possible.length === 0) {
    const [other] = handsFrom(shown, state.constellation, { ...setting, bars: undefined })
    return refused((other && barred(other, state.constellation, setting)) ?? 'That is not a hand.')
  }
  const made = as === undefined || isUnseen ? possible[0] : possible.find(({ hand }) => hand === as)
  if (!made) return refused('Those cards cannot make that hand.')
  const spare = shown.filter((card) => !made.cards.some((each) => each.card === card))
  if (faceDown && having(worksFor(state, seat), 'faceDown').length === 0) return refused('You cannot play hands face down.')
  if (faceDown && tarots.length > 0) return refused('A face-down hand cannot have Tarots.')
  if (tarots.length > 0) {
    const view = viewFor(state, seat)
    const never = noTarotsNow(view)
    if (never) return refused(never)
    if (new Set(tarots).size !== tarots.length || !tarots.every((id) => player.tarots.includes(id))) return refused('You do not hold that Tarot.')
    const hand = isUnseen ? null : { hand: made.hand, cards: made.cards.map(({ card }) => card) }
    for (const held of tarots) {
      const wrong = cannotJoin(view, tarotOf(held), keys, hand)
      if (wrong) return refused(wrong)
    }
  }
  const at = state.log.length
  const thirsty = thirsting(made.cards.map(({ card }) => card), player.burdens)
  const madeOf = made.cards.map((each, i) => ({ ...each, card: thirsty[i] }))
  const place = { seat, hand: player.played.length }
  let next = withPlayer(state, seat, ({ played, handsLeft }) => ({
    hand: cards.rest,
    handsLeft: handsLeft - costOf(state, made.hand),
    lastTurn: 'hand',
    sky: { ...player.sky, kind: player.sky.kind ?? made.hand, used: [...player.sky.used, ...tarots] },
    played: [
      ...played,
      { id: at, hand: made.hand, cards: madeOf, tarots: [], size: made.cards.length, ...(setting.empress && { empress: true as const }), ...(setting.follows && { follows: true as const }), ...(faceDown && { faceDown }) },
    ],
    tarots: player.tarots.filter((id) => !tarots.includes(id)),
    discards: [...player.discards, ...spare],
  }))
  for (const tarot of tarots) next = attach(pay(next, seat, tarot), place, attached(tarot, seat, [], at))
  next = note(next, { type: 'play', round: state.round, seat, hand: handsOf(next, seat)[place.hand], ...(spare.length > 0 && { spare: spare.length }), ...unseenIn(cards.taken), turn: player.turns })
  for (let i = 0; i < tarots.length; i++) next = tarotPlayed(next, seat)
  for (const held of tarots) next = landing(next, { by: seat, held, on: { seat, id: at }, isNew: true })
  return allowed(goOn(later(next, { do: 'afterHand', seat, id: at, hand: made.hand, cards: shown.filter((card) => !spare.includes(card)) })))
}
function discard(state: TarokerState, { seat, cards: keys }: Move<'discard'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  if (state.soFar.hands > 0 || state.soFar.trance) return refused('Play another hand, or say that you are done.')
  // Any single card is a High Card, so only an empty hand leaves nothing to play.
  const isEmpty = player.hand.length === 0
  if (cards.taken.length === 0 && !isEmpty) return refused('Pick at least one card.')
  if (player.discardsLeft === 0 && !isEmpty) return refused('You have no discards left.')
  // A discard that was only lent costs a play turn, unless they have got a real one since.
  const settled = unlend(state, seat)
  const { discardsLeft } = settled.players[seat]
  const cost = discardsLeft > 0 ? { discardsLeft: discardsLeft - 1 } : { discardsLeft, handsLeft: Math.max(0, player.handsLeft - (state.soFar.helped ? handsPerTurn(player) : 1)) }
  let next = withPlayer(settled, seat, () => ({ ...cost, lastTurn: 'discard' }))
  const thrown = cards.taken.map(open)
  next = note(next, { type: 'discard', round: state.round, seat, cards: thrown, ...unseenIn(cards.taken) })
  // Drawing back up comes before anything a Ritual draws on top of that.
  next = throwOut(later(next, ...drawingUp(seat)), seat, keys, true)
  next = constellation(state.constellation).thrown?.(next, seat, thrown) ?? next
  return allowed(goOn(closeTurn(next, seat, thrown)))
}

function arrangeHand(state: TarokerState, { seat, order }: Move<'arrange'>): Outcome<TarokerState> {
  const { hand } = state.players[seat] ?? {}
  if (!hand) return refused('There is no such player.')
  const arranged = order.flatMap((key) => hand.find((card) => keyOf(card) === key) ?? [])
  if (order.length !== hand.length || new Set(arranged).size !== hand.length) return refused('Those are not the cards in your hand.')
  return allowed(withPlayer(state, seat, () => ({ hand: arranged })))
}

function done(state: TarokerState, seat: Seat): Outcome<TarokerState> {
  if (!canPlayMore(state)) return refused('There is nothing to let go.')
  return allowed(goOn(letGo(state, seat)))
}

function playTarot(state: TarokerState, { seat, tarot: held, on, at, cards }: Move<'tarot'>): Outcome<TarokerState> {
  const reason = tarotRefusal(viewFor(state, seat), held, { on, at, cards })
  if (reason) return refused(reason)
  const tarot = tarotOf(held)
  const { play: way, use, endsTurn } = TAROTS[tarot]
  const entry = { type: 'tarot' as const, round: state.round, seat, tarot }
  const spent = pay(withPlayer(state, seat, ({ tarots, sky }) => ({ tarots: tarots.filter((id) => id !== held), sky: { ...sky, used: [...sky.used, held] } })), seat, held)

  if (way === 'alone' || way === 'player') {
    const used = isCopy(held) ? spent : withPlayer(spent, seat, ({ usedTarots }) => ({ usedTarots: [...usedTarots, held] }))
    // Rituals see it first: they can draw cards, and what it shows must not change after that.
    const next = use!(tarotPlayed(note(used, { ...entry, ...(way === 'player' && { at }) }), seat), seat, at ?? seat, held)
    return allowed(goOn(endsTurn ? endTurn(next, seat) : next))
  }
  const burned = takeCards(state.players[seat].hand, cards ?? [], keyOf)!
  const ready = withPlayer(spent, seat, () => ({ hand: burned.rest }))
  const next = attach(ready, on!, attached(held, seat, burned.taken, state.log.length))
  // The World changes other hands too, so this is what the whole round score gained or lost, as far as everyone can see it.
  const seen = (now: TarokerState) => roundScore(handsOf(now, on!.seat).filter(({ faceDown }) => !faceDown))
  const change = seen(next) - seen(state)
  const { id, hand } = state.players[on!.seat].played[on!.hand]
  const place = { seat: on!.seat, id }
  const noted = note(next, { ...entry, on: { ...place, hand, change } })
  return allowed(goOn(landing(tarotPlayed(noted, seat, on!.seat), { by: seat, held, on: place })))
}

const sameUse = (a: PowerUse, b: PowerUse) =>
  a.cards.length === b.cards.length && a.cards.every((key) => b.cards.includes(key)) && a.to === b.to &&
  (['seat', 'hand', 'card', 'tarot'] as const).every((part) => a.on?.[part] === b.on?.[part])
/** Every way to use the card powers a player has right now. The rules, the table and the bots all ask here. */
export function powersNow(view: TarokerView): (PowerSource & { uses: PowerUse[] })[] {
  if (view.phase !== 'playing' || view.turn !== view.you || view.pending) return []
  const fromRituals = having(worksOf(view.players[view.you].active), 'options').map((work) => ({ ritual: work.id, uses: RITUALS[work.id].options!(view, work) }))
  const fromTarots = (Object.keys(TAROTS) as TarotId[]).flatMap((tarot) => (TAROTS[tarot].options ? [{ tarot, uses: TAROTS[tarot].options(view) }] : []))
  const { options } = constellation(view.constellation)
  const fromSky = options ? [{ sky: view.constellation, uses: options(view) }] : []
  return [...fromRituals, ...fromTarots, ...fromSky].filter(({ uses }) => uses.length > 0)
}
function usePower(state: TarokerState, { type: _, seat, ritual, tarot, sky, ...wanted }: Move<'power'>): Outcome<TarokerState> {
  const use = powersNow(viewFor(state, seat)).find((power) => power.ritual === ritual && power.tarot === tarot && power.sky === sky)?.uses.find((each) => sameUse(each, wanted))
  if (!use) return refused('That cannot be done now.')
  return allowed(goOn((ritual !== undefined ? RITUALS[ritual].use! : tarot !== undefined ? TAROTS[tarot].power! : constellation(sky).use!)(state, seat, use)))
}

function choose(state: TarokerState, { cards, rank, picks = [] }: Move<'choose'>): Outcome<TarokerState> {
  const { pending } = state
  if (!pending) return refused('There is nothing to choose.')
  if (pending.type === 'pick') {
    const { options, min, max } = pending
    if (new Set(picks).size !== picks.length || !picks.every((pick) => options.includes(pick))) return refused('Pick from what you were shown.')
    if (picks.length < min || picks.length > max) return refused(min === max ? `Pick ${min}.` : `Pick ${min} to ${max}.`)
    const next = { ...state, pending: null }
    const result = pending.tarot ? TAROTS[pending.tarot].picked!(next, pending, picks) : pending.sky ? constellation(pending.sky).chosen!(next, pending, picks) : RITUALS[pending.ritual].chosen!(next, pending, picks)
    return typeof result === 'string' ? refused(result) : allowed(goOn(result))
  }
  const result = TAROTS[pending.tarot].answer!(state, pending, { cards, rank })
  if (typeof result === 'string') return refused(result)
  const { state: next, ...what } = result
  return allowed(goOn(note({ ...next, pending: null }, { type: 'chose', round: state.round, seat: pending.seat, tarot: pending.tarot, ...what })))
}

const isAltarAction = (action: TarokerAction): action is AltarAction => ['place', 'takeBack', 'throwAway', 'begin'].includes(action.type)

/** A card that lay face down in a hand is known once it has been discarded. */
function turnUp(state: TarokerState): TarokerState {
  if (!state.players.some(({ discards }) => discards.some(({ veil }) => veil !== undefined))) return state
  const lifted = (card: TableCard) => (card.veil === undefined ? card : inDeck(state, lift(card, state.veiled[card.veil])))
  return { ...state, players: state.players.map((player) => ({ ...player, discards: player.discards.map(lifted) })) }
}

function applyAction(state: TarokerState, action: TarokerAction): Outcome<TarokerState> {
  const result = apply(state, action)
  return result.ok ? allowed(turnUp(result.state)) : result
}
function apply(state: TarokerState, action: TarokerAction): Outcome<TarokerState> {
  if (action.type === 'themes') return chooseThemes(state, action.seat, action.themes)
  if (state.phase === 'themes') return refused('Everyone chooses their themes first.')
  if (action.type === 'arrange') return arrangeHand(state, action)
  if (action.type === 'nextRound') return nextRound(state)
  if (state.phase !== 'playing' && state.phase !== 'rituals') return refused('The round is over.')
  // Everyone chooses their Rituals at the same time.
  if (isAltarAction(action)) return state.players[action.seat] ? atAltar(state, action) : refused('There is no such player.')
  if (state.phase === 'rituals' && !state.pending) return refused('Begin the round at the altar first.')
  if (action.seat !== (state.pending?.seat ?? state.turn)) return refused('It is not your turn.')
  if (action.type === 'choose') return choose(state, action)
  if (state.pending) return refused('Finish your choice first.')
  switch (action.type) {
    case 'play':
      return play(state, action)
    case 'discard':
      return discard(state, action)
    case 'done':
      return done(state, action.seat)
    case 'power':
      return usePower(state, action)
    case 'tarot':
      return playTarot(state, action)
  }
}

export const taroker: GameRules<TarokerState, TarokerAction, TarokerView> & Watchable<TarokerState, TarokerView> = {
  applyAction,
  viewFor,
  watch: (state) => viewFor(state, WATCHER),
  waitingFor(state) {
    if (state.pending) return [state.pending.seat]
    if (state.phase === 'themes') return state.players.flatMap(({ themes }, seat) => (themes ? [] : [seat]))
    if (state.phase === 'rituals') return choosers(state)
    return state.phase === 'playing' ? [state.turn] : []
  },
}

export const playAction = (seat: Seat, cards: TableCard[], as?: HandId, tarots: HeldTarot[] = [], faceDown = false): TarokerAction => ({
  type: 'play',
  seat,
  cards: cards.map(keyOf),
  ...(as && { as }),
  ...(tarots.length > 0 && { tarots }),
  ...(faceDown && { faceDown: true as const }),
})
export const discardAction = (seat: Seat, cards: TableCard[]): TarokerAction => ({ type: 'discard', seat, cards: cards.map(keyOf) })
