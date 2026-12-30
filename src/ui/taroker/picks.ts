import { isJoker } from '../../engine/cards'
import { isBlind, isFace, keyOf, unseen, type TableCard } from '../../games/taroker/cards'
import { constellation } from '../../games/taroker/constellations'
import { longest, type HandId } from '../../games/taroker/hands'
import { having, worksOf } from '../../games/taroker/rituals'
import type { PowerUse } from '../../games/taroker/rituals/effect'
import { powersNow } from '../../games/taroker/rules'
import { CONSTELLATION_IDS, type ConstellationId } from '../../games/taroker/constellations'
import { handsFrom, legalHands, readingOf, type HandScore } from '../../games/taroker/scoring'
import { tarotOf, type HeldTarot, type RitualId, type TarotId } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import { cannotAim, cannotJoin, noTarotsNow, settingNow, tarotRefusal, type Aim, type TarokerView } from '../../games/taroker/view'
import { yourself } from './sight'
import { handKey, spotKey } from './spots'

/*
 * What you have picked in your fan and what it can do. The rules decide what is allowed. This only knows which
 * things go together: Tarots that join a hand can be picked with cards, the others stand alone.
 */

/** What gives you a card power: a Ritual by its number, or a Tarot by its name. */
export type PowerId = RitualId | TarotId | ConstellationId
export const isSky = (by: PowerId): by is ConstellationId => CONSTELLATION_IDS.includes(by as ConstellationId)

/** What you have done at the table that is not a move yet. */
export interface Selection {
  /** Cards by their key, and Tarots by the name you hold them under, in the order you picked them. */
  picked: string[]
  /** The hand you chose, if it is not simply the best one. */
  chosen: HandId | null
  /** A Tarot being dragged out over the table. */
  held?: HeldTarot | null
  /** The card power being aimed, and what it was already pointed at when it needs two things. */
  power?: PowerId | null
  on?: string | null
  /** The hand is to be played face down. */
  faceDown?: boolean
}
export const NOTHING: Selection = { picked: [], chosen: null, held: null, power: null, on: null, faceDown: false }

export const isTarot = (id: string): id is HeldTarot => tarotOf(id as HeldTarot) in TAROTS
const rulesOf = (tarot: HeldTarot) => TAROTS[tarotOf(tarot)]
/** The ones you cannot see are among them, without anything to say about them. */
export const pickedCards = (view: TarokerView, { picked }: Selection): TableCard[] => [
  ...view.hand.filter((card) => picked.includes(keyOf(card))),
  ...view.blind.flatMap(({ key }) => (picked.includes(key) ? [unseen(key)] : [])),
]
const pickedTarots = (view: TarokerView, { picked }: Selection): HeldTarot[] => picked.filter(isTarot).filter((id) => view.tarots.includes(id))

const joins = (id: string) => !isTarot(id) || rulesOf(id).play === 'on-or-with'

/** What is picked once `id` is clicked, or null if it cannot be picked. */
export function pickNext(view: TarokerView, { picked }: Selection, id: string): string[] | null {
  if (picked.includes(id)) return picked.filter((other) => other !== id)
  if (isTarot(id) && constellation(view.constellation).noTarots) return null
  const faces = view.hand.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)
  const goTogether = (other: string) => {
    if (joins(id) && joins(other)) return true
    // The Devil stays picked together with the face cards he burns.
    const [tarot, card] = isTarot(id) ? [id, other] : [other, id]
    return isTarot(tarot) && rulesOf(tarot).burnsFaces === true && faces.includes(card)
  }
  return [...picked.filter(goTogether), id]
}

/**
 * The hands the picked cards can make, best first, and the one that will be played. With a card you cannot see among
 * them there is no saying what they make. They can still be played, as long as there are not too many.
 */
export function possibleHands(view: TarokerView, selection: Selection): { all: HandScore[]; playing: HandScore | undefined; isUnseen: boolean } {
  const cards = pickedCards(view, selection)
  if (cards.length === 0) return { all: [], playing: undefined, isUnseen: false }
  const setting = settingNow(view)
  if (cards.some(isBlind)) return { all: [], playing: undefined, isUnseen: cards.length <= longest(readingOf(setting.works!, setting.empress, view.constellation)) }
  const all = handsFrom(cards, view.constellation, setting)
  return { all, playing: all.find(({ hand }) => hand === selection.chosen) ?? all[0], isUnseen: false }
}

/** The best of each kind of hand you could play right now, from all the cards you can see. */
export function heldHands(view: TarokerView): Map<HandId, HandScore> {
  const best = new Map<HandId, HandScore>()
  if (view.hand.length === 0) return best
  const setting = settingNow(view)
  for (const { cards } of legalHands(view.hand, view.constellation, setting)) {
    // With a Joker the same cards can make more than one kind.
    for (const hand of handsFrom(cards.map(({ card }) => card), view.constellation, setting)) if (hand.total > (best.get(hand.hand)?.total ?? -Infinity)) best.set(hand.hand, hand)
  }
  return best
}

/** Where a Tarot can go: hands on the table by seat and place, or players by seat. */
export interface Targets {
  tarot: HeldTarot
  hands: { seat: number; hand: number }[]
  players: number[]
}

/** What the picked things add up to. */
export interface Plan {
  /** Tarots that go along with the hand being played, in the order picked. */
  along: HeldTarot[]
  /** A Tarot to be played by itself. */
  alone: HeldTarot | null
  /** A Tarot to be aimed, and where it can go. */
  aimed: Targets | null
  /** Why what is picked cannot be played, if the rules say so. */
  problem: string | null
}

export function planFor(view: TarokerView, selection: Selection): Plan {
  const tarots = pickedTarots(view, selection)
  const cards = pickedCards(view, selection)
  const none: Plan = { along: [], alone: null, aimed: null, problem: null }
  const alone = tarots.find((id) => rulesOf(id).play === 'alone')
  if (alone && !selection.held) return { ...none, alone, problem: tarotRefusal(view, alone) }
  // One that could also join a hand is only aimed while no cards are picked with it. The last one picked goes first.
  const aimed = selection.held ?? tarots.findLast((id) => !joins(id) || cards.length === 0)
  if (aimed) {
    const targets = targetsOf(view, aimed, selection)
    const isNowhere = targets.hands.length + targets.players.length === 0
    return { ...none, aimed: targets, problem: noTarotsNow(view) ?? devilProblem(view, aimed, selection) ?? (isNowhere ? nowhere(view, aimed) : null) }
  }
  const { playing, isUnseen } = possibleHands(view, selection)
  const wrong = playing || isUnseen ? tarots.flatMap((id) => cannotJoin(view, tarotOf(id), cards.map(keyOf), playing ? { hand: playing.hand, cards } : null) ?? [])[0] : undefined
  const isHigh = wrong !== undefined && tarots.some((id) => rulesOf(id).highCardOnly)
  return { ...none, along: tarots, problem: isHigh ? 'Only with a High Card' : (wrong ?? (tarots.length > 0 ? noTarotsNow(view) : null)) }
}
/** Why there is no hand that a Tarot can go on. One for your own hands says what is wrong with those. */
function nowhere(view: TarokerView, tarot: HeldTarot): string {
  const { highCardOnly, mine } = rulesOf(tarot)
  if (highCardOnly) return 'No High Card to put it on'
  const reasons = view.players.flatMap(({ played }, seat) => played.flatMap(({ faceDown }, hand) => (faceDown || (mine && seat !== view.you) ? [] : (cannotAim(view, tarotOf(tarot), { on: { seat, hand } }) ?? []))))
  return reasons[0] ?? 'Nothing to put it on yet'
}

/** The face cards picked to burn with The Devil. */
export const toBurn = (view: TarokerView, tarot: HeldTarot, selection: Selection): string[] =>
  rulesOf(tarot).burnsFaces ? pickedCards(view, selection).filter((card) => !isJoker(card) && isFace(card)).map(keyOf) : []
const devilProblem = (view: TarokerView, tarot: HeldTarot, selection: Selection) =>
  rulesOf(tarot).burnsFaces && toBurn(view, tarot, selection).length === 0 ? 'Pick face cards to burn with it' : null

function targetsOf(view: TarokerView, tarot: HeldTarot, selection: Selection): Targets {
  const targets: Targets = { tarot, hands: [], players: [] }
  if (noTarotsNow(view) || devilProblem(view, tarot, selection)) return targets
  const isOpen = (aim: Aim) => cannotAim(view, tarotOf(tarot), aim) === null
  view.players.forEach(({ played }, seat) => {
    if (isOpen({ at: seat })) targets.players.push(seat)
    played.forEach((_, hand) => {
      if (isOpen({ on: { seat, hand } })) targets.hands.push({ seat, hand })
    })
  })
  return targets
}

/** Whether hands can be played face down. */
export const canHide = (view: TarokerView) => having(worksOf(yourself(view).active), 'faceDown').length > 0

// ---------- Card powers ----------

/** What the picked cards can do because of your Rituals, and of Tarots on the table. Some need no card at all. */
export function powersFor(view: TarokerView, selection: Selection): { by: PowerId; uses: PowerUse[] }[] {
  if (pickedTarots(view, selection).length > 0) return []
  const keys = pickedCards(view, selection).map(keyOf)
  return powersNow(view).flatMap(({ ritual, tarot, sky, uses }) => {
    const fitting = uses.filter(({ cards }) => cards.length === 0 || (cards.length === keys.length && cards.every((key) => keys.includes(key))))
    return fitting.length > 0 ? [{ by: (ritual ?? tarot ?? sky)!, uses: fitting }] : []
  })
}
/** Where a power can be used, once its button has been pressed. One that also needs one of your own hands asks for that second. */
export function powerTargets(view: TarokerView, selection: Selection): { by: PowerId; uses: Map<string, PowerUse[]> } | null {
  const power = powersFor(view, selection).find(({ by }) => by === selection.power)
  if (!power) return null
  const uses = new Map<string, PowerUse[]>()
  for (const use of power.uses) {
    const on = spotKey(use.on!)
    if (selection.on && on !== selection.on) continue
    const key = selection.on ? handKey(view.you, use.to!) : on
    uses.set(key, [...(uses.get(key) ?? []), use])
  }
  return { by: power.by, uses }
}
