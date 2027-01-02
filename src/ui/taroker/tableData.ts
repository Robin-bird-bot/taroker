import { ownerOf } from '../../engine/people'
import { THEME_TEXTS, type RitualText, type ThemeText } from '../../data'
import type { PlayingCard } from '../../engine/cards'
import { isBlind, keyOf } from '../../games/taroker/cards'
import { constellation } from '../../games/taroker/constellations'
import { altarRefusal, partnersOf } from '../../games/taroker/altar'
import { onAltar } from '../../games/taroker/laying'
import { handsPerTurn } from '../../games/taroker/drawing'
import { worksOf, wrapsOf } from '../../games/taroker/rituals'
import { canPlayMore } from '../../games/taroker/rules'
import { changeInHand, stepPoints, type HandScore } from '../../games/taroker/scoring'
import { ALTAR_PLACES, hasAltar, placesIn } from '../../games/taroker/settings'
import { RITUALS } from '../../games/taroker/rituals'
import type { PowerUse } from '../../games/taroker/rituals/effect'
import { isFool, tarotOf, type HeldTarot, type RitualId, type TableHand as PlayedHand } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import { timeFor } from '../../games/taroker/timeUp'
import { returnsLeft, type TarokerView } from '../../games/taroker/view'
import { asItem, cardName } from '../cards/catalogue'
import type { EndingInfo } from '../table/Ending'
import type { FanCard } from '../table/Fan'
import type { LogLine } from '../table/Panel'
import type { Screen } from '../table/screen'
import { nextWantOf, tarotWants, WANTS_PLAYER, wantsOf } from './wants'
import { choice, face, pointing, ritualWorker, skyWorker, tarotFace, type NamedCard, type TableChoice, type Worker } from './choices'
import { burdenInfo, burdenLines, lookOf, type BurdenInfo, type BurdenLine, type CardLook } from './burdens'
import type { Person } from '../../engine/people'
import { awayAt, colorOf, personAt, type Guest } from '../table/people'
import { handInOrder } from './handOrder'
import { canHide, isSky, pickedCards, planFor, possibleHands, powersFor, powerTargets, type Plan, type PowerId, type Selection } from './picks'
import { inPlay, type RitualInPlay } from './rituals'
import { viewOf, yourself } from './sight'
import { openPlaces } from './layouts/altarPlaces'
import { logLines, message, roundName, spoken, thisRound, waitingFor } from './said'
import { handKey, ritualKey, seatKey } from './spots'
import { jokerName, listed, plural, ritualCard, ritualName, signed, skyCard, sourceName, tarotCard, tarotName, type SkyInfo } from './words'

/*
 * Everything a table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`,
 * then name it in the import at the top of `TarokerGame.tsx`.
 */

/**
 * What is on the table right now. While something is played out it is a step behind the game. The cards you cannot see
 * are in `hand` too, as backs: see `sight.ts`.
 */
export type TarokerScene = Omit<TarokerView, 'blind'> & {
  /** The first cards of the game are still in the pile. */
  isUndealt?: boolean
  /** This round's Constellation has not been revealed yet. */
  isSkyHidden?: boolean
  /** The cards are still being dealt, or the last hand of the round is on the table: it is nobody's turn. */
  isBetweenTurns?: boolean
  /** A hand that is in its column but not to be seen yet, because it is still being scored. */
  hidden?: string
  /** Said in place of what happened last. */
  note?: string
  /** The altar has not risen yet, or has sunk again. */
  isAltarDown?: boolean
  /** Everyone is ready, but the ritual circle is still there to show what they chose. */
  isAtCircle?: boolean
  /** The player at the circle whose choice is being shown. */
  picker?: number
  /** You pressed Begin. The Rituals on the altar come into play one by one, and these have left it already. */
  entering?: RitualId[]
}

/** One line of a hand's score: "9 of Wands", "9 +3 The Star", 12. */
export interface ScoreLine {
  label: string
  /** What changed it, or what a Tarot does. */
  detail: string
  points: string
  /** Which card it is about, counting along the hand and then the Tarots beside it. */
  card: number | null
}

export interface TableHand {
  id: string
  name: string
  /** Still being scored, so only its place is there. */
  isHidden: boolean
  /** It lies face down: `yours` can still be seen by you, `theirs` shows nothing but how many cards it has. */
  faceDown: 'yours' | 'theirs' | null
  score: number
  /** Above 0 when it has gained since it was played, below 0 when it has lost. */
  mood: number
  cards: (NamedCard & { look?: CardLook })[]
  /** Shown at its right end: the Tarots on it, then the cards under them. Most were burned, and Corrupted Tower builds with them. */
  extras: (NamedCard & { isUnder?: 'burned' | 'built' })[]
  /** How it scored, in order. */
  lines: ScoreLine[]
  total: string
}

export interface TablePlayer {
  seat: number
  name: string
  /** Each player has their own colour, on their portrait and their hands. */
  color: string
  /** Which character they are, for their portrait. */
  person: Person
  /** Online: their connection is gone, or the computer plays for them because of that. */
  away: Guest['away']
  score: number
  /** Rounds won, one star each. */
  wins: number
  /** How many they need. */
  goal: number
  /** The Constellations they won: one for each round, and one more for whoever won a tiebreak. */
  won: SkyInfo[]
  /** Their Rituals in play. */
  rituals: RitualInPlay[]
  hands: TableHand[]
  /** Points that belong to no hand, and what gave or took them: a Ritual, or the Constellation. */
  gains: { key: string; name: string; ritual?: RitualText; points: number }[]
  /** Their Burdens, and what each of them does to them. */
  burdens: BurdenInfo[]
  trouble: BurdenLine[]
  isYou: boolean
  isTurn: boolean
  /** How many cards they hold, while it is their turn and they are not you. Null: nothing of their hand is shown. */
  cardsShown: number | null
  /** Won the round or game that just ended. */
  isWinner: boolean
  /** Not taking part in this tiebreak. */
  isOut: boolean
}

/** A Ritual you could play now. */
export interface HeldRitual {
  ritual: RitualText
  /** It lies on the altar already. */
  isPlaced: boolean
  /** Why it cannot be placed, or null when it can. */
  refusal: string | null
  /** What it can be played with: attached, found or wrapped. Null when it is played by itself. */
  partners: RitualText[] | null
  /** What to choose then. */
  worker: Worker
  /** Just drawn, and still face down. */
  isClosed: boolean
}
export interface AltarPlace {
  ritual: RitualText
  /** Small beside it: what is attached to it, wrapped around it or found it. */
  small: RitualText[]
  /** A Sigil from an earlier round, which can only be thrown away. */
  isOld: boolean
  /** For taking it back: how many you placed before it. */
  at: number
}
export interface AltarData {
  held: HeldRitual[]
  /** From the left. One more opens in each of the first three rounds. */
  places: (AltarPlace | 'locked' | null)[]
  /** You have begun, so nothing can be changed any more. */
  isOver: boolean
}

/** What the button says for a face-down Joker, or a Plagued Fool. */
const SWAP_BACK = 'Swap back'
/** What lies in the place of a card then. */
const STAND_IN = 'Plagued Fool'

/** The players who play this round, while the last of them are still choosing their Rituals. */
export interface CircleData {
  label: string
  /** Everyone is ready, and what they picked is being shown. */
  isShowing: boolean
  seats: { seat: number; name: string; color: string; person: Person; isYou: boolean; isReady: boolean; isPicker: boolean; rituals: RitualInPlay[] }[]
}

/** The five themes, while you choose which of them go in your Tarot deck. */
export interface BannerData {
  themes: ThemeText[]
  /** The ones that are lit to begin with: those you chose last time. */
  chosen: string[]
}

export interface TableData {
  /** In turn order after you, with you last. */
  players: TablePlayer[]
  /** You only look on. There is no hand here, and nothing to do but leave. */
  isWatching: boolean
  /** Whose turn it is. Null while it is nobody's, as while cards are dealt. */
  turn: { seat: number; color: string; isYours: boolean } | null
  /** Set into the table's top line, before the Constellation's name: "Round 1". */
  round: string
  /** This round's Constellation. Null until it has been revealed. */
  sky: SkyInfo | null
  /** The number it rolled for the round: only Uranus has one. */
  skyNumber: number | null
  /** Who discarded how many cards. Empty when there is nothing to say. */
  message: string
  /** Set once the round or the game is over. */
  ending: EndingInfo | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  /** The hand on the table that was played last. */
  newest: string
  /** Your cards, in the order you keep them. */
  hand: (FanCard & { look?: CardLook })[]
  /** How many cards you have left to draw. */
  drawCount: number
  /** Your discard pile, newest last. */
  discards: NamedCard[]
  /** Everything that has happened, newest last. */
  log: LogLine[]
  /** Every hand the picked cards can make, best first. The chosen one gets played. Never says what it scores. */
  choices: { id: string; name: string; isChosen: boolean }[]
  /**
   * What to show when there are no choices, and a small line under either. `isDim` when it is only a hint. With no cards
   * picked it says whose turn it is, in their colour.
   */
  prompt: { text: string; note: string; isDim: boolean; color?: string }
  /**
   * What the picked Tarot or card power can be pointed at: hands by their id, players as "seat-1", one card of a hand as
   * "0-1-c2" and one Tarot on it as "0-1-t0". `from` is the card in your fan or the Ritual the arrow starts at.
   * `worker` is the Ritual or the Tarot it is for. Null when nothing is being aimed.
   */
  aiming: { by: 'tarot' | 'ritual'; from: string; targets: string[]; worker?: Worker } | null
  /** What the picked cards can do because of your Rituals, or of Tarots on the table. */
  /** `gives`: what pressing it brings, for one whose name does not say it. */
  powers: { id: PowerId; name: string; gives?: string; ritual?: RitualText; theme?: string; isOn: boolean }[]
  /** Whether the hand is to be played face down. Null when that is not possible. */
  faceDown: boolean | null
  /** Tarots in your fan that can be dragged out over the table right now. */
  aimable: string[]
  /** The Rituals you hold. They are only played at the start of a round. */
  rituals: RitualText[]
  /** How many of your Rituals can be in play in this round. */
  places: number
  /** The turn timer, if this game has one. `turn` changes with every play and discard, and is null while others are waited for. */
  timer: { seconds: number; turn: string | null; left?: number | null } | null
  /** The themes to choose from, before the first round of a game. */
  banners: BannerData | null
  /** The altar, while you choose your Rituals. */
  altar: AltarData | null
  /** The ritual circle, while you wait for others who are still choosing. */
  circle: CircleData | null
  /** Something a Tarot or a Ritual is asking you to pick. */
  choice: TableChoice | null
  handsLeft: { left: number; of: number }
  discardsLeft: { left: number; of: number }
  canPlay: boolean
  canDiscard: boolean
  /** You can play another hand in this turn. Instead of discarding, you can let it go. */
  hasSecondHand: boolean
  /** Something is being shown, so nothing can be used until it is over. */
  isBusy: boolean
}

/** What can be opened over the table, besides a played hand. */
export type PanelName = 'menu' | 'sky' | 'test' | 'hands' | 'log' | 'draw' | 'discards' | 'rituals' | 'badMove'

export interface TableActions {
  /** Picks a card, or puts it back. */
  pick: (id: string) => void
  /** Picks all the cards of a hand at once, for that hand. */
  take: (hand: HandScore) => void
  /** Chooses another of the hands the picked cards can make. */
  choose: (id: string) => void
  play: () => void
  /** The turn timer has run out. */
  timeUp: () => void
  /** Discards the picked cards, or lets the second hand of a turn go. */
  discard: () => void
  /** Turns "face down" on or off for the hand you are about to play. */
  turnDown: () => void
  /** Uses a card power, or starts aiming it. Null calls it off. */
  power: (id: PowerId | null) => void
  /** Puts a Tarot on something it can go on. Left out, that is the picked one. */
  aim: (target: string, tarot?: string) => void
  /** A Tarot is being dragged out over the table, or no longer is. */
  hold: (tarot: string | null) => void
  /** Answers what a Tarot or a Ritual asked: what was taken, picked or crossed out, or everything in its new order. */
  answer: (picks: string[]) => void
  /** What these picks would come to, if that needs saying, and whether they are no good. */
  comesTo: (picks: string[]) => { text: string; isNo: boolean } | null
  /** Before the first round: these themes go in your Tarot deck. */
  chooseThemes: (themes: string[]) => void
  /** At the altar: puts a Ritual on it, with what it is attached to, wraps or finds. */
  place: (ritual: number, partner?: number) => void
  takeBack: (at: number) => void
  throwAway: (ritual: number) => void
  /** Turns over a Ritual that you have just drawn. */
  turnOver: (ritual: number) => void
  /** Leaves the altar: what lies on it comes into play. */
  begin: () => void
  /** Keeps your cards in a new order. Burdens reach the cards beside them, so the game knows it too. */
  arrange: (ids: string[]) => void
  /** On to the next round, the tiebreak or another game. */
  next: () => void
  /** For whoever only watches. */
  leave: () => void
  openPanel: (panel: PanelName) => void
  /** Shows a played hand up close. */
  openHand: (id: string) => void
}

export interface TableProps {
  data: TableData
  actions: TableActions
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
  screen: Screen
}

/**
 * `order` is how you keep your hand, `closed` the Rituals you have not turned over yet, and `themes` the ones you chose
 * for your last game. While the table is `busy` showing something, nothing on it can be used.
 */
export function tableData(view: TarokerScene, selection: Selection, order: string[], busy: boolean, closed: RitualId[] = [], themes: string[] = []): TableData {
  /** What the rules know, with only the cards you can see. */
  const seen = viewOf(view)
  const count = view.players.length
  const playing = view.phase === 'playing'
  const isOver = view.phase === 'roundEnd' || view.phase === 'gameOver'
  const isLive = playing && !view.isUndealt && !view.isSkyHidden && !view.isBetweenTurns
  const players = view.players.map((_, i): TablePlayer => {
    const seat = (view.you + 1 + i) % count
    const { name, score, wins, constellations, played, active, gains } = view.players[seat]
    return {
      seat, name, score,
      wins,
      goal: view.settings.wins,
      won: constellations.map(skyCard),
      rituals: active.map((each) => inPlay(seat, each)),
      gains: gains.map(({ ritual, sky, points }) => (ritual === undefined ? { key: sky, name: skyCard(sky).name, points } : { key: `${ritual}`, name: ritualName(ritual), ritual: ritualCard(ritual), points })),
      burdens: burdenInfo(view.players[seat]),
      trouble: burdenLines(view.players[seat]),
      color: colorOf(seat),
      person: personAt(seat),
      away: awayAt(seat),
      hands: played.map((hand, index) => tableHand(view, seat, index, hand)),
      isYou: seat === view.you,
      isTurn: !isOver && ((view.phase === 'rituals' || view.phase === 'themes') && !view.pending ? view.players[seat].isChoosing : (view.pending?.seat ?? view.turn) === seat),
      cardsShown: isLive && view.turn === seat && seat !== view.you ? view.players[seat].cardsInHand : null,
      isWinner: isOver && (view.phase === 'gameOver' ? view.champions : view.winners).includes(seat),
      isOut: !view.inRound.includes(seat),
    }
  })
  const you = yourself(view)
  const yourTurn = playing && view.turn === view.you && !view.pending
  const ready = yourTurn && !busy
  const plan = planFor(seen, selection)
  const cards = pickedCards(seen, selection)
  const { all, playing: playingHand, isUnseen } = possibleHands(seen, selection)
  const isTarotOnly = plan.alone !== null || plan.aimed !== null
  const noTarots = constellation(view.constellation).noTarots === true && !view.isSkyHidden
  const isPicked = (id: string) => selection.picked.includes(id)
  const works = worksOf(you.active)
  const hasSecondHand = playing && !view.watching && canPlayMore(view)
  const targets = ready ? powerTargets(seen, selection) : null
  const hand = handInOrder(order, [
    ...view.hand.map((card): TableData['hand'][number] => ({
      ...face(card), picked: isPicked(keyOf(card)), look: lookOf(card, you, true),
      chip: view.isSkyHidden || isBlind(card) ? 0 : changeInHand(card, view.constellation, works, view.roll),
    })),
    ...view.tarots.map((id): TableData['hand'][number] => ({ ...tarotFace(id), id, picked: isPicked(id), special: true, isMuted: noTarots, ...usesOf(view, id) })),
  ])
  // Cards you only see coming lie after your own.
  const coming = view.nextCards.map(face).filter(({ id }) => !hand.some((card) => card.id === id))
  const after = hand.findLastIndex((card) => !card.special) + 1

  return {
    players,
    isWatching: view.watching === true,
    turn: isLive ? { seat: view.turn, color: colorOf(view.turn), isYours: view.turn === view.you } : null,
    round: roundName(view),
    sky: view.isSkyHidden ? null : skyCard(view.constellation),
    skyNumber: constellation(view.constellation).rolls ? view.roll : null,
    message: view.note ?? (stillChoosing(view).length > 0 ? waitingFor(view, stillChoosing(view)) : message(view)),
    ending: ending(view),
    spoken: spoken(view),
    newest: newestHand(view),
    hand: [...hand.slice(0, after), ...coming.map((card): FanCard => ({ ...card, name: `Next: ${card.name}`, picked: false, isComing: true })), ...hand.slice(after)],
    drawCount: you.cardsToDraw,
    discards: view.discards.map(face),
    log: logLines(view),
    choices: !playing || isTarotOnly ? [] : all.map((hand) => ({ id: hand.hand, name: hand.name, isChosen: hand === playingHand })),
    prompt: prompt(view, plan, cards.length, isUnseen, busy, isLive),
    aiming: aiming(view, plan, targets, selection.on ?? null, ready, busy),
    powers: ready ? powersFor(seen, selection).map(({ by, uses }) => ({ id: by, isOn: by === selection.power, ...(typeof by === 'number' ? { name: ritualName(by), ritual: ritualCard(by), ...givenBy(seen, by, uses[0]) } : isSky(by) ? { name: skyCard(by).name } : { name: SWAP_BACK, theme: tarotCard(by).themed!.theme }) })) : [],
    faceDown: ready && canHide(seen) && (playingHand || isUnseen) && plan.along.length === 0 ? selection.faceDown === true : null,
    rituals: view.rituals.map(ritualCard),
    aimable: ready && !noTarots ? view.tarots.filter((id) => TAROTS[tarotOf(id)].play !== 'alone') : [],
    banners: view.phase === 'themes' && view.themes === null && !view.watching ? { themes: THEME_TEXTS, chosen: themes } : null,
    altar: altar(view, seen, closed),
    places: placesFor(view),
    timer: view.settings.timer > 0 ? { seconds: view.settings.timer, turn: view.watching ? null : timeFor(view) } : null,
    circle: circle(view),
    choice: choice(view),
    handsLeft: { left: you.handsLeft, of: handsOf(view) },
    discardsLeft: { left: you.discardsLeft, of: view.discardsPerRound },
    canPlay: ready && !plan.problem && (plan.alone !== null || (!plan.aimed && (all.length > 0 || isUnseen))),
    // With nothing left to hold, discarding nothing is the only way on.
    hasSecondHand,
    canDiscard: hasSecondHand ? ready : ready && !isTarotOnly && plan.along.length === 0 && (view.hand.length === 0 || (cards.length > 0 && you.discardsLeft > 0)),
    isBusy: busy,
  }
}

/** How many Rituals you can have in play. More than the round allows only happens from the Test panel. */
export const placesFor = (view: Pick<TarokerView, 'you' | 'players' | 'round' | 'settings'>) => Math.max(hasAltar(view.settings) ? placesIn(view) : 0, yourself(view).active.length)

const isChoosingTime = ({ phase, pending, isUndealt, isSkyHidden }: TarokerScene) => phase === 'rituals' && !pending && !isUndealt && !isSkyHidden
/** Whether the altar is up: you are choosing your Rituals, or what you chose is coming into play. */
export const isAtAltar = (view: TarokerScene) => isChoosingTime(view) && !view.isAltarDown && (yourself(view).isChoosing || view.entering !== undefined)
/** You are ready or only watch, and these players are still choosing. */
export const stillChoosing = (view: TarokerScene): number[] =>
  isChoosingTime(view) && !isAtAltar(view) && !yourself(view).isChoosing ? view.players.flatMap(({ isChoosing }, seat) => (isChoosing ? [seat] : [])) : []

function altar(view: TarokerScene, seen: TarokerView, closed: RitualId[]): AltarData | null {
  if (!isAtAltar(view)) return null
  const open = openPlaces(placesFor(view))
  const { you, entering = [] } = view
  const placed = onAltar(view.altar)
  const old = view.players[you].active.filter(({ id }) => !entering.includes(id))
  const places: AltarData['places'] = [
    ...old.map((each) => ({ ritual: ritualCard(each.id), small: [each.with?.id ?? [], wrapsOf(each)].flat().map(ritualCard), isOld: true, at: -1 })),
    ...view.altar.map((each, at) =>
      entering.includes(each.id)
        ? null
        : { ritual: ritualCard(each.id), small: [each.with ?? [], wrapsOf(each), each.via ?? []].flat().map(ritualCard), isOld: false, at },
    ),
  ]
  return {
    held: view.rituals.map((id) => ({
      ritual: ritualCard(id),
      isPlaced: placed.includes(id),
      isClosed: closed.includes(id),
      refusal: placed.includes(id) ? null : altarRefusal(seen, id),
      worker: ritualWorker(id),
      partners: placed.includes(id) ? null : (partnersOf(seen, id)?.map(ritualCard) ?? null),
    })),
    places: Array.from({ length: ALTAR_PLACES }, (_, i) => (open.includes(i) ? (places[open.indexOf(i)] ?? null) : 'locked')),
    isOver: view.entering !== undefined,
  }
}

function circle(view: TarokerScene): CircleData | null {
  const waiting = stillChoosing(view)
  if (!view.isAtCircle && waiting.length === 0) return null
  const { players, you, inRound } = view
  const seats = players.map((_, i) => (you + 1 + i) % players.length).filter((seat) => inRound.includes(seat))
  return {
    label: waiting.length > 0 ? waitingFor(view, waiting) : 'What everyone picked',
    isShowing: view.picker !== undefined,
    seats: seats.map((seat) => ({
      seat,
      name: players[seat].name,
      color: colorOf(seat),
      person: personAt(seat),
      isYou: seat === you,
      isReady: !players[seat].isChoosing,
      isPicker: view.picker === seat,
      rituals: players[seat].active.map((each) => inPlay(seat, each)),
    })),
  }
}

/** What a Ritual gives for these cards, in the words of its button. */
function givenBy(view: TarokerView, ritual: RitualId, use: PowerUse) {
  const { hands = 0, discards = 0 } = RITUALS[ritual].gives?.(view, use) ?? {}
  const gives = [hands > 0 && `+${plural(hands, 'hand')}`, discards > 0 && `+${plural(discards, 'discard')}`].filter(Boolean).join(', ')
  return gives && { gives }
}

/** How many hands your round has. With two in a turn there are more, and one turn fewer. */
function handsOf(view: TarokerScene): number {
  const { handsPerRound } = view
  const you = yourself(view)
  const each = view.watching ? 1 : handsPerTurn(view.players[view.you])
  // The Constellation or a Ritual can give more on the way.
  return Math.max(you.handsLeft, handsPerRound > 1 ? handsPerRound * each - (each > 1 ? each : 0) : handsPerRound)
}

function aiming(view: TarokerScene, plan: Plan, power: ReturnType<typeof powerTargets>, on: string | null, ready: boolean, busy: boolean): TableData['aiming'] {
  const { pending, you } = view
  if (pending) {
    const answers = busy || pending.type !== 'pick' ? null : pointing(view)
    if (!answers || pending.type !== 'pick') return null
    const asks = pending.tarot
      ? { from: '', worker: { tarot: tarotFace(pending.tarot).item, name: tarotName(pending.tarot), wants: tarotWants(pending) } }
      : { from: pending.ritual === undefined ? '' : ritualKey(you, pending.ritual), worker: pending.ritual === undefined ? skyWorker(pending) : ritualWorker(pending.ritual, WANTS_PLAYER) }
    return { by: 'ritual', targets: [...answers.keys()], ...asks }
  }
  if (power) {
    const targets = [...power.uses.keys()]
    const { by } = power
    const card = on ?? [...power.uses.values()][0]?.[0].cards[0]
    if (isSky(by)) return { by: 'ritual', from: card, targets, worker: { sky: skyCard(by), name: skyCard(by).name, wants: 'Choose the hand that loses its value' } }
    if (typeof by !== 'number') return { by: 'ritual', from: card, targets, worker: { tarot: tarotFace(by).item, name: tarotName(by), wants: 'Choose the card to swap it for' } }
    const isYours = targets.every((key) => key.startsWith(`${you}-`))
    return { by: 'ritual', from: card ?? ritualKey(you, by), targets, worker: ritualWorker(by, on ? nextWantOf(by) : wantsOf(by, isYours)) }
  }
  if (!ready || !plan.aimed) return null
  return { by: 'tarot', from: plan.aimed.tarot, targets: [...plan.aimed.hands.map(({ seat, hand }) => handKey(seat, hand)), ...plan.aimed.players.map(seatKey)] }
}

/** The hand played or changed last. While one is being scored, that is the one. */
function newestHand(view: TarokerScene): string {
  if (view.hidden) return view.hidden
  const at = view.log.length - 1
  for (const [seat, { played }] of view.players.entries()) {
    const index = played.findIndex(({ tarots }) => tarots.some((tarot) => tarot.at === at))
    if (index >= 0) return handKey(seat, index)
  }
  const last = thisRound(view).findLast((entry) => entry.type === 'play')
  return last ? handKey(last.seat, view.players[last.seat].played.length - 1) : ''
}

/** What the Constellation did at the end of the round, in a few words. */
function skySaid(view: TarokerScene): string {
  const { nobodyWins, victories = 1 } = constellation(view.constellation)
  const sky = skyCard(view.constellation).name
  const at = view.log.findLastIndex(({ type }) => type === 'roundEnd')
  const lost = view.log.slice(at + 1).filter((entry) => entry.type === 'sky' && entry.did === 'took' && entry.wins !== undefined)
  if (lost.length > 0) return `${sky} takes a victory from ${listed(lost.map((entry) => ('seat' in entry ? (entry.seat === view.you ? 'you' : view.players[entry.seat].name) : '')))}`
  if (view.tiebreak > 0) return ''
  return nobodyWins ? `Nobody can win under ${sky}` : victories > 1 && view.winners.length > 0 ? `${sky} counts as ${victories} victories` : ''
}

function ending(view: TarokerScene): EndingInfo | null {
  const { phase, champions, you, players, tiebreak, settings } = view
  const goal = settings.wins
  if (phase !== 'roundEnd' && phase !== 'gameOver') return null
  const isGame = phase === 'gameOver'
  const more = [isGame && champions.length === 0 ? '' : skySaid(view), view.tiebreakNext ? 'One more hand each to decide the game' : ''].filter(Boolean).join('. ')
  const last = view.log.findLast((entry) => entry.type === 'roundEnd')
  // A tiebreak that ends in another tie has no winner yet.
  const alone = view.watching && { goesOn: true as const }
  if (!isGame && tiebreak > 0) return { won: null, isGame, note: more, ...alone }
  const seats = isGame ? champions : view.winners
  if (seats.length === 0) return { won: null, isGame, note: more, ...alone, ...(isGame && { isNobody: true as const }) }
  const nameOf = (seat: number) => players[seat].name
  const winners = seats.map((seat) => ({
    seat, name: nameOf(seat), color: colorOf(seat), person: personAt(seat), score: players[seat].score, stars: Math.min(goal, players[seat].wins),
    // A tiebreak decides the game, and gives no star. After the last round, whoever is ahead may not have won it.
    fresh: last?.type === 'roundEnd' ? Math.max(0, last.given[seat]) : 0,
  }))
  const shown = { isGame, winners, goal, ...alone, ...(isGame && { champions: seats.map((seat) => personAt(seat).character) }) }
  if (!seats.includes(you)) return { won: false, note: more, who: listed(seats.map(nameOf)), ...shown }
  const shared = seats.length > 1 && `Shared with ${listed(seats.filter((seat) => seat !== you).map(nameOf))}`
  return { won: true, note: [shared, more].filter(Boolean).join('. '), ...shown }
}

/** Another player's hand that lies face down: as many card backs as it has cards. */
const hiddenCards = (size: number): NamedCard[] => Array.from({ length: size }, (_, i) => ({ id: `back-${i}`, item: { kind: 'back', id: 'back', of: 'playing' }, name: 'Face down' }))

/** Under Crux Ascended a Tarot comes back a few times, so its player has to see how often they can still use it. */
function usesOf(view: TarokerScene, held: HeldTarot): { uses?: number; name?: string } {
  if (view.isSkyHidden || isFool(held) || typeof constellation(view.constellation).tarotsBack !== 'number') return {}
  const uses = returnsLeft(view, held) + 1
  return { uses, name: `${tarotName(held)}, ${uses === 1 ? 'one use' : `${uses} uses`} left this round` }
}

function tableHand(view: TarokerScene, seat: number, index: number, hand: PlayedHand): TableHand {
  const id = handKey(seat, index)
  const isTheirs = hand.faceDown === true && hand.cards.length === 0 && seat !== view.you
  const asPlayed = thisRound(view).filter((entry) => entry.type === 'play' && entry.seat === seat)[index]
  return {
    id,
    isHidden: view.hidden === id,
    faceDown: isTheirs ? 'theirs' : hand.faceDown && view.phase === 'playing' ? 'yours' : null,
    name: hand.name,
    score: hand.total,
    mood: asPlayed?.type === 'play' ? hand.total - asPlayed.hand.total : 0,
    cards: isTheirs ? hiddenCards(hand.size) : hand.cards.map(({ card, as }) => ({ ...face(card), look: lookOf(card, view.players[seat], false), ...(as && { name: card.stand ? STAND_IN : jokerName(as) }) })),
    extras: [
      // Two of the same can be played together, with Tome of Secrets. So each also gets a number.
      ...hand.tarots.map(({ tarot, at, by }, i) => ({ ...tarotFace(tarot, by), id: `${tarot}-${at}-${hand.tarots.slice(0, i).filter((other) => other.tarot === tarot && other.at === at).length}` })),
      // Whoever burned a card may have had the same one as the hand it lies under.
      ...hand.tarots.flatMap(({ tarot, at, cards }) => cards.map((card) => {
        const isBuilt = tarot === 'corrupted-tower'
        return { ...face(card), id: `${at}-${keyOf(card)}`, name: `${cardName(asItem(card as PlayingCard))}, ${isBuilt ? 'in a second hand' : 'burned'}`, isUnder: isBuilt ? ('built' as const) : ('burned' as const) }
      })),
    ],
    lines: scoreLines(hand),
    total: `${hand.total}`,
  }
}

/**
 * A hand's score, line by line: each card with what changed it, each Tarot with its text and what it did to the
 * whole hand, then the Constellation and the bonus.
 */
export function scoreLines(hand: HandScore & Partial<Pick<PlayedHand, 'tarots'>>): ScoreLine[] {
  const effects = hand.steps.flatMap((step) => (step.type === 'effect' ? [step] : []))
  const bases = hand.steps.flatMap((step) => (step.type === 'card' ? [step.points] : []))
  const whole = effects.filter((effect) => effect.hand)
  const tarots = (hand.tarots ?? []).map(({ tarot }, i): ScoreLine => {
    // Two players can put the same Tarot on one hand. Each takes its own step.
    const step = whole.findIndex(({ by }) => by.id === tarot)
    const change = step < 0 ? 0 : stepPoints(whole.splice(step, 1)[0])
    return { label: tarotName(tarot), detail: tarotCard(tarot).short, points: change ? signed(change) : '', card: hand.cards.length + i }
  })
  return [
    ...hand.cards.map(({ card, as }, i) => {
      const changes = effects.filter(({ cards }) => cards[i])
      return {
        label: card.stand ? STAND_IN : as ? jokerName(as) : cardName(asItem(card)),
        detail: changes.length > 0 ? [bases[i], ...changes.map(({ by, cards }) => `${signed(cards[i])} ${sourceName(by)}`)].join(' ') : '',
        points: `${changes.reduce((sum, { cards }) => sum + cards[i], bases[i])}`,
        card: i,
      }
    }),
    ...tarots,
    ...whole.map((effect) => ({ label: sourceName(effect.by), detail: '', points: signed(effect.hand), card: null })),
    ...hand.steps.flatMap((step) => (step.type === 'bonus' ? [{ label: `${hand.name} bonus`, detail: '', points: signed(step.points), card: null }] : [])),
  ]
}

function prompt(view: TarokerScene, plan: Plan, cards: number, isUnseen: boolean, busy: boolean, isLive: boolean): TableData['prompt'] {
  const yourTurn = view.turn === view.you
  const say = (text: string, note = '', isDim = true) => ({ text, note, isDim })
  if (view.phase !== 'playing') return say('')
  const tarot = plan.alone ?? plan.aimed?.tarot
  if (tarot) return say(tarotName(tarot), yourTurn && !busy ? (plan.problem ?? '') : '', false)
  const along = plan.along.length > 0 ? `with ${plan.along.map(tarotName).join(', ')}` : ''
  const note = plan.problem && yourTurn && !busy && cards > 0 ? plan.problem : along
  // Nobody can say what these will be.
  if (isUnseen) return say('?', note || 'You cannot see every card', false)
  if (cards > 0 || along) return say('Not a hand', note)
  if (!isLive) return say('')
  const whose = (hint = '') => ({ ...say(yourTurn ? 'Your turn' : `${ownerOf(view.players[view.turn].name)} turn`, hint, false), color: colorOf(view.turn) })
  if (!yourTurn || busy || view.pending) return whose()
  if (view.hand.length === 0) return whose('No cards left. Discard to pass')
  if (view.soFar.helped) return whose('No hand to play. Discard for a play turn')
  if (canPlayMore(view)) return whose(view.soFar.chain ? 'Another kind of hand' : 'Second hand')
  return whose()
}
