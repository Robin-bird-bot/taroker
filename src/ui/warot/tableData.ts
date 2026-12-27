import type { Target } from '../../games/warot/abilities'
import type { WarotAction, WarotView } from '../../games/warot/rules'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { FanCard } from '../table/Fan'
import { inOrder } from '../table/order'
import type { LogLine } from '../table/Panel'
import type { EndingInfo } from '../table/Ending'
import type { Screen } from '../table/screen'
import { COLORS, endReason, fightText, logLines } from './words'

/*
 * Everything a Warot table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`, then name it in the
 * import at the top of `WarotGame.tsx`.
 */

/** What is on the table right now. While something is played out it is a step behind the game, with its own words. */
export type WarotScene = WarotView & { say?: string }

export type Side = 'you' | 'them'
/** A lane's place, counted from the left. */
export type Lane = number

export interface TableLane {
  side: Side
  lane: Lane
  /** Null when the lane is empty. A card you may not see is a card back. */
  card: { item: AnyCard; name: string } | null
  /** Being shown right now, before it turns back over. */
  isUp: boolean
  isPicked: boolean
  /** Can be clicked for what is picked: a card to hit, or a lane to put a card in. */
  isTarget: boolean
  /** What the picked card can do, as buttons on the card. `reason` says why one cannot be used right now. */
  uses: { id: string; name: string; text: string; reason: string | null }[]
}

export interface TablePlayer {
  name: string
  color: string
  isTurn: boolean
  cardsInHand: number
  cardsInDeck: number
  /** Lost for good, newest last. Everyone can see them. */
  lost: { item: AnyCard; name: string }[]
}

export interface Message {
  text: string
  /** Buttons that answer something the game is waiting for. */
  answers: { id: string; label: string; isDanger?: boolean }[]
  /** Time to look at cards: a bar that runs down in this many milliseconds, and then gives the first answer. */
  timer: number | null
}

export interface TableData {
  lanes: TableLane[]
  players: Record<Side, TablePlayer>
  hand: FanCard[]
  message: Message
  /** Set once a round or the game is over. */
  ending: EndingInfo | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  log: LogLine[]
  canDraw: boolean
  /** A card from your hand can go on the table right now. */
  canPlace: boolean
  /** Your cards in play can attack or be used right now. */
  canAttack: boolean
}

export type PanelName = 'menu' | 'log' | 'yourLost' | 'theirLost'

export interface TableActions {
  /** Picks a card in your hand, or puts it back. While opening cards are placed, it goes to the first empty lane. */
  pick: (id: string) => void
  /** Keeps your cards in a new order. Not a move in the game. */
  arrange: (ids: string[]) => void
  /** A card from your hand is being held over the table, so the lanes it can go in light up. */
  hold: (id: string | null) => void
  tapLane: (side: Side, lane: Lane) => void
  /** Picks one of your cards in play to drag from. */
  lift: (lane: Lane | null) => void
  place: (id: string, lane: Lane) => void
  attack: (lane: Lane, target: Lane) => void
  use: (ability: string) => void
  draw: () => void
  /** Answers the message in the middle. */
  answer: (id: string) => void
  /** On from the end of a round or a game. */
  next: () => void
  openPanel: (panel: PanelName) => void
}

export interface TableProps {
  data: TableData
  actions: TableActions
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
  screen: Screen
}

/** What you have done at the table that is not a move yet. */
export interface Selection {
  /** A card in your hand. */
  hand: string | null
  /** One of your cards in play. */
  lane: Lane | null
  /** A card from your hand that is being dragged over the table. */
  held: string | null
  /** An ability that still needs something picked, and what has been picked so far. */
  using: { ability: string; targets: Target[] } | null
}
export const NOTHING: Selection = { hand: null, lane: null, held: null, using: null }

/** Time to look at the cards a Joker shows. This is reading time, so no setting changes it. */
export const LOOK_TIME = 6000

const BACK: AnyCard = { kind: 'back', id: 'back', of: 'playing' }

type Use = Extract<WarotAction, { type: 'useAbility' }>
/** Every way the picked card can still be used, given what has been picked for it so far. */
export const usesLeft = (view: WarotView, { lane, using }: Selection): Use[] =>
  view.actions.filter(
    (action): action is Use =>
      action.type === 'useAbility' &&
      action.lane === lane &&
      action.ability === using?.ability &&
      using.targets.every((target, i) => JSON.stringify(target) === JSON.stringify(action.targets[i])),
  )

/** What can be picked next for the ability being used. */
export const nextTargets = (view: WarotView, selection: Selection): Target[] =>
  selection.using ? usesLeft(view, selection).flatMap(({ targets }) => targets[selection.using!.targets.length] ?? []) : []

/** Whether a lane can be clicked for what is picked. */
function isTarget(view: WarotView, selection: Selection, side: Side, lane: Lane): boolean {
  const { hand, held, lane: from, using } = selection
  if (using) {
    const kinds = side === 'them' ? ['theirs'] : ['mine', 'emptyLane']
    return nextTargets(view, selection).some((target) => kinds.includes(target.kind) && 'lane' in target && target.lane === lane)
  }
  const card = held ?? hand
  return view.actions.some((action) =>
    side === 'you'
      ? action.type === 'play' && action.card === card && action.lane === lane
      : action.type === 'attack' && action.lane === from && action.target === lane,
  )
}

/** `busy` is true while something is being shown and nothing can be done yet. */
export function tableData(view: WarotScene, selection: Selection, order: string[], busy: boolean): TableData {
  const { you, pending } = view
  const them = 1 - you
  const now = busy ? { ...view, actions: [] } : view
  const shown = pending && 'shown' in pending ? pending.shown : []

  const lanes = ([['them', them], ['you', you]] as const).flatMap(([side, seat]) =>
    view.players[seat].lanes.map((held, lane): TableLane => {
      // A destroyed card stays in sight until everyone has seen the fight.
      const up = shown.find((card) => card.seat === seat && card.lane === lane)
      const face = up?.card ?? held?.card
      const item = face ? asItem(face) : BACK
      const isPicked = side === 'you' && selection.lane === lane
      return {
        side,
        lane,
        card: held || up ? { item, name: face ? cardName(item) : 'Face-down card' } : null,
        isUp: !!up,
        isPicked,
        isTarget: isTarget(now, selection, side, lane),
        uses: isPicked && !busy && !selection.using ? view.abilities[lane] : [],
      }
    }),
  )
  const player = (seat: number): TablePlayer => {
    const { name, cardsInHand, cardsInDeck, lost } = view.players[seat]
    const faces = lost.map((card) => ({ item: asItem(card), name: cardName(asItem(card)) }))
    return { name, color: COLORS[seat], isTurn: view.phase === 'playing' && view.turn === seat, cardsInHand, cardsInDeck, lost: faces }
  }
  const picked = selection.held ?? selection.hand

  return {
    lanes,
    players: { you: player(you), them: player(them) },
    hand: inOrder(
      order,
      view.hand.map(({ key, card }) => ({ id: key, item: asItem(card), name: cardName(asItem(card)), picked: picked === key && selection.held === null })),
    ),
    message: message(view, selection, busy),
    ending: ending(view),
    spoken: spoken(view),
    log: logLines(view),
    canDraw: now.actions.some(({ type }) => type === 'draw'),
    canPlace: now.actions.some(({ type }) => type === 'play'),
    canAttack: now.actions.some(({ type }) => type === 'attack'),
  }
}

function ending(view: WarotView): EndingInfo | null {
  const { phase, winner, champion, you } = view
  if (phase !== 'roundEnd' && phase !== 'gameOver') return null
  const isGame = phase === 'gameOver'
  const best = isGame ? champion : winner
  return { won: best === null ? null : best === you, isGame, note: endReason(view) }
}

function message(view: WarotScene, selection: Selection, busy: boolean): Message {
  const { you, pending, phase, players, turn } = view
  const say = (text: string, more: Partial<Message> = {}): Message => ({ text, answers: [], timer: null, ...more })
  const rival = players[1 - you].name
  if (view.say !== undefined) return say(view.say)
  if (pending?.type === 'look') {
    if (pending.why === 'fight') return say(fightText(view))
    if (!pending.seats.includes(you)) return say(`${rival} is looking at your cards`)
    return busy ? say('') : say('', { answers: [{ id: 'seen', label: 'Okay' }], timer: LOOK_TIME })
  }
  if (pending?.type === 'tie') {
    if (pending.seat !== you) return say('A tie')
    return say('A tie', { answers: [{ id: 'stay', label: 'Both stay' }, { id: 'die', label: 'Both die', isDanger: true }] })
  }
  if (pending?.type === 'first') {
    if (pending.seat !== you) return say(`${rival} is choosing who goes first`)
    return say('Who goes first?', { answers: [{ id: 'you', label: 'You' }, { id: 'them', label: rival }] })
  }
  if (phase === 'placing') return say(`Round ${view.round}`)
  if (phase === 'roundEnd' || phase === 'gameOver') return say('')
  if (turn !== you) return say(`${rival} is thinking`)
  if (selection.using) return say(nextTargets(view, selection)[0]?.kind === 'hand' ? 'Pick a card in your hand' : 'Pick a card in play')
  const blocked = selection.lane !== null && view.abilities[selection.lane].find(({ reason }) => reason)?.reason
  if (blocked) return say(blocked)
  if (selection.hand && players[you].lanes.every(Boolean)) return say('Your lanes are full')
  return say('Your turn')
}

function spoken(view: WarotView): string {
  if (view.pending && view.pending.type !== 'first' && view.pending.type !== 'tie') return fightText(view)
  const last = logLines(view).at(-1)
  const said = last ? [last.who?.name, last.text].filter(Boolean).join(' ') : ''
  return view.phase === 'playing' ? `${said}. ${view.turn === view.you ? 'Your turn' : `${view.players[view.turn].name} is thinking`}` : said
}
