import { isJoker } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { takeCards } from '../../engine/piles'
import type { Seat } from '../../engine/turns'
import { atAltar, choosers, type AltarAction } from './altar'
import { isBlind, keyOf, nameOf, open, type TableCard } from './cards'
import { handsPerTurn, throwOut, worksFor } from './drawing'
import { longest, type HandId } from './hands'
import { having, RITUALS, worksOf } from './rituals'
import type { PowerUse } from './rituals/effect'
import { throwOff } from './rituals/onTheTable'
import { chooseThemes, nextRound } from './rounds'
import { handsFrom, legalHands, readingOf } from './scoring'
import { isCopy, note, tarotOf, withPlayer, type Attached, type HeldTarot, type Player, type RitualId, type TarokerState, type Unseen } from './state'
import { TAROTS, type Answer } from './tarots'
import { closeTurn, endTurn, goOn, later } from './tasks'
import type { Theme } from './themes'
import { noTarotsNow, roundScore, settingOf, tableHands, tarotRefusal, viewFor, type Aim, type TarokerView } from './view'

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
  /** A card power that one of your Rituals gives you. It does not use the turn. */
  | ({ type: 'power'; seat: Seat; ritual: RitualId } & PowerUse)
  /** The answer to what a Tarot or a Ritual asked. */
  | ({ type: 'choose'; seat: Seat } & Answer)
  | AltarAction
  | { type: 'nextRound' }
type Move<Type> = Extract<TarokerAction, { type: Type }>

/** Puts a Tarot on a hand. Strength throws off everything that was there. */
function attach(state: TarokerState, on: { seat: Seat; hand: number }, added: Attached): TarokerState {
  const isWar = on.seat !== added.by && having(worksFor(state, added.by), 'reverses').length > 0
  const next = TAROTS[added.tarot].clears ? throwOff(state, on, () => true) : state
  const tarot: Attached = isWar ? { ...added, war: true } : added
  return withPlayer(next, on.seat, ({ played }) => ({ played: played.map((hand, i) => (i === on.hand ? { ...hand, tarots: [...hand.tarots, tarot] } : hand)) }))
}
const attached = (held: HeldTarot, by: Seat, cards: TableCard[], at: number): Attached => ({ tarot: tarotOf(held), held, by, cards, at })

const handsOf = (state: TarokerState, seat: Seat) => tableHands(state.players[seat], state.constellation)

/** Everyone's Rituals see a Tarot being played. */
function tarotPlayed(state: TarokerState, by: Seat, on?: Seat): TarokerState {
  const nth = state.soFar.tarots + 1
  let next: TarokerState = { ...state, soFar: { ...state.soFar, tarots: nth } }
  for (const seat of state.inRound) {
    for (const { id } of having(worksFor(state, seat), 'tarotPlayed')) next = RITUALS[id].tarotPlayed!(next, seat, { by, nth, ...(on !== undefined && { on }) })
  }
  return next
}

const unseenIn = (cards: TableCard[]): { unseen?: Unseen } =>
  cards.some(isBlind) ? { unseen: Object.fromEntries(cards.filter(isBlind).map((card) => [nameOf(card), keyOf(card)])) } : {}

function play(state: TarokerState, { seat, cards: keys, as, tarots = [], faceDown }: Move<'play'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  if (cards.taken.length === 0) return refused('Pick at least one card.')
  const setting = settingOf(player)
  const isUnseen = cards.taken.some(isBlind)
  const shown = cards.taken.map(open)
  const most = longest(readingOf(setting.works!))
  if (isUnseen && shown.length > most) return refused(`A hand has ${most} cards at most.`)
  let possible = handsFrom(shown, state.constellation, setting)
  if (isUnseen && possible.length === 0) possible = legalHands(shown, state.constellation, setting)
  if (possible.length === 0) return refused('That is not a hand.')
  const made = as === undefined || isUnseen ? possible[0] : possible.find(({ hand }) => hand === as)
  if (!made) return refused('Those cards cannot make that hand.')
  const spare = shown.filter((card) => !made.cards.some((each) => each.card === card))
  if (faceDown && having(worksFor(state, seat), 'faceDown').length === 0) return refused('You cannot play hands face down.')
  if (faceDown && tarots.length > 0) return refused('A face-down hand cannot have Tarots.')
  if (tarots.length > 0) {
    const never = noTarotsNow(viewFor(state, seat))
    if (never) return refused(never)
    if (new Set(tarots).size !== tarots.length || !tarots.every((id) => player.tarots.includes(id))) return refused('You do not hold that Tarot.')
    if (!tarots.every((id) => TAROTS[tarotOf(id)].play === 'on-or-with')) return refused('That Tarot is not played with a hand.')
    const isPicky = tarots.some((id) => TAROTS[tarotOf(id)].highCardOnly)
    // Whether it would be a High Card must not be given away either.
    if (isPicky && isUnseen && shown.length > 1) return refused('Nobody can say yet what hand that will be.')
    if (made.hand !== 'high-card' && isPicky) return refused('That only goes on a High Card.')
  }
  const at = state.log.length
  const place = { seat, hand: player.played.length }
  let next = withPlayer(state, seat, ({ played, handsLeft }) => ({
    hand: cards.rest,
    handsLeft: handsLeft - 1,
    lastTurn: 'hand',
    played: [
      ...played,
      { hand: made.hand, cards: made.cards, tarots: [], size: made.cards.length, ...(setting.follows && { follows: true as const }), ...(faceDown && { faceDown }) },
    ],
    tarots: player.tarots.filter((id) => !tarots.includes(id)),
    discards: [...player.discards, ...spare],
  }))
  for (const tarot of tarots) next = attach(next, place, attached(tarot, seat, [], at))
  next = note(next, { type: 'play', round: state.round, seat, hand: handsOf(next, seat)[place.hand], ...(spare.length > 0 && { spare: spare.length }), ...unseenIn(cards.taken) })
  for (let i = 0; i < tarots.length; i++) next = tarotPlayed(next, seat)
  return allowed(goOn(afterHand(next, seat, made.hand, shown.filter((card) => !spare.includes(card)))))
}
/** Bounties are paid. Then the turn goes on if there is another hand in it, or ends. */
function afterHand(state: TarokerState, by: Seat, hand: HandId, cards: TableCard[]): TarokerState {
  const { kings, hands } = state.soFar
  let next: TarokerState = { ...state, soFar: { ...state.soFar, hands: hands + 1, kings: kings + cards.filter((card) => !isJoker(card) && card.rank === 'K').length } }
  for (const seat of state.inRound) {
    for (const { id } of having(worksFor(state, seat), 'handPlayed')) next = RITUALS[id].handPlayed!(next, seat, { by, hand, cards, kings })
  }
  const { handsLeft, hand: held } = next.players[by]
  if (!canPlayMore(next)) return endTurn(next, by)
  // With no cards for it, the other hand is let go.
  return held.length > 0 ? next : endTurn(withPlayer(next, by, () => ({ handsLeft: handsLeft - 1 })), by)
}
/** Whether the player whose turn it is can play another hand in the same turn. */
export const canPlayMore = ({ players, turn, soFar }: Pick<TarokerState, 'turn' | 'soFar'> & { players: readonly Pick<Player, 'handsLeft' | 'active'>[] }) =>
  soFar.hands > 0 && players[turn].handsLeft > 0 && soFar.hands < handsPerTurn(players[turn])

function discard(state: TarokerState, { seat, cards: keys }: Move<'discard'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  if (state.soFar.hands > 0) return refused('Play another hand, or say that you are done.')
  // Any single card is a High Card, so only an empty hand leaves nothing to play.
  const isEmpty = player.hand.length === 0
  if (cards.taken.length === 0 && !isEmpty) return refused('Pick at least one card.')
  if (player.discardsLeft === 0 && !isEmpty) return refused('You have no discards left.')
  const cost = player.discardsLeft > 0 ? { discardsLeft: player.discardsLeft - 1 } : { handsLeft: player.handsLeft - 1 }
  let next = withPlayer(state, seat, () => ({ ...cost, lastTurn: 'discard' }))
  const thrown = cards.taken.map(open)
  next = note(next, { type: 'discard', round: state.round, seat, cards: thrown, ...unseenIn(cards.taken) })
  // Drawing back up comes before anything a Ritual draws on top of that.
  next = throwOut(later(next, { do: 'drawUp', seat }), seat, keys, true)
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
  return allowed(goOn(endTurn(withPlayer(state, seat, ({ handsLeft }) => ({ handsLeft: handsLeft - 1 })), seat)))
}

function playTarot(state: TarokerState, { seat, tarot: held, on, at, cards }: Move<'tarot'>): Outcome<TarokerState> {
  const reason = tarotRefusal(viewFor(state, seat), held, { on, at, cards })
  if (reason) return refused(reason)
  const tarot = tarotOf(held)
  const { play: way, use, endsTurn } = TAROTS[tarot]
  const entry = { type: 'tarot' as const, round: state.round, seat, tarot }
  const spent = withPlayer(state, seat, ({ tarots }) => ({ tarots: tarots.filter((id) => id !== held) }))

  if (way === 'alone' || way === 'player') {
    const used = isCopy(held) ? spent : withPlayer(spent, seat, ({ usedTarots }) => ({ usedTarots: [...usedTarots, held] }))
    const next = tarotPlayed(note(use!(used, seat, at ?? seat), { ...entry, ...(way === 'player' && { at }) }), seat)
    return allowed(goOn(endsTurn ? endTurn(next, seat) : next))
  }
  const burned = takeCards(state.players[seat].hand, cards ?? [], keyOf)!
  const ready = withPlayer(spent, seat, () => ({ hand: burned.rest }))
  const next = attach(ready, on!, attached(held, seat, burned.taken, state.log.length))
  // The World changes other hands too, so this is what the whole round score gained or lost, as far as everyone can see it.
  const seen = (now: TarokerState) => roundScore(handsOf(now, on!.seat).filter(({ faceDown }) => !faceDown))
  const change = seen(next) - seen(state)
  const noted = note(next, { ...entry, on: { seat: on!.seat, hand: state.players[on!.seat].played[on!.hand].hand, change } })
  return allowed(tarotPlayed(noted, seat, on!.seat))
}

const sameUse = (a: PowerUse, b: PowerUse) =>
  a.cards.length === b.cards.length && a.cards.every((key) => b.cards.includes(key)) && a.to === b.to &&
  (['seat', 'hand', 'card', 'tarot'] as const).every((part) => a.on?.[part] === b.on?.[part])
/** Every way to use the card powers a player has right now. The rules, the table and the bots all ask here. */
export function powersNow(view: TarokerView): { ritual: RitualId; uses: PowerUse[] }[] {
  if (view.phase !== 'playing' || view.turn !== view.you || view.pending) return []
  return having(worksOf(view.players[view.you].active), 'options').flatMap((work) => {
    const uses = RITUALS[work.id].options!(view, work)
    return uses.length > 0 ? [{ ritual: work.id, uses }] : []
  })
}
function usePower(state: TarokerState, { type: _, seat, ritual, ...wanted }: Move<'power'>): Outcome<TarokerState> {
  const use = powersNow(viewFor(state, seat)).find((power) => power.ritual === ritual)?.uses.find((each) => sameUse(each, wanted))
  if (!use) return refused('That cannot be done now.')
  return allowed(goOn(RITUALS[ritual].use!(state, seat, use)))
}

function choose(state: TarokerState, { cards, rank, picks = [] }: Move<'choose'>): Outcome<TarokerState> {
  const { pending } = state
  if (!pending) return refused('There is nothing to choose.')
  if (pending.type === 'pick') {
    const { options, min, max, ritual } = pending
    if (new Set(picks).size !== picks.length || !picks.every((pick) => options.includes(pick))) return refused('Pick from what you were shown.')
    if (picks.length < min || picks.length > max) return refused(min === max ? `Pick ${min}.` : `Pick ${min} to ${max}.`)
    const result = RITUALS[ritual].chosen!({ ...state, pending: null }, pending, picks)
    return typeof result === 'string' ? refused(result) : allowed(goOn(result))
  }
  const result = TAROTS[pending.tarot].answer!(state, pending, { cards, rank })
  if (typeof result === 'string') return refused(result)
  const { state: next, ...what } = result
  return allowed(goOn(note({ ...next, pending: null }, { type: 'chose', round: state.round, seat: pending.seat, tarot: pending.tarot, ...what })))
}

const isAltarAction = (action: TarokerAction): action is AltarAction => ['place', 'takeBack', 'throwAway', 'begin'].includes(action.type)

function applyAction(state: TarokerState, action: TarokerAction): Outcome<TarokerState> {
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

export const taroker: GameRules<TarokerState, TarokerAction, TarokerView> = {
  applyAction,
  viewFor,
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
