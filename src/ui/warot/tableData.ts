import type { PlayingCard } from '../../engine/cards'
import type { Target } from '../../games/warot/abilities'
import type { Held } from '../../games/warot/cards'
import type { Shown } from '../../games/warot/log'
import { perkOf, type Numbers } from '../../games/warot/numbers'
import type { WarotAction } from '../../games/warot/rules'
import type { Color, TarotId } from '../../games/warot/state'
import type { SeenCard, SeenPlayer, SeenStep, WarotView } from '../../games/warot/view'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { FanCard } from '../table/Fan'
import { inOrder } from '../table/order'
import type { EndingInfo } from '../table/Ending'
import type { Screen } from '../table/screen'
import { changeInfo, offerInfo, perkInfo, tarotInfo, tarotName, type ChangeInfo, type OfferInfo, type PerkInfo, type TarotInfo } from './info'
import { lookText, PLAIN, type CardLook } from './pieces/looks'
import { newest } from './logData'
import { COLORS, endReason, fightText, laneName, lastFight } from './words'

/*
 * Everything a Warot table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`, then name it in the
 * import at the top of `WarotGame.tsx`.
 */

/** What is on the table right now. While something is played out it is a step behind the game, with its own words. */
export type WarotScene = WarotView & {
  say?: string
  /** Shields as they are being given or broken, by seat and lane. */
  shields?: Record<string, number>
}

export type Side = 'you' | 'them'
/** A lane's place, counted from the left. `lost` is where Justice puts the card it sends. */
export type Lane = number
export type Spot = Lane | 'lost'

export interface TableCard {
  item: AnyCard
  name: string
  look: CardLook
  /** Everything that changes its numbers, or gave it a shield. */
  why: ChangeInfo[]
}
/** What a card or a Tarot can be used for. `reason` says why it cannot be right now. */
export interface UseInfo {
  id: string
  name: string
  text: string
  /** The mana it costs. */
  cost: Color[]
  reason: string | null
}

export interface TableLane {
  side: Side
  lane: Spot
  /** "Your left lane". */
  place: string
  /** Null when the lane is empty. A card you may not see is a card back. */
  card: TableCard | null
  /** Being shown right now, before it turns back over. */
  isUp: boolean
  isPicked: boolean
  /** Can be clicked for what is picked: a card to hit, or a lane to put a card in. */
  isTarget: boolean
  /** While opening cards are placed: the lane the next one goes to. */
  isNext: boolean
  /** The Tower struck this lane. */
  isStruck: boolean
  /** What the picked card can do, as buttons on the card. */
  uses: UseInfo[]
}

export interface TablePlayer {
  name: string
  color: string
  isTurn: boolean
  cardsInHand: number
  cardsInDeck: number
  /** Lost for good, newest last. Everyone can see them, apart from one that was Hidden. */
  lost: { item: AnyCard; name: string }[]
  lanes: number
  tarots: TarotInfo[]
  /** Perks that are not on a Tarot. */
  spare: PerkInfo[]
  mana: Color[]
}

export interface Message {
  text: string
  /** Buttons that answer something the game is waiting for. */
  answers: { id: string; label: string; isDanger?: boolean }[]
  /** Time to look at cards: a bar that runs down in this many milliseconds, and then gives the first answer. */
  timer: number | null
}

/** A perk on its way to a slot, with a question about it. */
export interface Attaching {
  perk: PerkInfo
  tarot: TarotId
  slot: number
  /** Which perk keeps this number, and what then happens to the other. */
  ask: { rank: string; old: PerkInfo; new: PerkInfo; ifOld: string; ifNew: string } | null
  destroys: PerkInfo | null
}
/** Something to do between rounds, on a screen of its own. */
export type StepInfo =
  | { type: 'pick'; title: string; options: OfferInfo[] }
  | { type: 'cards'; id: 'takeBack' | 'judge'; title: string; button: string; canSkip: boolean; cards: { id: string; item: AnyCard; name: string }[] }
  | { type: 'arrange'; attaching: Attaching | null; mustDelete: boolean }

export interface HandCard extends FanCard {
  card: TableCard
}

export interface TableData {
  lanes: TableLane[]
  /** The card Justice sends, in front of its player's lanes. */
  extra: TableLane | null
  players: Record<Side, TablePlayer>
  hand: HandCard[]
  /** Your Tarots that have a Use button. */
  uses: UseInfo[]
  message: Message
  step: StepInfo | null
  /** Set once a round or the game is over. */
  ending: EndingInfo | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  /** Something is being shown, so nothing can be done yet. */
  isBusy: boolean
  canDraw: boolean
  /** A card from your hand can go on the table right now. */
  canPlace: boolean
  /** Your cards in play can attack or be used right now. */
  canAttack: boolean
}

export type PanelName = 'menu' | 'log' | 'yourLost' | 'theirLost' | 'test'

export interface TableActions {
  /** Picks a card in your hand, or puts it back. While opening cards are placed, it goes to the next lane. */
  pick: (id: string) => void
  /** Puts a card in the leftmost free lane. False if it cannot. */
  quickPlace: (id: string) => boolean
  /** Keeps your cards in a new order. Not a move in the game. */
  arrange: (ids: string[]) => void
  /** A card from your hand is being held over the table, so the lanes it can go in light up. */
  hold: (id: string | null) => void
  tapLane: (side: Side, lane: Spot) => void
  /** Picks one of your cards in play to drag from. */
  lift: (lane: Lane | null) => void
  place: (id: string, lane: Lane) => void
  attack: (lane: Lane, target: Lane) => void
  use: (ability: string) => void
  /** Uses one of your Tarots. */
  useTarot: (id: string) => void
  draw: () => void
  /** Answers the message in the middle. */
  answer: (id: string) => void
  /** On from the end of a round or a game. */
  next: () => void
  openPanel: (panel: PanelName) => void
  /** Opens all of a player's Tarots and perks. */
  openTarots: (side: Side) => void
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
  /** The lane you want your next opening card in. */
  next: Lane | null
}
export const NOTHING: Selection = { hand: null, lane: null, held: null, using: null, next: null }

/** Time to look at the cards a Joker shows. This is reading time, so no setting changes it. */
export const LOOK_TIME = 6000

const BACK: AnyCard = { kind: 'back', id: 'back', of: 'playing' }
const COLOR_ORDER = ['red', 'blue', 'white'] as const
const orbs = (mana: Partial<Record<Color, number>>) => COLOR_ORDER.flatMap((color) => Array<Color>(mana[color] ?? 0).fill(color))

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

/** The side a Tarot is aimed at. */
const aimedSide = (view: WarotView): Side => (view.pending?.type === 'aim' && view.pending.tarot === 'justice' ? 'them' : 'you')
/** What a click on this lane or card does for the Tarot being used, if anything. */
export const aimAction = (view: WarotView, at: { side: Side; lane: Spot } | { card: string }) =>
  view.actions.find(
    (action) =>
      action.type === 'aim' && ('card' in at ? 'card' in action.at && action.at.card === at.card : 'lane' in action.at && action.at.lane === at.lane && at.side === aimedSide(view)),
  )

/** The lane the next opening card goes to: the one you chose, or the first that is free. */
export function nextLane(view: WarotView, selection: Selection): Lane | null {
  if (view.phase !== 'placing' || !view.actions.some(({ type }) => type === 'play')) return null
  const { lanes } = view.players[view.you]
  if (selection.next !== null && lanes[selection.next] === null) return selection.next
  const first = lanes.indexOf(null)
  return first < 0 ? null : first
}

/** Whether a lane can be clicked for what is picked. */
function isTarget(view: WarotView, selection: Selection, side: Side, lane: Lane): boolean {
  if (view.pending?.type === 'aim') return !!aimAction(view, { side, lane })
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

/** A card face up, with everything that lies over it. */
function faceUp(player: Pick<SeenPlayer, 'tarots'>, card: PlayingCard, numbers: Numbers | null, more: Partial<CardLook> = {}, shieldFrom?: SeenCard['shieldFrom']): TableCard {
  const item = asItem(card)
  const perk = perkOf(player, card)
  const isChanged = numbers !== null && (numbers.attack !== numbers.start || numbers.defense !== numbers.start)
  const look: CardLook = { ...PLAIN, film: perk && perkInfo(perk).suit, stats: isChanged ? numbers : null, ...more }
  const why = (numbers?.changes ?? []).map(changeInfo)
  // A perk that does not change the numbers right now is still worth reading about.
  for (const other of [perk, shieldFrom]) {
    if (other && !why.some((change) => change.perk?.key === other.key)) why.push({ perk: perkInfo(other), name: perkInfo(other).name, attack: 0, defense: 0 })
  }
  return { item, name: [cardName(item), lookText(look)].filter(Boolean).join(', '), look, why }
}
const faceDown = (look: Partial<CardLook> = {}): TableCard => {
  const full = { ...PLAIN, ...look }
  return { item: BACK, name: [look.isHidden ? 'Hidden card' : 'Face-down card', look.shield && lookText(full)].filter(Boolean).join(', '), look: full, why: [] }
}
const seenLook = ({ open, shield, hidden, armed }: SeenCard) => ({ isGlowing: open, shield, isHidden: hidden, isArmed: armed })

/** A card in a lane: as you see it, or as it is being shown to you right now. */
function inLane(player: SeenPlayer, held: SeenCard | null, up: Shown | undefined, shield: number | undefined): TableCard | null {
  const marks: Partial<CardLook> = held ? { ...seenLook(held), ...(shield !== undefined && { shield }) } : {}
  if (up?.card) return faceUp(player, up.card, up.numbers ?? held?.numbers ?? null, { ...marks, ...(up.hidden && { isHidden: true }) }, held?.shieldFrom)
  if (up) return faceDown({ shield: marks.shield ?? 0, isHidden: true })
  if (!held) return null
  return held.card ? faceUp(player, held.card, held.numbers, marks, held.shieldFrom) : faceDown({ shield: marks.shield ?? 0 })
}

/** `busy` is true while something is being shown and nothing can be done yet. */
export function tableData(view: WarotScene, selection: Selection, order: string[], busy: boolean): TableData {
  const { you, pending } = view
  const them = 1 - you
  const now = busy ? { ...view, actions: [] } : view
  const shown = pending && 'shown' in pending ? pending.shown : []
  const next = nextLane(now, selection)
  const isAiming = pending?.type === 'aim'

  const lanes = ([['them', them], ['you', you]] as const).flatMap(([side, seat]) => {
    const player = view.players[seat]
    return player.lanes.map((held, lane): TableLane => {
      const up = shown.find((card) => card.seat === seat && card.lane === lane)
      const isPicked = side === 'you' && selection.lane === lane
      return {
        side,
        lane,
        place: `${side === 'you' ? 'Your' : 'Their'} ${laneName(lane, player.lanes.length)}`,
        // A destroyed card stays in sight until everyone has seen the fight.
        card: inLane(player, held, up, view.shields?.[`${seat}-${lane}`]),
        isUp: !!up,
        isPicked,
        isTarget: isTarget(now, selection, side, lane),
        isNext: side === 'you' && next === lane,
        isStruck: player.tower === lane,
        uses: isPicked && !busy && !selection.using ? view.abilities[lane].map(({ cost, ...use }) => ({ ...use, cost: orbs(cost) })) : [],
      }
    })
  })
  const extra = sentCard(view, shown)
  const player = (seat: number): TablePlayer => {
    const { name, cardsInHand, cardsInDeck, lanes: own, tarots, spare, mana } = view.players[seat]
    // The card Justice sends out has left the pile for now.
    const lost = extra?.side === (seat === you ? 'you' : 'them') ? view.players[seat].lost.slice(0, -1) : view.players[seat].lost
    return {
      name,
      color: COLORS[seat],
      isTurn: view.phase === 'playing' && view.turn === seat,
      cardsInHand,
      cardsInDeck,
      lost: lost.map((card) => (card ? { item: asItem(card), name: cardName(asItem(card)) } : { item: BACK, name: 'Hidden card' })),
      lanes: own.length,
      tarots: tarots.map(tarotInfo),
      spare: spare.map(perkInfo),
      mana: orbs(mana),
    }
  }
  const picked = selection.held ?? selection.hand

  return {
    lanes,
    extra,
    players: { you: player(you), them: player(them) },
    hand: inOrder(
      order,
      view.hand.map((held): HandCard => {
        const card = faceUp(view.players[you], held.card, held.numbers, seenLook(held))
        return {
          id: held.key,
          item: card.item,
          name: card.name,
          card,
          picked: picked === held.key && selection.held === null,
          isMuted: isAiming && !busy && pending.seat === you && pending.tarot === 'devil' && !aimAction(view, { card: held.key }),
        }
      }),
    ),
    uses: view.uses.map(({ id, cost, reason }) => ({
      id,
      name: tarotName(id),
      text: tarotName(id),
      cost: orbs(cost),
      reason: reason ?? (now.actions.some((action) => action.type === 'useTarot' && action.tarot === id) ? null : 'Not now'),
    })),
    message: message(view, selection, busy),
    step: view.step && stepInfo(view, view.step),
    ending: ending(view),
    spoken: spoken(view),
    isBusy: busy,
    canDraw: now.actions.some(({ type }) => type === 'draw'),
    canPlace: now.actions.some(({ type }) => type === 'play'),
    canAttack: now.actions.some(({ type }) => type === 'attack'),
  }
}

/** The card on top of a discard pile, while Justice sends it out. */
function sentCard(view: WarotScene, shown: Shown[]): TableLane | null {
  const { pending, you } = view
  const sent = shown.find(({ lane }) => lane === 'lost')
  const isAiming = pending?.type === 'aim' && pending.tarot === 'justice'
  const seat = sent?.seat ?? (isAiming ? pending.seat : null)
  if (seat === null) return null
  const player = view.players[seat]
  const top = player.lost.at(-1) ?? null
  const card = sent ? inLane(player, null, sent, undefined) : top ? faceUp(player, top, null) : faceDown({ isHidden: true })
  const side = seat === you ? 'you' : 'them'
  return { side, lane: 'lost', place: side === 'you' ? 'The card Justice sends' : 'The card their Justice sends', card, isUp: true, isPicked: false, isTarget: false, isNext: false, isStruck: false, uses: [] }
}

const heldCards = (cards: Held[]) => cards.map(({ key, card }) => ({ id: key, item: asItem(card), name: cardName(asItem(card)) }))

function stepInfo(view: WarotView, step: SeenStep): StepInfo | null {
  switch (step.type) {
    case 'pick':
      return { type: 'pick', title: step.options.every((offer) => 'tarot' in offer) ? 'Choose a Tarot' : 'Choose one', options: step.options.map(offerInfo) }
    case 'takeBack': {
      const strong = (held: Held) => ('rank' in held.card ? ORDER.indexOf(held.card.rank) : -1)
      return { type: 'cards', id: 'takeBack', title: 'Take a card back', button: 'Take', canSkip: false, cards: heldCards([...step.cards].sort((a, b) => strong(b) - strong(a))) }
    }
    case 'judge':
      return { type: 'cards', id: 'judge', title: `${view.players[1 - view.you].name}’s next cards`, button: 'Discard', canSkip: true, cards: heldCards(step.cards) }
    case 'arrange': {
      const { attaching } = step
      const mustDelete = view.players[view.you].tarots.length > MOST_TAROTS
      if (!attaching) return { type: 'arrange', attaching: null, mustDelete }
      const perk = perkInfo(attaching.perk)
      const ask = attaching.ask && {
        rank: attaching.ask.rank,
        old: perkInfo(attaching.ask.old),
        new: perk,
        ifOld: `${perk.name} ${attaching.ask.newIsLast ? 'is destroyed' : `loses ${attaching.ask.rank}`}`,
        ifNew: `${perkInfo(attaching.ask.old).name} ${attaching.ask.oldIsLast ? 'is destroyed' : `loses ${attaching.ask.rank}`}`,
      }
      return { type: 'arrange', mustDelete, attaching: { perk, tarot: attaching.tarot, slot: attaching.slot, ask, destroys: attaching.destroys && perkInfo(attaching.destroys) } }
    }
    default:
      return null
  }
}
const MOST_TAROTS = 3
const ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']

function ending(view: WarotView): EndingInfo | null {
  const { phase, winner, champion, you } = view
  if (phase !== 'roundEnd' && phase !== 'gameOver') return null
  const isGame = phase === 'gameOver'
  const best = isGame ? champion : winner
  return { won: best === null ? null : best === you, isGame, note: endReason(view) }
}

function message(view: WarotScene, selection: Selection, busy: boolean): Message {
  const { you, pending, phase, players, turn, step } = view
  const say = (text: string, more: Partial<Message> = {}): Message => ({ text, answers: [], timer: null, ...more })
  const rival = players[1 - you].name
  if (view.say !== undefined) return say(view.say)
  if (phase === 'between') {
    if (step?.type === 'first') return say('Who goes first?', { answers: [{ id: 'you', label: 'You' }, { id: 'them', label: rival }] })
    return say(step ? '' : `${rival} is choosing`)
  }
  const isMine = pending && 'seat' in pending ? pending.seat === you : pending?.type === 'look' && pending.seats.includes(you)
  switch (pending?.type) {
    case 'look': {
      const fought = lastFight(view)
      if (pending.shown.length > 0 && pending.shown.every(({ lost }) => lost) && !pending.fight && fought !== view.log.at(-1)) return say('')
      if (!pending.joker) return say(fought ? fightText(fought) : '')
      if (!isMine) return say(`${rival} is looking at your cards`)
      return busy ? say('') : say('', { answers: [{ id: 'seen', label: 'Okay' }], timer: LOOK_TIME })
    }
    case 'tie':
      return say('A tie', isMine ? { answers: [{ id: 'stay', label: 'Both stay' }, { id: 'die', label: 'Both die', isDanger: true }] } : {})
    case 'shuffle':
      return isMine ? say('Shuffle your cards?', { answers: [{ id: 'shuffle', label: 'Shuffle' }, { id: 'keep', label: 'Keep' }] }) : say(`${rival} is thinking`)
    case 'aim':
      return isMine ? say(tarotName(pending.tarot), { answers: [{ id: 'cancel', label: 'Cancel' }] }) : say(`${rival} is thinking`)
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
  const said = newest(view)
  if (view.phase !== 'playing' || view.pending) return said
  return `${said}. ${view.turn === view.you ? 'Your turn' : `${view.players[view.turn].name} is thinking`}`
}
