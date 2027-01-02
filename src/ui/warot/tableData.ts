import { ownerOf } from '../../engine/people'
import type { PlayingCard } from '../../engine/cards'
import type { Held } from '../../games/warot/cards'
import type { Shown } from '../../games/warot/log'
import { perksOf, type Numbers } from '../../games/warot/numbers'
import type { Cost } from '../../games/warot/mana'
import { QUIET_TURNS, type Color, type ItemChoice, type TarotId } from '../../games/warot/state'
import type { HeldCard, SeenCard, SeenChoice, SeenPlayer, SeenStep, WarotView } from '../../games/warot/view'
import type { WarotAction } from '../../games/warot/rules'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { FanCard } from '../table/Fan'
import { inOrder } from '../table/order'
import type { Person } from '../../engine/people'
import { awayAt, colorOf, personAt, type Guest } from '../table/people'
import type { EndingInfo } from '../table/Ending'
import type { Screen } from '../table/screen'
import { itemText, spellText } from '../../games/warot/goods'
import { powerOf } from '../../games/warot/spells'
import { askFor, type Ask, type Casting } from './casting'
import { armingOf, bannersOf, groundOn, plansOf, turnedInfo, type ArmingInfo, type BannerInfo, type GroundInfo, type PlanInfo, type TurnedInfo } from './itemData'
import { changeInfo, offerInfo, perkInfo, perkName, tarotInfo, tarotName, type ChangeInfo, type OfferInfo, type PerkInfo, type TarotInfo } from './info'
import { lookText, PLAIN, type CardLook } from './pieces/looks'
import { newest } from './logData'
import { endReason, fightText, laneName, lastShown, theCard } from './words'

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
  /** Where a card that attacks from the hand leaps up from, in u. */
  handSpot?: { x: number; y: number }
  /** A War item that is being turned over. */
  turned?: { seat: number } & ItemChoice
  /** While watching a tournament: rounds each of the two has won and lost in all of it. Null for the Reaper. */
  records?: (Tally | null)[]
}

interface Tally {
  wins: number
  losses: number
}

/** `you` is the side that is nearer. Whoever only watches has somebody sitting there too. */
export type Side = 'you' | 'them'
/** A lane's place, counted from the left. */
export type Lane = number
/** `lost` is where Justice puts the card it sends, and `hand` where a Ranged card attacks from. */
export type Spot = Lane | 'lost' | 'hand'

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
  /** The mana it costs, and how many of any colour would do instead. */
  cost: Color[]
  orAny?: number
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
  /** Chosen for a spell. */
  isChosen: boolean
  /** Can be clicked for what is picked: a card to hit, or a lane to put a card in. */
  isTarget: boolean
  /** While opening cards are placed: the lane the next one goes to. */
  isNext: boolean
  /** A card you put here with a finger waits for you to confirm it. Its id, so that its flight can begin here. */
  waits: string | null
  /** The Tower struck this lane. */
  isStruck: boolean
  /** What the picked card can do, as buttons on the card. */
  uses: UseInfo[]
}

export interface TablePlayer {
  name: string
  /** "Your", or "Hermit's": for what belongs to them. */
  whose: string
  color: string
  /** Which character they are, for their portrait. */
  person: Person
  /** What their cards look like face down. */
  back: AnyCard
  /** Online: their connection is gone, or the computer plays for them because of that. */
  away: Guest['away']
  isTurn: boolean
  /** They still have something to pick before the next round. */
  isChoosing: boolean
  cardsInHand: number
  cardsInDeck: number
  /** For whoever watches: all the cards they have left, and "2 wins, 1 loss". */
  cardsLeft: number
  record: string
  /** Lost for good, newest last. Everyone can see them, apart from one that was Hidden. */
  lost: { item: AnyCard; name: string }[]
  lanes: number
  tarots: TarotInfo[]
  /** Perks that are not on a Tarot. */
  spare: PerkInfo[]
  /** Places for spells, and how many lie there. */
  slots: number
  spells: number
  mana: Color[]
  /** The most mana they can hold. */
  mostMana: number
  /** Plans and orbs that work in this round, and banners. */
  plans: PlanInfo[]
  banners: BannerInfo[]
  /** One of their Tarots that does nothing in this round. */
  asleep: string | null
  /** Cards in their hand that everybody can see. Where in the hand they are, nobody knows. */
  openHand: TableCard[]
}

export interface Message {
  text: string
  /** Buttons that answer something the game is waiting for. */
  answers: { id: string; label: string; isDanger?: boolean; isOff?: boolean; amount?: { mana: number; damage: number } }[]
  /** Time to look at cards: a bar that runs down in this many milliseconds, and then gives the first answer. */
  timer: number | null
  /** You pick who goes first: you, or the other player. */
  isWhoFirst?: true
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
/** Taking one of the cards, or your first Tarot, and placing perks. */
export interface ArrangeInfo {
  type: 'arrange'
  title: string
  /** Null once a card is taken. */
  options: OfferInfo[] | null
  attaching: Attaching | null
  mustDelete: boolean
  /** One more Tarot can be kept. */
  hasRoom: boolean
  /** Nothing more than taking a card: perks go on Tarots later. */
  onlyTake?: boolean
  /** How many cards of each rank you still have, Ace to King. Null before the first round, when nobody has lost any. */
  left: number[] | null
  /** What the other player did to you meanwhile. */
  news: string | null
}
/** Something to do between rounds, on a screen of its own. */
export type StepInfo =
  | { type: 'cards'; id: 'takeBack' | 'judge'; title: string; button: string; canSkip: boolean; cards: { id: string; item: AnyCard; name: string }[] }
  | ArrangeInfo

export interface HandCard extends FanCard {
  card: TableCard
  /** It can go on the table right now, or its perk can be used on a card there. */
  canPlace: boolean
}

/** The button that asks for a draw. Once both have asked, the round ends. */
export interface DrawInfo {
  isMine: boolean
  isTheirs: boolean
}

/** One of your spells for this round. */
export interface TableTome {
  key: string
  /** Which spell it is. */
  id: string
  name: string
  text: string
  /** How often it can still be used. Null unless that can be twice. */
  charges: number | null
  canUse: boolean
  isOpen: boolean
}
/** The one that lies open beside the table. */
export interface OpenTome extends TableTome {
  /** Its element, which has a colour. */
  element: string
  /** What the button says that uses it without a target. */
  button: string | null
}

export interface TableData {
  /** You only look on: there is no hand, and nothing here can be used. */
  isWatching: boolean
  lanes: TableLane[]
  /** The card Justice sends, or one that attacks from the hand. */
  extra: TableLane | null
  /** Where that card is, in u, if it is not in its usual place. */
  extraSpot: { x: number; y: number } | null
  players: Record<Side, TablePlayer>
  hand: HandCard[]
  tomes: TableTome[]
  openTome: OpenTome | null
  /** Cards on the table can be picked for the spell as well as those in the hand. */
  picksInLanes: boolean
  /** Your Tarots that have a Use button. */
  uses: UseInfo[]
  message: Message
  step: StepInfo | null
  /** Set once a round or the game is over. */
  ending: EndingInfo | null
  /** The same for whoever watches: "Sam won the round", in Sam's colour. */
  result: { text: string; color: string | null } | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  /** Something is being shown, so nothing can be done yet. */
  isBusy: boolean
  canDraw: boolean
  /** You have to pick a card in your hand. The others go dark. */
  picksCard: boolean
  /** Two cards to pick one from, in front of the table. */
  offer: { title: string; cards: { id: string; item: AnyCard }[] } | null
  /** The Battlefield, and the War items you can choose before the round begins. */
  ground: GroundInfo | null
  arming: ArmingInfo | null
  turned: TurnedInfo | null
  /** Null while there is no round to end. */
  draw: DrawInfo | null
  /** Your cards in play can attack or be used right now. */
  canAttack: boolean
  /** How long you have to put down your opening cards, and which round that is for. Null when there is no clock. */
  timer: { seconds: number; turn: string | null } | null
  /** The lane a card from your hand was put on with a finger. It waits there until you confirm. */
  confirm: { side: Side; lane: Lane } | null
}

export type PanelName = 'menu' | 'log' | 'yourLost' | 'theirLost' | 'test' | 'badMove'

export interface TableActions {
  /** Picks a card in your hand, or puts it back. While opening cards are placed, it goes to the next lane. */
  pick: (id: string) => void
  /** Puts a card in the leftmost free lane. False if it cannot. */
  quickPlace: (id: string) => boolean
  /** Keeps your cards in a new order. Not a move in the game. */
  arrange: (ids: string[]) => void
  /** The time for your opening cards is over. */
  timeUp: () => void
  /** A card from your hand is being held over the table, so the lanes it can go in light up. */
  hold: (id: string | null) => void
  /** `focus` is the card in the hand that a finger was last on. */
  tapLane: (side: Side, lane: Spot, focus?: string | null) => void
  /** Picks one of your cards in play to drag from. */
  lift: (lane: Lane | null) => void
  /** A card from the hand goes in a lane, or its perk is used on the card there. With a finger it first waits for `confirm`. */
  place: (id: string, side: Side, lane: Lane) => void
  confirm: () => void
  /** One of their cards, or the ice around one of yours. */
  attack: (lane: Lane, side: Side, target: Lane) => void
  use: (ability: string) => void
  /** Opens a tome, or holds it over the table. */
  openTome: (key: string, isHeld?: boolean) => void
  closeTome: () => void
  /** Uses the open tome without a target. */
  cast: () => void
  /** Uses one of your Tarots. */
  useTarot: (id: string) => void
  /** Uses a plan: then a card in your hand has to be picked. A second time puts it back. */
  usePlan: (id: string) => void
  /** The War items you have chosen. None of them saves them all. */
  arm: (items: ItemChoice[]) => void
  draw: () => void
  /** Asks for a draw, or takes that back. */
  askDraw: () => void
  /** Answers the message in the middle. */
  answer: (id: string) => void
  /** On from the end of a round or a game. */
  next: () => void
  openPanel: (panel: PanelName) => void
  /** Opens all of a player's Tarots and perks. */
  openTarots: (side: Side) => void
  /** Away from a round you only watch. */
  leave: () => void
}

export interface TableProps {
  data: TableData
  actions: TableActions
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
  screen: Screen
  /** What the only button says for whoever watches. */
  wayOut?: 'Back' | 'Leave'
  /** What was left of your time when the table came, in milliseconds, and whether it runs. */
  clock?: { left: number | null; runs: boolean }
}

/** What you have done at the table that is not a move yet. */
export interface Selection {
  /** A card in your hand. */
  hand: string | null
  /** One of your cards in play. */
  lane: Lane | null
  /** A card from your hand that is being dragged over the table. */
  held: string | null
  /** The lane you want your next opening card in. */
  next: Lane | null
  /** A card from your hand that a finger put on a lane, until you confirm it. */
  wait: { card: string; side: Side; lane: Lane } | null
  tome: Casting | null
  /** A plan that asks for a card in your hand. */
  plan: string | null
}
export const NOTHING: Selection = { hand: null, lane: null, held: null, next: null, wait: null, tome: null, plan: null }

/** Time to look at the cards a Joker shows. This is reading time, so no setting changes it. */
export const LOOK_TIME = 6000

/** The back of this player's cards. */
const backOf = (seat: number): AnyCard => ({ kind: 'back', id: 'back', of: 'playing', owner: personAt(seat).color })
const COLOR_ORDER = ['red', 'blue', 'white'] as const
const orbs = (mana: Partial<Record<Color, number>>) => COLOR_ORDER.flatMap((color) => Array<Color>(mana[color] ?? 0).fill(color))
const price = ({ orAny, ...cost }: Cost): Pick<UseInfo, 'cost' | 'orAny'> => ({ cost: orbs(cost), ...(orAny !== undefined && { orAny }) })

/** What a perk asks you to pick right now. */
const asksYou = ({ pending, you }: WarotView): SeenChoice | null => (pending?.type === 'choice' && pending.seat === you ? pending : null)
type At = { side: Side; lane: Spot } | { card: string }
/** The side a Tarot is aimed at. */
const aimedSide = (view: WarotView): Side => (view.pending?.type === 'aim' && view.pending.tarot === 'justice' ? 'them' : 'you')
/** What a click on this lane or card does for the Tarot being used, if anything. */
export const aimAction = (view: WarotView, at: At) =>
  view.actions.find(
    (action) =>
      action.type === 'aim' && ('card' in at ? 'card' in action.at && action.at.card === at.card : 'lane' in action.at && action.at.lane === at.lane && at.side === aimedSide(view)),
  )
/** What a click on this lane or card answers to the perk that asks for one. */
export function chooseAction(view: WarotView, at: At) {
  const side: Side = asksYou(view)?.on === 'theirs' ? 'them' : 'you'
  return view.actions.find(
    (action) =>
      action.type === 'choose' && action.at !== null && ('card' in at ? 'card' in action.at && action.at.card === at.card : 'lane' in action.at && action.at.lane === at.lane && at.side === side),
  )
}
/** What a card from the hand does on a lane: it goes there, or its perk is used on the card that is there. */
export const handAction = ({ actions, hand }: WarotView, card: string | null, side: Side, lane: Spot): WarotAction | undefined => {
  const usedOn: Side = hand.find(({ key }) => key === card)?.use?.side === 'theirs' ? 'them' : 'you'
  return actions.find((action) => (action.type === 'play' ? side === 'you' : action.type === 'useHand' && side === usedOn) && 'card' in action && action.card === card && 'lane' in action && action.lane === lane)
}

/** The lane the next opening card goes to: the one you chose, or the first that is free. */
export function nextLane(view: WarotView, selection: Selection): Lane | null {
  if (view.phase !== 'placing' || !view.actions.some(({ type }) => type === 'play')) return null
  const { lanes } = view.players[view.you]
  if (selection.next !== null && lanes[selection.next] === null) return selection.next
  const first = lanes.indexOf(null)
  return first < 0 ? null : first
}

/** What the tome that is being used asks for. Null if there is none, or it cannot be used. */
export function asking(view: WarotView, { tome: casting }: Selection): Ask | null {
  const tome = casting && view.slots.find((slot) => slot?.key === casting.tome)
  return tome ? askFor(tome, casting) : null
}
/** Whether a click on this lane answers what the spell asks. */
export function fitsSpell(view: WarotView, ask: Ask, seat: number, lane: Lane): boolean {
  if (ask.what === 'open' || ask.what === 'target') return ask.targets.some((target) => target.seat === seat && target.lane === lane)
  return ask.what === 'many' && seat === view.you && ask.cards.includes(keyInLane(view, lane) ?? '')
}
/** Your card in this lane, as spells know it. */
export const keyInLane = (view: WarotView, lane: Lane) => view.laneKeys[lane] ?? null

/** Whether a lane can be clicked for what is picked. */
function isTarget(view: WarotView, selection: Selection, side: Side, lane: Lane): boolean {
  const { hand, held, wait, lane: from } = selection
  if (selection.plan) return false
  const ask = asking(view, selection)
  if (ask) return fitsSpell(view, ask, side === 'you' ? view.you : 1 - view.you, lane)
  if (view.pending?.type === 'aim') return !!aimAction(view, { side, lane })
  if (view.pending?.type === 'choice') return !!chooseAction(view, { side, lane })
  if (wait?.side === side && wait.lane === lane) return false
  const card = held ?? hand ?? wait?.card ?? null
  if (card !== null) return !!handAction(view, card, side, lane)
  return from !== null && attackAction(view, from, side, lane) !== null
}
/** An attack on one of their cards, or on the ice around one of yours. */
export const attackAction = (view: WarotView, from: Lane, side: Side, target: Lane) =>
  view.actions.find((action) => action.type === (side === 'them' ? 'attack' : 'crack') && action.lane === from && action.target === target) ?? null

/** The Tarots that work in this round. */
const awakeIn = ({ tarots, asleep }: Pick<SeenPlayer, 'tarots' | 'asleep'>) => ({ tarots: tarots.filter(({ id }) => id !== asleep) })

/** A card face up, with everything that lies over it. */
function faceUp(player: Pick<SeenPlayer, 'tarots' | 'asleep' | 'sparks'>, card: PlayingCard, numbers: Numbers | null, more: Partial<CardLook> = {}, { shieldFrom, was, silent, shownBy }: Partial<Pick<SeenCard, 'shownBy' | 'shieldFrom' | 'was' | 'silent'>> = {}): TableCard {
  const item = asItem(card)
  const perks = silent ? [] : perksOf(awakeIn(player), { card })
  const isChanged = numbers !== null && (numbers.attack !== numbers.start || numbers.defense !== numbers.start)
  const look: CardLook = { ...PLAIN, film: perks.length > 0 ? perkInfo(perks[0]).suit : null, isSparking: player.sparks && perks.some(({ id }) => id === 'spellsword'), stats: isChanged ? numbers : null, ...more, wounds: 0 }
  const why = (numbers?.changes ?? []).map(changeInfo)
  // A perk that does not change the numbers right now is still worth reading about.
  for (const other of [...perks, shieldFrom]) {
    if (other && !why.some((change) => change.perk?.key === other.key)) why.push({ perk: perkInfo(other), name: perkInfo(other).name, attack: 0, defense: 0 })
  }
  if (shownBy) why.push({ name: `Only you see it: ${perkInfo(shownBy).name}`, attack: 0, defense: 0 })
  if (was) why.push({ name: `Turns back into ${theCard(was)}`, attack: 0, defense: 0 })
  return { item, name: [cardName(item), lookText(look)].filter(Boolean).join(', '), look, why }
}
const faceDown = (seat: number, look: Partial<CardLook> = {}): TableCard => {
  const full = { ...PLAIN, ...look }
  return { item: backOf(seat), name: [look.isHidden ? 'Hidden card' : 'Face-down card', lookText({ ...full, isHidden: false })].filter(Boolean).join(', '), look: full, why: [] }
}
const seenLook = ({ open, glowing, taunting, bomb, lamb, shield, hidden, armed, frozen, raging, wounds, burning, scented, charged, shownBy }: SeenCard, isYours: boolean) => ({
  wounds, isCharged: charged, isFrozen: frozen > 0, isRaging: raging, isBurning: burning, isScented: scented, isGlowing: glowing, shield, isHidden: hidden, isArmed: armed, isTaunting: taunting, isBomb: bomb, isLamb: lamb,
  // A Glowing card says so itself.
  isSeen: isYours && open && !glowing,
  spiedBy: shownBy && perkInfo(shownBy).suit,
})

/** A card in a lane: as you see it, or as it is being shown to you right now. */
function inLane(seat: number, player: SeenPlayer, held: SeenCard | null, up: Shown | undefined, shield: number | undefined, isYours: boolean): TableCard | null {
  const marks: Partial<CardLook> = held ? { ...seenLook(held, isYours), ...(shield !== undefined && { shield }) } : {}
  if (up?.card) return faceUp(player, up.card, up.numbers ?? held?.numbers ?? null, { ...marks, ...(up.hidden && { isHidden: true }) }, held ?? {})
  if (up) return faceDown(seat, { ...onBack(marks), isHidden: up.hidden ?? false })
  if (!held) return null
  return held.card ? faceUp(player, held.card, held.numbers, marks, held) : faceDown(seat, onBack(marks))
}
/** What everybody sees on a card that lies face down. */
const onBack = ({ shield = 0, wounds = 0, isFrozen = false, isRaging = false, isBurning = false, isScented = false, isCharged = false }: Partial<CardLook>) => ({ shield, wounds, isFrozen, isRaging, isBurning, isScented, isCharged })

/** `busy` is true while something is being shown and nothing can be done yet. */
export function tableData(view: WarotScene, selection: Selection, order: string[], busy: boolean): TableData {
  const { you, pending } = view
  const them = 1 - you
  /** The seat whose cards are your own. */
  const mine = view.watching ? null : you
  const now = busy ? { ...view, actions: [] } : view
  const shown = pending && 'shown' in pending ? pending.shown : []
  const next = nextLane(now, selection)
  const asked = asksYou(view)
  /** You have to pick a card in your hand, for a perk or for the Devil. */
  const ask = busy ? null : asking(view, selection)
  const isPlanning = !busy && selection.plan !== null
  const picksCard = !busy && (isPlanning || asked?.on === 'hand' || ask?.what === 'card' || ask?.what === 'many' || (pending?.type === 'aim' && pending.seat === you && pending.tarot === 'devil'))

  const whoseIs = (seat: number, own: string) => (seat === mine ? own : ownerOf(view.players[seat].name))
  const { wait } = selection
  /** The card on its way into a lane, unless its perk is only used there. */
  const waiting = wait && wait.side === 'you' && view.players[you].lanes[wait.lane] === null ? view.hand.find(({ key }) => key === wait.card) : undefined
  const yours = (held: HeldCard) => faceUp(view.players[you], held.card, held.numbers, { ...seenLook(held, true), isWinded: held.winded > 0 }, held)
  const forSpell = ask && 'cards' in ask ? ask.cards : null
  const lanes = ([['them', them], ['you', you]] as const).flatMap(([side, seat]) => {
    const player = view.players[seat]
    return player.lanes.map((held, lane): TableLane => {
      const up = shown.find((card) => card.seat === seat && card.lane === lane)
      const isChosen = side === 'you' && selection.lane === lane
      /** The card a perk asks something about is picked, and an empty lane is outlined. A Lamb is not about what it does. */
      const isAbout = side === 'you' && !busy && asked !== null && asked.what !== 'lamb' && asked.about === lane
      const isWaiting = wait?.side === side && wait.lane === lane
      return {
        side,
        lane,
        place: `${view.watching ? whoseIs(seat, 'Your') : side === 'you' ? 'Your' : 'Their'} ${laneName(lane, player.lanes.length)}`,
        // A destroyed card stays in sight until everyone has seen the fight.
        card: isWaiting && waiting ? yours(waiting) : inLane(seat, player, held, up, view.shields?.[`${seat}-${lane}`], seat === mine),
        isUp: !!up,
        isPicked: isChosen || (isAbout && held !== null),
        isTarget: isTarget(now, selection, side, lane),
        isChosen: ask !== null && (ask.at.some((target) => target.seat === seat && target.lane === lane) || (side === 'you' && selection.tome!.cards.includes(keyInLane(view, lane) ?? ''))),
        waits: isWaiting ? wait.card : null,
        isNext: (side === 'you' && next === lane && wait === null) || (isAbout && held === null && asked.on === 'hand'),
        isStruck: player.tower === lane,
        uses: isChosen && !busy ? view.abilities[lane].map(({ cost, ...use }) => ({ ...use, ...price(cost) })) : [],
      }
    })
  })
  const extra = sentCard(view, shown)
  const player = (seat: number): TablePlayer => {
    const { name, cardsInHand, cardsInDeck, lanes: own, tarots, spare, mana } = view.players[seat]
    // The card Justice sends out has left the pile for now.
    const lost = extra?.lane === 'lost' && extra.side === (seat === you ? 'you' : 'them') ? view.players[seat].lost.slice(0, -1) : view.players[seat].lost
    return {
      name,
      whose: whoseIs(seat, 'Your'),
      color: colorOf(seat),
      person: personAt(seat),
      back: backOf(seat),
      away: awayAt(seat),
      isTurn: view.phase === 'playing' && view.turn === seat,
      isChoosing: isChoosing(view, seat),
      cardsInHand,
      cardsInDeck,
      cardsLeft: cardsInDeck + cardsInHand + own.filter(Boolean).length,
      record: recordOf(view, seat),
      lost: lost.map((card) => (card ? { item: asItem(card), name: cardName(asItem(card)) } : { item: backOf(seat), name: 'Hidden card' })),
      lanes: own.length,
      tarots: tarots.map(tarotInfo),
      spare: spare.map(perkInfo),
      mana: orbs(mana),
      slots: slotsOf(view, seat),
      spells: view.players[seat].spells,
      mostMana: view.settings.mana,
      plans: plansOf(view, seat, busy),
      banners: bannersOf(view, seat),
      asleep: view.players[seat].asleep,
      openHand: seat === mine ? [] : view.players[seat].openHand.map((held) => faceUp(view.players[seat], held.card!, held.numbers, seenLook(held, false), held)),
    }
  }
  const picked = selection.held ?? selection.hand ?? wait?.card
  // A card that attacks from your hand is not in the fan meanwhile.
  const isOut = ({ card, use }: HeldCard, sent: Shown) => use?.id === 'ranged' && JSON.stringify(card) === JSON.stringify(sent.card)
  const sent = shown.find((card) => card.seat === you && card.lane === 'hand')
  const out = sent && view.hand.find((held) => isOut(held, sent))

  return {
    isWatching: view.watching === true,
    lanes,
    extra,
    extraSpot: view.handSpot ?? null,
    players: { you: player(you), them: player(them) },
    hand: inOrder(
      order,
      view.hand.filter((held) => held !== out && held !== waiting).map((held): HandCard => {
        const card = yours(held)
        return {
          id: held.key,
          item: card.item,
          name: card.name,
          card,
          picked: (picked === held.key && selection.held === null) || (selection.tome?.cards.includes(held.key) ?? false),
          isMuted: picksCard && !isPlanning && !(forSpell ? forSpell.includes(held.key) : (aimAction(view, { card: held.key }) ?? chooseAction(view, { card: held.key }))),
          canPlace: !isPlanning && now.actions.some((action) => (action.type === 'play' || action.type === 'useHand') && action.card === held.key),
        }
      }),
    ),
    ...tomes(view, selection, ask),
    uses: view.uses.map(({ id, cost, reason }) => ({
      id,
      name: tarotName(id),
      text: tarotName(id),
      ...price(cost),
      reason: reason ?? (now.actions.some((action) => action.type === 'useTarot' && action.tarot === id) ? null : 'Not now'),
    })),
    message: message(view, selection, busy),
    step: view.step && stepInfo(view, view.step),
    ending: view.watching ? null : ending(view),
    result: view.watching ? result(view) : null,
    spoken: spoken(view),
    isBusy: busy,
    canDraw: now.actions.some(({ type }) => type === 'draw'),
    picksCard,
    offer: !busy && asked?.cards && asked.what !== null ? { title: 'What your 2 becomes', cards: asked.cards.map((card, i) => ({ id: String(i), item: asItem(card) })) } : null,
    ground: groundOn(view),
    arming: busy ? null : armingOf(view),
    turned: view.turned ? turnedInfo(view, view.turned) : null,
    draw: view.phase === 'playing' && !view.watching ? { isMine: view.players[you].asksDraw, isTheirs: view.players[them].asksDraw } : null,
    canAttack: ask === null && !isPlanning && now.actions.some(({ type }) => type === 'attack'),
    timer: view.settings.ptime > 0 && !view.watching ? { seconds: view.settings.ptime, turn: isPlacing(view) ? `${view.round}` : null } : null,
    confirm: wait && !busy ? { side: wait.side, lane: wait.lane } : null,
  }
}
/** How many places for spells somebody has: one more with the Hierophant. */
function slotsOf({ settings, players }: WarotView, seat: number): number {
  const { tarots, asleep, spells } = players[seat]
  return settings.spell ? Math.max(spells, settings.slots + (awakeIn({ tarots, asleep }).tarots.some(({ id }) => id === 'hierophant') ? 1 : 0)) : 0
}
function tomes(view: WarotView, { tome: casting }: Selection, ask: Ask | null): Pick<TableData, 'tomes' | 'openTome' | 'picksInLanes'> {
  const all = view.slots.filter((slot) => slot !== null)
  const isTwice = view.players[view.you].tarots.some(({ id }) => id === 'hierophant') || all.some(({ charges }) => charges > 1)
  const list = all.map(({ key, id, charges, casts }): TableTome => ({
    key, id, name: spellText(id).name, text: spellText(id).text, charges: isTwice ? charges : null, canUse: casts.length > 0, isOpen: casting?.tome === key,
  }))
  const open = casting && !casting.isHeld && !casting.isOn ? list.find(({ key }) => key === casting.tome) : undefined
  const isFree = ask?.what === 'open' && ask.isFree
  return {
    tomes: list,
    openTome: open ? { ...open, canUse: open.canUse && ask !== null, element: spellText(open.id).element, button: isFree ? (ask.targets.length > 0 ? 'Random' : 'Cast') : null } : null,
    picksInLanes: ask?.what === 'many' && view.laneKeys.some((key) => key !== null && ask.cards.includes(key)),
  }
}

/** You still have opening cards to put down. */
const isPlacing = ({ phase, players, you, opening }: WarotScene) => phase === 'placing' && players[you].lanes.filter(Boolean).length < opening[you]

/** The card on top of a discard pile while Justice sends it out, or a card that attacks from the hand. */
function sentCard(view: WarotScene, shown: Shown[]): TableLane | null {
  const { pending, you } = view
  const sent = shown.find(({ lane }) => lane === 'lost' || lane === 'hand')
  const isAiming = pending?.type === 'aim' && pending.tarot === 'justice'
  const seat = sent?.seat ?? (isAiming ? pending.seat : null)
  if (seat === null) return null
  const player = view.players[seat]
  const top = player.lost.at(-1) ?? null
  const card = sent ? inLane(seat, player, null, sent, undefined, false) : top ? faceUp(player, top, null) : faceDown(seat, { isHidden: true })
  const [side, whose] = seat === you ? (['you', 'your'] as const) : (['them', 'their'] as const)
  const lane = sent?.lane === 'hand' ? 'hand' : 'lost'
  const place = lane === 'hand' ? `The card from ${whose} hand` : `The card ${side === 'you' ? '' : 'their '}Justice sends`
  return { side, lane, place, card, isUp: true, isPicked: false, isChosen: false, isTarget: false, isNext: false, waits: null, isStruck: false, uses: [] }
}

const heldCards = (cards: Held[]) => cards.map(({ key, card }) => ({ id: key, item: asItem(card), name: cardName(asItem(card)) }))

/** What is on the screen for this step. Null for what has none of its own here, such as an auction. */
export function stepInfo(view: WarotView, step: SeenStep): StepInfo | null {
  switch (step.type) {
    case 'pick':
      return { type: 'arrange', title: step.free ? 'Choose one' : 'Choose a Tarot', options: step.options.map(offerInfo), attaching: null, mustDelete: false, hasRoom: true, onlyTake: true, left: step.left ?? null, news: step.free ? newsOf(view) : null }
    case 'takeBack': {
      const strong = (held: Held) => ('rank' in held.card ? ORDER.indexOf(held.card.rank) : -1)
      return { type: 'cards', id: 'takeBack', title: 'Take a card back', button: 'Take', canSkip: false, cards: heldCards([...step.cards].sort((a, b) => strong(b) - strong(a))) }
    }
    case 'judge':
      return { type: 'cards', id: 'judge', title: `${ownerOf(view.players[1 - view.you].name)} next cards`, button: 'Discard', canSkip: true, cards: heldCards(step.cards) }
    case 'arrange': {
      const { attaching } = step
      const shared = {
        type: 'arrange' as const,
        title: step.options ? 'Choose one' : 'Tarots and perks',
        options: step.options ? step.options.map(offerInfo) : null,
        mustDelete: view.players[view.you].tarots.length > view.settings.most,
        hasRoom: view.players[view.you].tarots.length < view.settings.most,
        left: step.left,
        news: newsOf(view),
      }
      if (!attaching) return { ...shared, attaching: null }
      const perk = perkInfo(attaching.perk)
      const ask = attaching.ask && {
        rank: attaching.ask.rank,
        old: perkInfo(attaching.ask.old),
        new: perk,
        ifOld: `${perk.name} ${attaching.ask.newIsLast ? 'is destroyed' : `loses ${attaching.ask.rank}`}`,
        ifNew: `${perkInfo(attaching.ask.old).name} ${attaching.ask.oldIsLast ? 'is destroyed' : `loses ${attaching.ask.rank}`}`,
      }
      return { ...shared, attaching: { perk, tarot: attaching.tarot, slot: attaching.slot, ask, destroys: attaching.destroys && perkInfo(attaching.destroys) } }
    }
    default:
      return null
  }
}
/** What the other player has done to you since the round ended: their Judgement took a card out of your deck, or their Null kept a Tarot asleep. */
function newsOf({ log, you, players }: WarotView): string | null {
  const news = log.slice(log.findLastIndex(({ type }) => type === 'roundEnd')).flatMap((entry) => {
    if (entry.type === 'judged' && entry.seat !== you && entry.card) return [`${ownerOf(players[entry.seat].name)} Judgement discarded your ${cardName(asItem(entry.card))}.`]
    return entry.type === 'slept' && entry.seat === you ? [`Null kept your ${tarotName(entry.tarot)} asleep.`] : []
  })
  return news.length > 0 ? news.join(' ') : null
}
const ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']

const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`
/** Rounds won and lost. In a game for two, one has lost what the other has won. */
function recordOf({ records, wins }: WarotScene, seat: number): string {
  const record = records ? records[seat] : { wins: wins[seat], losses: wins[1 - seat] }
  return record ? `${count(record.wins, 'win', 'wins')}, ${count(record.losses, 'loss', 'losses')}` : ''
}
/** How a round or a game that you watched has ended. */
function result({ phase, winner, champion, players, records }: WarotScene): TableData['result'] {
  if (phase !== 'roundEnd' && phase !== 'gameOver') return null
  // In a tournament it is only a round. The board says who won it all.
  const isGame = phase === 'gameOver' && !records
  const best = isGame ? champion : winner
  return { text: `${best === null ? 'Nobody' : players[best].name} won the ${isGame ? 'game' : 'round'}`, color: best === null ? null : colorOf(best) }
}

function ending(view: WarotView): EndingInfo | null {
  const { phase, winner, champion, you } = view
  if (phase !== 'roundEnd' && phase !== 'gameOver') return null
  const isGame = phase === 'gameOver'
  const best = isGame ? champion : winner
  return { won: best === null ? null : best === you, isGame, note: endReason(view), ...(isGame && best !== null && { champions: [personAt(best).character], banners: personAt(best) }) }
}

const isChoosing = ({ phase, busy }: WarotView, seat: number) => (phase === 'between' || phase === 'arming') && busy.includes(seat)

function message(view: WarotScene, selection: Selection, busy: boolean): Message {
  const { you, pending, phase, players, turn, step } = view
  const say = (text: string, more: Partial<Message> = {}): Message => ({ text, answers: [], timer: null, ...more })
  const rival = players[1 - you].name
  if (view.say !== undefined) return say(view.say)
  if (view.watching) return say(watched(view))
  if (phase === 'between') {
    if (step?.type === 'first') return say('Who goes first?', { answers: [{ id: 'you', label: 'You' }, { id: 'them', label: rival }], isWhoFirst: true })
    return say((!step || step.type === 'auction') && isChoosing(view, 1 - you) ? `${rival} is choosing` : '')
  }
  // A thought bubble shows that somebody still chooses. Nothing is written anywhere meanwhile.
  if (phase === 'arming') return say('')
  if (selection.plan) return say(itemText(selection.plan).name, { answers: [{ id: 'back', label: 'Back' }] })
  const isMine = pending && 'seat' in pending ? pending.seat === you : pending?.type === 'look' && pending.seats.includes(you)
  switch (pending?.type) {
    case 'look': {
      if (pending.why === 'fight') {
        const last = lastShown(view)
        return say(last?.type === 'fight' ? fightText(last, pending) : '')
      }
      if (!isMine) return say(`${rival} is looking at your cards`)
      return busy ? say('') : say('', { answers: [{ id: 'seen', label: 'Okay' }], timer: LOOK_TIME })
    }
    case 'tie':
      return say('A tie', isMine ? { answers: [{ id: 'stay', label: 'Both stay' }, { id: 'die', label: 'Both die', isDanger: true }] } : {})
    case 'shuffle':
      return isMine ? say('Shuffle your cards?', { answers: [{ id: 'shuffle', label: 'Shuffle' }, { id: 'keep', label: 'Keep' }] }) : say(`${rival} is thinking`)
    case 'choice':
      // What the other player has to pick is a secret: it could be a Lamb.
      if (!isMine || pending.what === null) return say(`${rival} is thinking`)
      // These cards lie in the middle of the table, where the message is.
      if (pending.on === 'offer') return say('')
      return say(pending.what === 'windbolt' ? 'Put down a card' : perkName(pending.what), { answers: pending.canSkip ? [{ id: 'skip', label: pending.what !== 'windbolt' && FREE.includes(pending.what) ? 'Cancel' : 'Skip' }] : [] })
    case 'aim':
      return isMine ? say(tarotName(pending.tarot), { answers: [{ id: 'cancel', label: 'Cancel' }] }) : say(`${rival} is thinking`)
  }
  if (phase === 'placing') return say(`Round ${view.round}`)
  if (phase === 'roundEnd' || phase === 'gameOver') return say('')
  if (turn !== you) return say(`${rival} is thinking`)
  const spell = castMessage(view, selection)
  if (spell) return say(spell.text, spell)
  const blocked = selection.lane !== null && view.abilities[selection.lane].find(({ reason }) => reason)?.reason
  if (blocked) return say(blocked)
  const picked = view.hand.find(({ key }) => key === selection.hand)
  if (picked && players[you].lanes.every(Boolean) && !canUse(view, picked)) return say(picked.use?.reason ?? 'Your lanes are full')
  if (view.forced.length > 0) return say('An enraged card has to attack')
  if (players[1 - you].asksDraw && !players[you].asksDraw) return say(`${rival} asks for a draw`)
  // Nobody has cards left to draw or play.
  const left = QUIET_TURNS - view.quiet
  return say(view.quiet >= QUIET_TURNS / 2 ? `Your turn. A draw in ${left} ${left === 1 ? 'turn' : 'turns'}` : 'Your turn')
}
/** What a spell still wants to know. Nothing while it lies open and can be used: then its targets show that. */
function castMessage(view: WarotScene, selection: Selection): Pick<Message, 'text' | 'answers'> | null {
  const { tome: casting } = selection
  const tome = casting && view.slots.find((slot) => slot?.key === casting.tome)
  if (!tome) return null
  const ask = askFor(tome, casting)
  const spell = spellText(tome.id)
  const back = { id: 'back', label: 'Back' }
  if (tome.reason || !ask) return { text: (tome.reason ?? '').replace(/\.$/, ''), answers: [] }
  switch (ask.what) {
    case 'open':
    case 'nothing':
      return { text: '', answers: [] }
    case 'many': {
      const { length } = casting.cards
      return { text: length > 0 ? `${spell.name} ${length}` : spell.name, answers: [{ id: 'cast', label: 'Cast', isOff: length === 0 }, back] }
    }
    case 'mana':
      return { text: '', answers: [...ask.amounts.map((mana) => ({ id: `mana-${total(mana)}`, label: `${total(mana)}`, amount: { mana: total(mana), damage: powerOf(spell, mana) } })), back] }
    default:
      return { text: spell.name, answers: [back] }
  }
}
export const total = ({ red, blue, white }: Record<Color, number>) => red + blue + white

/** What stands in the middle of a round that you only watch. */
function watched(view: WarotScene): string {
  const { pending, phase, players, turn } = view
  const nameAt = (seat: number) => players[seat].name
  if (phase === 'between') {
    const busy = [0, 1].filter((seat) => isChoosing(view, seat)).map(nameAt)
    return busy.length > 0 ? `${busy.join(' and ')} ${busy.length > 1 ? 'are' : 'is'} choosing` : ''
  }
  if (pending?.type === 'look') {
    if (pending.why !== 'fight') return `${nameAt(pending.seats[0])} is looking at ${ownerOf(nameAt(1 - pending.seats[0]))} cards`
    const last = lastShown(view)
    return last?.type === 'fight' ? fightText(last, pending) : ''
  }
  if (pending?.type === 'tie') return 'A tie'
  if (pending) return `${nameAt(pending.seat)} is thinking`
  if (phase === 'placing') return `Round ${view.round}`
  return phase === 'playing' ? `${nameAt(turn)} is thinking` : ''
}
const canUse = ({ actions }: WarotView, { key }: HeldCard) => actions.some((action) => action.type === 'useHand' && action.card === key)
/** Nothing has been paid for these yet when they ask for a card. */
const FREE: string[] = ['shapeshifter', 'devouring']

function spoken(view: WarotView): string {
  const said = newest(view)
  if (view.phase !== 'playing' || view.pending) return said
  return `${said}. ${view.turn === view.you && !view.watching ? 'Your turn' : `${view.players[view.turn].name} is thinking`}`
}
