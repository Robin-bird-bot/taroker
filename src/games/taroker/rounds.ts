import { everyPlayingCard, isJoker } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import { leftOf, type Seat } from '../../engine/turns'
import { dealt, themesIn, type OwnDeck } from './decks'
import { clean, handOver, keyOf, lift, turnBack, type TableCard } from './cards'
import { goBlind } from './burdens'
import { turnOver } from './burdens/stacks'
import { constellation, CONSTELLATION_IDS, type ConstellationId } from './constellations'
import { arrange, drawRituals, drawTarots, refill, settle, worksFor } from './drawing'
import { having, partsOf, RITUALS, sumOf, typeOf, worksOf, wrapsOf } from './rituals'
import { hasAltar, ritualsIn, settingsProblem, STANDARD, type GameSettings } from './settings'
import {
  FIRST_TAROTS,
  CLEAR_SKY,
  isCopy,
  isFool,
  NEW_TURN,
  note,
  noteSky,
  tarotOf,
  TAROTS_PER_ROUND,
  withPlayer,
  type Active,
  type HeldTarot,
  type Player,
  type RitualId,
  type TarokerState,
} from './state'
import { drawSky, newSkies } from './skies'
import { TAROTS } from './tarots'
import { firstOf, goOn, later, turnOrder } from './tasks'
import { tarotDeckFor, THEMES, type Theme } from './themes'
import { inDeck, muteRituals, rollFor } from './underSky'
import { fullScore, roundLimits, stillTied, tableHands } from './view'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4

/**
 * A game in which everyone still has to choose their themes. Without Burdens there are none to choose, and the first
 * round begins at once. The same goes for decks that everyone brings: `decks` has one for each of them, and its themes are the
 * Burdens that are in it. `order` sets which Constellations come up first, for trying things out.
 */
export function createGame(names: string[], seed: Seed, settings: GameSettings = STANDARD, order: ConstellationId[] = [], decks: readonly OwnDeck[] = []): TarokerState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw new Error('Taroker needs 2 to 4 players')
  const problem = settingsProblem(settings)
  if (problem) throw new Error(problem)
  if (settings.decks && decks.length !== names.length) throw new Error('Everyone needs a deck')
  let dealer: Seat
  ;[dealer, seed] = randomBelow(names.length, seed)
  const players = names.map((name, seat): Player => {
    const deck = settings.decks ? decks[seat] : undefined
    let rituals: RitualId[]
    let own: ReturnType<typeof dealt> | undefined
    if (deck) ({ rituals, seed } = own = dealt(deck, seed))
    else [rituals, seed] = shuffle(ritualsIn(settings), seed)
    return {
      name,
      ...(deck && { deck }),
      wins: 0,
      constellations: [],
      hand: [],
      draw: own?.cards ?? everyPlayingCard(),
      ...EMPTY_ROUND,
      tarots: [],
      themes: deck ? themesIn(deck) : null,
      tarotDeck: own?.tarots ?? [],
      usedTarots: [],
      choosing: null,
      rituals: rituals.slice(0, settings.picks),
      ritualDeck: rituals.slice(settings.picks),
      usedRituals: [],
      active: [],
      burdens: [],
      owed: [],
      gone: { suits: [], ranks: [] },
    }
  })
  const state: TarokerState = {
    seed,
    settings,
    veiled: {},
    players,
    dealer,
    round: 1,
    tiebreak: 0,
    inRound: names.map((_, seat) => seat),
    phase: 'themes',
    turn: dealer,
    soFar: NEW_TURN,
    pending: null,
    todo: [],
    // Only to have one. The first is not revealed before everyone has chosen.
    constellation: CONSTELLATION_IDS[0],
    roll: 0,
    raceOver: false,
    skies: newSkies(order),
    winners: [],
    champions: [],
    log: [],
  }
  return settings.burdens === 'off' || settings.decks ? begin(state) : state
}

/** Someone chooses the themes for their own Tarot deck, any number of them. With the last player, the first round begins. */
export function chooseThemes(state: TarokerState, seat: Seat, themes: readonly Theme[]): Outcome<TarokerState> {
  if (state.phase !== 'themes') return refused('Themes are only chosen at the start of a game.')
  if (!state.players[seat] || state.players[seat].themes) return refused('You have chosen your themes already.')
  if (new Set(themes).size !== themes.length || !themes.every((theme) => THEMES.includes(theme))) return refused('There is no such theme.')
  let next = withPlayer(state, seat, () => ({ themes: THEMES.filter((theme) => themes.includes(theme)) }))
  return allowed(next.players.some((player) => player.themes === null) ? next : begin(next))
}
/** Everyone gets their Tarot deck, and the first round begins. */
function begin(state: TarokerState): TarokerState {
  // In the order of their seats, whoever chose first.
  state.players.forEach(({ themes, tarotDeck }, seat) => {
    const [deck, seed] = state.settings.decks ? [tarotDeck, state.seed] : tarotDeckFor(themes ?? [], state.seed, state.settings)
    state = withPlayer({ ...state, seed }, seat, () => ({ themes: themes ?? [], tarots: deck.slice(0, FIRST_TAROTS), tarotDeck: deck.slice(FIRST_TAROTS) }))
  })
  return deal(state)
}

/** What a player has before a round has begun. */
const EMPTY_ROUND = {
  discards: [],
  played: [],
  handsLeft: 0,
  discardsLeft: 0,
  extraDraws: 0,
  gains: [],
  sky: CLEAR_SKY,
  away: [],
  aside: [],
  lasting: [],
  kept: [],
  turns: 0,
  lastTurn: null,
} satisfies Partial<Player>

/**
 * Sends every card and every used Tarot back to the deck it came from, as what it really is. Cards kept for the next
 * round stay in the hand. The Fool's Jokers and used copies of Tarots go away, and so does all that Burdens did.
 */
function gather(state: TarokerState): TarokerState {
  const draws: TableCard[][] = state.players.map(({ draw }) => draw)
  const { tarotsBack, turnsDeck, turnStarts } = constellation(state.constellation)
  const comesBack = (held: HeldTarot) => tarotsBack === 'round' || (tarotsBack !== undefined && !isFool(held))
  /** Tarots that come back to the hand of whoever played them. */
  const back = state.players.map((player) => player.usedTarots.filter(comesBack))
  const decks = state.players.map(({ tarotDeck, usedTarots }, seat): HeldTarot[] => [...tarotDeck, ...usedTarots.filter((held) => !back[seat].includes(held))])
  /** Tarots that were put on somebody's hand and are theirs from now on. */
  const taken = state.players.map((): HeldTarot[] => [])
  const home = (cards: TableCard[], holder: Seat) => {
    for (const card of cards) {
      const owner = card.from ?? holder
      const real = card.veil === undefined ? card : lift(card, state.veiled[card.veil])
      if (card.extra === undefined) draws[owner] = [...draws[owner], turnBack(handOver(clean(real), holder, owner))]
    }
  }
  const isKept = ({ kept }: Player) => (card: TableCard) => kept.includes(keyOf(card))
  state.players.forEach((player, seat) => {
    const stays = isKept(player)
    home([...player.hand.filter((card) => !stays(card)), ...player.discards, ...player.away, ...player.aside, ...player.played.flatMap(({ cards }) => cards.map(({ card }) => card))], seat)
    for (const { held, by, cards, stays } of player.played.flatMap(({ tarots }) => tarots)) {
      if (stays) taken[seat].push(held)
      else if (!isCopy(held)) (comesBack(held) ? back : decks)[by].push(held)
      home(cards, by)
    }
  })
  // What a Constellation made of a card lasts as long as its round.
  const free = (card: TableCard) => (turnsDeck || turnStarts ? turnBack(clean(card)) : clean(card))
  const players = state.players.map((player, seat) => ({ ...player, ...EMPTY_ROUND, tarots: withNames([...player.tarots, ...back[seat]], decks[seat], taken[seat]), hand: player.hand.filter(isKept(player)).map(free), draw: draws[seat].map(clean), tarotDeck: decks[seat], usedTarots: [] }))
  return { ...state, players }
}

/** Adds Tarots to a hand, each under a name that no other in this hand or its deck has. */
function withNames(hand: HeldTarot[], deck: HeldTarot[], added: HeldTarot[]): HeldTarot[] {
  for (const each of added) {
    let held: HeldTarot = isCopy(each) ? each : tarotOf(each)
    for (let nth = 2; hand.includes(held) || deck.includes(held); nth++) held = `${tarotOf(each)}#${nth}`
    hand = [...hand, held]
  }
  return hand
}

/** What stays in play for another round: Sigils with what is attached to them, and Relics in Linen Wraps. The rest is used up. */
function cleanUp(state: TarokerState): TarokerState {
  const again = (each: Active): Active => {
    const { wrapped: _, isSpent: __, waits: ___, with: attached, ...rest } = each
    return { ...rest, ...(attached && { with: again(attached) }) }
  }
  const players = state.players.map((player) => {
    // What never got to do anything is as good as new.
    const isNew = ({ waits, isSpent }: Active) => waits === true && !isSpent
    const stays = (each: Active) => typeOf(each.id) === 'sigil' || each.wrapped !== undefined || isNew(each)
    const used = player.active.flatMap((each) => (isNew(each) ? [] : stays(each) ? wrapsOf(each) : partsOf(each)))
    const active = player.active.filter(stays).map((each) => {
      const { waits: _, ...rest } = each
      return isNew(each) ? rest : again(each)
    })
    return { ...player, active, usedRituals: [...player.usedRituals, ...used] }
  })
  return { ...state, players }
}

function reveal(state: TarokerState): TarokerState {
  const [sky, skies, seed] = drawSky(state, state.round)
  return rollFor({ ...state, seed, skies, constellation: sky, raceOver: false })
}

/** Shuffles a player's cards, without those they cannot draw this round, and gives them their first hand. */
function firstHand(state: TarokerState, seat: Seat): TarokerState {
  const works = worksFor(state, seat)
  const { gone } = state.players[seat]
  /** What is gone for good goes by what a card really is, and the rest by what it is this round. */
  const isGone = (card: TableCard) => !isJoker(card) && (gone.suits.includes(card.suit) || gone.ranks.includes(card.rank))
  const lacks = (card: TableCard) => !isJoker(card) && having(works, 'lacks').some((work) => RITUALS[work.id].lacks!(card, work))
  const [shuffled, seed] = shuffle(state.players[seat].draw, state.seed)
  const isAway = (card: TableCard) => isGone(turnBack(card)) || lacks(card)
  let next = withPlayer({ ...state, seed }, seat, ({ hand }) => {
    const [held, draw] = [hand, shuffled].map((cards) => cards.map((card) => inDeck(state, card)))
    return { hand: held.filter((card) => !isAway(card)), draw: draw.filter((card) => !isAway(card)), away: [...held, ...draw].filter(isAway) }
  })
  next = settle(refill(arrange(next, seat), seat), seat)
  for (const { id } of having(works, 'firstHand')) next = RITUALS[id].firstHand!(next, seat)
  return goBlind(next, seat, () => true, true)
}

/** Reveals a Constellation, then everyone in the round draws Tarots, Rituals and a fresh hand. Then they choose their Rituals, if there are any in this game. */
function deal(before: TarokerState): TarokerState {
  const isFirst = before.log.length === 0
  let state = muteRituals(reveal(cleanUp(gather(before))))
  state = note(state, { type: 'round', round: state.round, constellation: state.constellation })
  const { handsPerRound, discardsPerRound } = roundLimits(state)
  const { extraTarots = 0, noRituals } = constellation(state.constellation)
  state.players.forEach((_, seat) => {
    if (!isFirst) {
      const [tarotDeck, seed] = shuffle(state.players[seat].tarotDeck, state.seed)
      state = drawTarots(withPlayer({ ...state, seed }, seat, () => ({ tarotDeck })), seat, TAROTS_PER_ROUND)
    }
    if (!state.inRound.includes(seat)) return
    const works = worksOf(state.players[seat].active)
    state = drawTarots(state, seat, extraTarots + sumOf(works, 'extraTarots'))
    if (!isFirst) {
      const most = before.winners.includes(seat) ? state.settings.picks : state.settings.picksAfterLoss
      state = drawRituals(state, seat, Math.max(most - state.players[seat].rituals.length, 0) + sumOf(works, 'extraRituals'))
    }
    state = withPlayer(state, seat, () => ({ handsLeft: handsPerRound, discardsLeft: discardsPerRound }))
    state = firstHand(state, seat)
  })
  const players = state.players.map((player, seat) => ({
    ...player,
    choosing: state.inRound.includes(seat) ? { altar: [], isReady: false, before: { active: player.active, rituals: player.rituals.length } } : null,
  }))
  const dealt: TarokerState = { ...state, players, turn: firstOf(state), phase: 'rituals', soFar: NEW_TURN, pending: null, todo: [], winners: [] }
  if (hasAltar(state.settings) && !noRituals) return dealt
  return goOn(later({ ...dealt, players: players.map((player) => ({ ...player, choosing: null })) }, { do: 'firstTurn' }))
}

const scoresOf = (state: TarokerState) => state.players.map((player) => fullScore(player, tableHands(player, state)))

/** Everyone tied for the highest score wins the round and keeps its Constellation. Whoever wins a tiebreak keeps that one too, though it is no round won. */
function decide(state: TarokerState): TarokerState {
  const { target, nobodyWins, victories = 1, toll } = constellation(state.constellation)
  const scores = scoresOf(state)
  const worth = (seat: Seat) => (target === undefined ? scores[seat] : -Math.abs(scores[seat] - target))
  const best = Math.max(...state.inRound.map(worth))
  // In a tiebreak nobody can win under, everyone is as level as before.
  const winners = nobodyWins ? (state.tiebreak > 0 ? state.inRound : []) : state.inRound.filter((seat) => worth(seat) === best)
  let ended: TarokerState = { ...state, winners }
  if (state.tiebreak === 0) {
    for (const seat of winners) {
      ended = withPlayer(ended, seat, ({ wins, constellations }) => {
        // Never more than are needed to win the game.
        const more = Math.max(1, Math.min(victories, state.settings.wins - wins))
        return { wins: wins + more, constellations: [...constellations, ...Array<ConstellationId>(more).fill(state.constellation)] }
      })
    }
    for (const seat of state.inRound) {
      if (toll !== undefined && scores[seat] < toll) ended = withPlayer(ended, seat, ({ wins, constellations }) => ({ wins: Math.max(0, wins - 1), constellations: constellations.slice(0, -1) }))
    }
  }
  const left = stillTied(ended)
  if (state.tiebreak > 0 && left.length === 1) {
    ended = withPlayer(ended, left[0], ({ constellations }) => ({ constellations: [...constellations, state.constellation] }))
  }
  if (left.length === 1) return { ...ended, phase: 'gameOver', champions: left }
  return left.length === 0 && isLastRound(state) ? { ...ended, phase: 'gameOver', champions: ahead(ended) } : { ...ended, phase: 'roundEnd' }
}
export const isLastRound = ({ round, settings: { lastRound } }: Pick<TarokerState, 'round' | 'settings'>) => lastRound > 0 && round >= lastRound
/** Whoever has won the most rounds. Those who are level share it. */
function ahead({ players }: TarokerState): Seat[] {
  const most = Math.max(...players.map(({ wins }) => wins))
  return most > 0 ? players.flatMap(({ wins }, seat) => (wins === most ? [seat] : [])) : []
}

/** The last hand has been played. First come the Tarots that waited for that, and then whatever ends a round. */
export function endRound(state: TarokerState): TarokerState {
  const waiting = turnOrder(state).flatMap((seat) =>
    state.players[seat].played.flatMap(({ id, tarots }) =>
      tarots.filter(({ tarot }) => TAROTS[tarot].late).map(({ tarot, held, by }) => ({ order: TAROTS[tarot].lateOrder ?? 0, at: { by, held, on: { seat, id } } })),
    ),
  )
  waiting.sort((a, b) => a.order - b.order)
  return later(state, ...waiting.map(({ at }) => ({ do: 'lateTarot' as const, at })), { do: 'feast' }, { do: 'judge' }, { do: 'askAtEnd' })
}
/** If there will be another round, some Rituals still ask something. */
export function askAtEnd(state: TarokerState): TarokerState {
  let next = state
  if (decide(state).phase === 'roundEnd') {
    for (const seat of state.inRound) {
      for (const { id } of having(worksFor(state, seat), 'asksAtEnd')) next = later(next, { do: 'late', seat, ritual: id, count: 0 })
    }
  }
  return later(next, { do: 'closeRound' })
}
export function closeRound(state: TarokerState): TarokerState {
  let ended = decide(state)
  ended = note(ended, { type: 'roundEnd', round: state.round, winners: ended.winners, given: ended.players.map(({ wins }, seat) => wins - state.players[seat].wins) })
  const { toll, roundEnds } = constellation(state.constellation)
  const scores = scoresOf(state)
  if (toll !== undefined && state.tiebreak === 0) {
    for (const seat of state.inRound) if (scores[seat] < toll && (state.players[seat].wins > 0 || ended.winners.includes(seat))) ended = noteSky(ended, seat, 'took', { wins: 1 })
  }
  if (ended.phase === 'gameOver') return ended
  ended = roundEnds?.(ended, scores) ?? ended
  const least = Math.min(...state.inRound.map((seat) => scores[seat]))
  const lowest = state.inRound.filter((seat) => scores[seat] === least)
  for (const seat of state.inRound) {
    for (const { id } of having(worksFor(state, seat), 'roundEnds')) ended = RITUALS[id].roundEnds!(ended, seat, lowest)
  }
  return ended
}

export function nextRound(state: TarokerState): Outcome<TarokerState> {
  if (state.phase === 'gameOver') return refused('The game is over.')
  if (state.phase !== 'roundEnd') return refused('This round is not finished.')
  const dealer = leftOf(state.dealer, state.players.length)
  const tied = stillTied(state)
  const next = { ...turnOver(state), dealer }
  if (tied.length > 1) return allowed(deal({ ...next, tiebreak: state.tiebreak + 1, inRound: tied }))
  return allowed(deal({ ...next, round: state.round + 1 }))
}
