import { RANKS, type PlayingCard } from '../../engine/cards'
import { WATCHER, type Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, abilityProblem, takesTurn } from './abilities'
import { isHidden, isOpen, type Held, type Origin } from './cards'
import { shownBy } from './eyes'
import { minimumFor, spoilAims, spoilProblem, type SpoilAim } from './auction'
import type { OwnCards } from './decks'
import { planOf } from './fights'
import { goodsOf } from './goods'
import { HAND_USES, handPerk, handProblem, type HandUse } from './hand'
import { allChoices, arming, morphProblem } from './items'
import { isUnseen, logFor, numbersFor, shownFor, untold, type LogEntry, type Shown } from './log'
import type { Cost } from './mana'
import { numbers, perksOf, type Numbers } from './numbers'
import { PERKS } from './perks'
import { findPerk, isDecided, JUDGED, loosePerk, ranksKept, replaced } from './picks'
import { awake } from './rounds'
import { comesUp } from './tarots'
import { forced, type WarotAction } from './rules'
import { settingsOf, type WarotSettings } from './settings'
import { castProblem, castsOf, chargesOf, type CastAt, takesMany } from './spells'
import { other, type Auction, type Banner, type Cause, type From, type ItemChoice, type Lane, type Lot, type Mana, type Offer, type OwnedTarot, type Pending, type Perk, type PerkId, type Plan, type Player, type Step, type TarotId, type Tome, type WarotState } from './state'
import { costOf } from './tasks'
import { USES, useProblem, type Aim } from './uses'
import { litRanks } from './weather'

/** A card as one player sees it. Everything that says what it is, is null while it is face down to them. */
export interface SeenCard {
  card: PlayingCard | null
  numbers: Numbers | null
  /** The perks for its rank. Only a Queen can have more than one. */
  perks: Perk[]
  /** Its owner's rival can see it: it is Glowing, or something turned it up for the round. */
  open: boolean
  /** The perk of yours that shows it to you. Its owner is not told, and never sees this. */
  shownBy: Perk | null
  glowing: boolean
  /** Everyone sees these two. */
  taunting: boolean
  bomb: boolean
  /** Only its owner knows these three, which card a copy really is, and which 2 turned into it. */
  hidden: boolean
  armed: boolean
  lamb: boolean
  was: PlayingCard | null
  two: PlayingCard | null
  /** The shield in front of it, which everyone sees, and the perk of another card that gave it, if you may know. */
  shield: number
  shieldFrom: Perk | null
  /** Everyone sees these as well: damage it has taken, for how many more ends of a turn it is in ice, whether it burns, and whether Aroma has marked it. */
  wounds: number
  frozen: number
  burning: boolean
  scented: boolean
  /** Lightning on a Battlefield has struck it, which everyone saw. */
  charged: boolean
  /** It is enraged: everyone sees that it has to attack, in its owner's next turn or in this one. */
  raging: boolean
  /** Holy Light: its perks do nothing in this round. */
  silent: boolean
}
export interface HeldCard extends SeenCard {
  key: string
  card: PlayingCard
  /** It was blown back, and cannot be played for so many ends of your turns. */
  winded: number
  /** What its perk can be used for from the hand, on which lanes, and why not right now. */
  use: { id: PerkId; cost: Cost; side: HandUse['side']; lanes: Lane[]; reason: string | null } | null
}

/** What the game waits for. While someone else has to pick something, only that they do. */
export type SeenPending = Exclude<Pending, { type: 'choice' }> | SeenChoice
export interface SeenChoice {
  type: 'choice'
  seat: Seat
  what: Extract<Pending, { type: 'choice' }>['what'] | null
  on: 'mine' | 'theirs' | 'hand' | 'offer'
  about: Lane | null
  options: Aim[]
  canSkip: boolean
  shown: Shown[]
  /** What there is to pick from, with `offer`. */
  cards?: PlayingCard[]
  /** What would kill the card that a Lamb can die for. It has not happened yet. Only its owner is told. */
  during: { by: Cause['by']; from: { seat: Seat; lane: From; target: Lane; own?: true } | null } | null
}

/** What one player has to do between rounds, with everything they need to see for it. */
export type SeenStep =
  | { type: 'takeBack'; cards: Held[] }
  | { type: 'judge'; cards: Held[] }
  | Extract<Step, { type: 'first' | 'settled' }>
  /** `left`: how many cards of each rank you still have, Ace to King. Perks go by rank. Never which cards, or in which order. */
  | (Extract<Step, { type: 'pick' | 'auction' | 'pack' }> & { left?: number[] })
  | { type: 'arrange'; options: Offer[] | null; attaching: SeenAttaching | null; left: number[] }
export interface SeenAttaching {
  perk: Perk
  tarot: TarotId
  slot: number
  /**
   * Two perks want the same rank: which one keeps it? `isLast` says that the perk has no other rank left, so it
   * would be destroyed without this one.
   */
  ask: { rank: Perk['ranks'][number]; old: Perk; oldIsLast: boolean; newIsLast: boolean } | null
  /** Nothing left to ask, but this perk is destroyed when the new one takes its slot. */
  destroys: Perk | null
}

export interface SeenPlayer {
  name: string
  cardsInDeck: number
  cardsInHand: number
  lanes: (SeenCard | null)[]
  /** The discard pile, newest last. Null for a card that was Hidden this round. */
  lost: (PlayingCard | null)[]
  tarots: OwnedTarot[]
  spare: Perk[]
  mana: Mana
  tower: Lane | null
  sore: boolean
  /** A spell was used, and a Spellsword of theirs is stronger until their next turn is over. */
  sparks: boolean
  asksDraw: boolean
  /** One of their Tarots that Null has put to sleep for this round. */
  asleep: TarotId | null
  /** How many pouches they can still lay: gems and false bids together. */
  pouches: number
  /** How many spoils they hold. */
  spoils: number
  /** How many spells they were dealt for this round and still have. */
  spells: number
  /** Cards in their hand that an orb shows to everybody, sorted by rank: where they are in the hand is not told. */
  openHand: SeenCard[]
  banners: Banner[]
  /** Plans and orbs at work in this round. */
  plans: Plan[]
  /** The Battlefield that lies over this side, and whether smoke does. */
  ground: string | null
  smoke: boolean
}

// ---------- What you keep from round to round ----------

/** One of the slots that were dealt to you. */
export interface SeenTome {
  key: string
  id: string
  /** How many times it can still be used. */
  charges: number
  /** Why it cannot be used right now, and everything it can be used on. */
  reason: string | null
  casts: CastAt[]
  /** Any number of your cards can be picked for it. `casts` only has each one alone, and all of them. */
  takesMany?: true
}
export interface SeenGoods {
  /** What each of your gems is worth by itself. */
  gems: number[]
  tomes: Tome[]
  items: string[]
  spoils: string[]
}
/** The War items you can choose from, how many at most, and what there is to pick for each. */
export interface SeenArming {
  most: number
  choices: ItemChoice[]
}

// ---------- The auction ----------

/** `ware` is what you see in it. */
export interface SeenLot extends Omit<Lot, 'theirs' | 'bids' | 'sealed' | 'tied' | 'end'> {
  /** It comes from your own deck. Everybody else sees a card of theirs in it, and only knows that yours is of the same kind. */
  isOwn?: true
  /** The least you have to lay on it. `minimum` is what is printed on it. */
  least: number
  /** Without the gem while you may not know what is in the pouch. */
  bids: { by: Seat; gem: number | null; worth: number | null }[]
  sealed: Seat | null
  tied: boolean
  end: Lot['end'] | null
}
export interface SeenAuction extends Pick<Auction, 'stage' | 'order' | 'turn' | 'laid' | 'worth' | 'settled'> {
  lots: SeenLot[]
  bidders: { ready: boolean; out: boolean }[]
  /** How many gems a turn has. */
  most: number
  /** Your false bids. */
  fakes: number
  /** Your spoils, why you cannot play one right now, and what there is to play it on. */
  spoils: { id: string; reason: string | null; aims: SpoilAim[] }[]
}

export interface WarotView {
  you: Seat
  /** You only look on. `you` is then no more than the side you sit on, and nothing below is there that not both players see. */
  watching?: true
  hand: HeldCard[]
  /** The keys of your cards in play, by lane. */
  laneKeys: (string | null)[]
  /** Lanes with an enraged card of yours that has to attack in this turn. Nothing else can take the turn then. */
  forced: Lane[]
  /** What each of your cards in play can be used for, by lane, and why not right now. */
  abilities: { id: string; name: string; text: string; cost: Cost; takesTurn: boolean; reason: string | null }[][]
  /** Your Tarots with a Use button, and why you cannot use them right now. */
  uses: { id: TarotId; cost: Cost; reason: string | null }[]
  /** Your spells for this round, by slot. Null is an empty one. */
  slots: (SeenTome | null)[]
  /** What you have besides cards, Tarots and perks. */
  goods: SeenGoods
  /** What is left of the deck you have brought. Null if you have not. */
  own: OwnCards | null
  /** Only while you choose your War items. */
  arming: SeenArming | null
  /** With Morphing: whether you can change a card right now, and why not. */
  morph: { reason: string | null } | null
  auction: SeenAuction | null
  players: SeenPlayer[]
  round: number
  phase: WarotState['phase']
  opening: number[]
  turn: Seat
  turns: number
  /** Turns in a row without a card dying, once nobody has cards left to draw or play. */
  quiet: number
  /** Who the game is waiting for between rounds. */
  busy: Seat[]
  /** What you have to do between rounds. Null when it is not your moment, or there is nothing left to do. */
  step: SeenStep | null
  /** What the game is waiting for during a turn. `shown` is empty for a player who may not see those cards. */
  pending: SeenPending | null
  winner: Seat | null
  champion: Seat | null
  /** For the head to head: how many cards each player had left when this round began, and the rounds each has won. */
  had: number[]
  wins: number[]
  /** What was chosen before the game. */
  settings: WarotSettings
  /** What you may do now. */
  actions: WarotAction[]
  log: LogEntry[]
}

const nameable = (origin: Origin | undefined, you: Seat) => (origin && !isUnseen(origin, you) ? origin.perk : null)

/** A card in play or in the hand, as its owner or the other player sees it. */
function seen(state: WarotState, seat: Seat, held: Held, lane: Lane | null, you: Seat): SeenCard {
  const { marks, card } = held
  const isMine = seat === you
  const shown = !isMine && !isOpen(held) && lane !== null && you !== WATCHER ? shownBy(state, you, lane) : null
  const base = {
    shownBy: shown, shield: marks?.shield ?? 0, shieldFrom: nameable(marks?.shieldFrom, you),
    wounds: marks?.wounds ?? 0, frozen: marks?.frozen ?? 0, burning: marks?.burning === true, scented: lane !== null && state.players[other(seat)]?.scent === held.key,
    silent: marks?.noPerks === true,
    charged: marks?.effects?.some(({ item }) => item === 'storm') === true,
    raging: lane !== null && marks?.effects?.some(({ forces }) => forces) === true,
    taunting: marks?.taunting === true, bomb: marks?.bomb !== undefined, open: false, glowing: false, hidden: false, armed: false, lamb: false, was: null, two: null,
  }
  if (!isMine && !isOpen(held) && !shown) return { card: null, numbers: null, perks: [], ...base }
  const now = numbers(state.players, seat, held, lane)
  return {
    card,
    numbers: now && numbersFor(now, you),
    perks: perksOf(state.players[seat], held),
    ...base,
    open: isOpen(held),
    glowing: marks?.glowing === true,
    hidden: isMine && isHidden(held),
    armed: isMine && marks?.armed === true,
    lamb: isMine && marks?.lamb === true,
    was: isMine ? (marks?.was ?? null) : null,
    two: isMine ? (marks?.two ?? null) : null,
  }
}

/**
 * Between rounds everything a player still has is in the deck, except for what they keep in the hand after a draw both
 * agreed on. Jokers have no rank.
 */
const rankOf = ({ card }: Held) => ('rank' in card ? RANKS.indexOf(card.rank) : -1)
const ranksLeft = ({ deck, hand }: Player) => {
  const cards = [...deck, ...hand].map(({ card }) => card)
  return RANKS.map((rank) => cards.filter((card) => 'rank' in card && card.rank === rank).length)
}

function seenStep(state: WarotState, seat: Seat): SeenStep {
  const player = state.players[seat]
  const step = player.todo[0]
  if (step.type === 'takeBack') return { type: 'takeBack', cards: player.lost.filter((held) => comesUp(step, held)) }
  if (step.type === 'judge') return { type: 'judge', cards: state.players[other(seat)].deck.slice(0, JUDGED) }
  if ((step.type === 'pick' && step.free) || step.type === 'auction' || step.type === 'pack') return { ...step, left: ranksLeft(player) }
  if (step.type !== 'arrange') return step
  const { options, attaching } = step
  const left = ranksLeft(player)
  if (!attaching) return { type: 'arrange', options, attaching: null, left }
  const { tarot, slot, asks, answers } = attaching
  const perk = loosePerk(player, attaching.perk)!
  const asked = asks[answers.length]
  let ask: SeenAttaching['ask'] = null
  if (asked) {
    const old = findPerk(player, asked.old)!
    const given = asks.filter((other, i) => other.old === asked.old && answers[i] === 'new').length
    ask = { rank: asked.rank, old, oldIsLast: old.ranks.length - given === 1, newIsLast: ranksKept(perk, attaching).length === 1 }
  }
  return { type: 'arrange', options, left, attaching: { perk, tarot, slot, ask, destroys: isDecided(attaching) ? replaced(player, attaching) : null } }
}

const seenTome = (state: WarotState, seat: Seat, key: string): SeenTome => {
  const player = state.players[seat]
  const tome = goodsOf(player).tomes.find((one) => one.key === key)!
  return { key, id: tome.id, charges: chargesOf(player, tome), reason: castReason(state, seat, key), casts: isTheirTurn(state, seat) ? castsOf(state, seat, key) : [], ...(takesMany(tome.id) && { takesMany: true }) }
}
const isTheirTurn = (state: WarotState, seat: Seat) => state.phase === 'playing' && state.turn === seat && !state.pending
const castReason = (state: WarotState, seat: Seat, key: string) => (isTheirTurn(state, seat) ? castProblem(state, seat, key) : 'It is not your turn.')

/** What is in a pouch is only known to whoever laid it, until the lot is settled. Sight shows all of them on one lot. */
function seenAuction(state: WarotState, you: Seat): SeenAuction | null {
  const { auction } = state
  if (!auction) return null
  const { stage, lots, bidders, order, turn, laid, worth, settled } = auction
  const me: Player | undefined = state.players[you]
  return {
    stage, order, turn, laid, worth, settled,
    most: settingsOf(state).turn,
    bidders: bidders.map(({ ready, out }) => ({ ready, out })),
    fakes: bidders[you]?.fakes ?? 0,
    spoils: me ? goodsOf(me).spoils.map((id) => ({ id, reason: spoilProblem(state, you, id), aims: spoilAims(state, you, id) })) : [],
    lots: lots.map((lot) => {
      const { bids, sealed, tied, end, theirs, ...rest } = lot
      const mine = theirs?.[you]
      const isOpen = stage === 'over' || bidders[you]?.sees.includes(lot.key)
      return {
        ...rest,
        ...(mine && { ware: mine, isOwn: true as const }),
        least: minimumFor(auction, lot, you),
        bids: bids.map(({ by, gem, worth, open }) => (isOpen || open || by === you ? { by, gem, worth } : { by, gem: null, worth: null })),
        sealed: sealed ?? null,
        tied: tied === true,
        end: end ?? null,
      }
    }),
  }
}

function handUse(state: WarotState, seat: Seat, held: Held): HeldCard['use'] {
  const perk = handPerk(state, seat, held)
  if (!perk) return null
  const { side, lanes } = HAND_USES[PERKS[perk.id].handUse!]
  return { id: perk.id, cost: costOf(perk.id), side, lanes: lanes(state, seat), reason: handProblem(state, seat, held) }
}

function duringOf(cause: Cause): NonNullable<SeenChoice['during']> {
  const from = cause.by === 'fight' ? cause.move : cause.by === 'lash-out' ? cause : null
  return { by: cause.by, from: from && { seat: from.seat, lane: from.lane, target: from.target, ...('own' in from && from.own && { own: true as const }) } }
}

/** Someone else's choice says nothing about what it is: a Lamb is a secret. */
function seenPending(pending: Pending | null, you: Seat, showing: (shown: Shown[]) => Shown[]): SeenPending | null {
  if (pending?.type === 'choice') {
    const { seat, what, on, about, options, canSkip, shown, cards, task } = pending
    if (seat !== you) return { type: 'choice', seat, what: null, on: 'mine', about: null, options: [], canSkip: false, shown: showing(shown), during: null }
    return { type: 'choice', seat, what, on, about, options, canSkip, shown: showing(shown), ...(cards && { cards }), during: task.do === 'die' ? duringOf(task.cause) : null }
  }
  if (!pending || !('shown' in pending)) return pending
  const shown = showing(pending.shown)
  if (pending.type !== 'look' || !pending.spared || shown.every(({ card }) => card)) return { ...pending, shown }
  // With a Hidden card in the fight, nobody but its owner can tell why it did not die.
  const { spared: _, ...rest } = pending
  return { ...rest, shown }
}

/** Everything one player can see, and nothing else. For `WATCHER`, everything that both can. */
export function viewFor(state: WarotState, you: Seat, actions: WarotAction[]): WarotView {
  const { round, phase, opening, turn, turns, quiet, pending, winner, champion, had, wins } = state
  const before = phase === 'between' ? state.before : undefined
  const me: Player | undefined = state.players[you]
  const isWatching = you === WATCHER
  // Once a player has seen the cards, they are gone from their view, even while the other is still looking.
  // The cards of a fight are up for both, and so for whoever looks on, until both have seen them.
  const maySee = pending?.type !== 'look' || pending.seats.includes(you) || (isWatching && pending.why === 'fight')
  const showing = (shown: Shown[]) => (maySee ? shown.map((card) => shownFor(card, you)) : [])
  const busy = phase === 'arming' ? arming(state) : state.players.flatMap(({ todo }, seat) => (todo.length > 0 ? [seat] : []))
  const goods = me && goodsOf(me)
  const isMyMoment = phase === 'between' && actions.length > 0
  const ranks = phase === 'between' ? [] : litRanks(state)
  return {
    you: isWatching ? 0 : you,
    ...(isWatching && { watching: true }),
    hand: (me?.hand ?? []).map((held) => ({ key: held.key, ...seen(state, you, held, null, you), card: held.card, winded: held.marks?.winded ?? 0, use: handUse(state, you, held) })),
    laneKeys: (me?.lanes ?? []).map((held) => held?.key ?? null),
    forced: me && isTheirTurn(state, you) ? forced(state, you) : [],
    abilities: (me?.lanes ?? []).map((held, lane) =>
      me && held
        ? abilitiesOf(me, held).map((id) => {
            const { name, text, cost = {} } = ABILITIES[id]
            return { id, name, text, cost, takesTurn: takesTurn(state, you, lane, id), reason: abilityProblem(state, you, lane, id) }
          })
        : [],
    ),
    uses: (me?.tarots ?? []).flatMap(({ id }) => (USES[id] ? [{ id, cost: USES[id].cost ?? {}, reason: useProblem(state, you, id) }] : [])),
    slots: (me?.slots ?? []).map((key) => (key === null ? null : seenTome(state, you, key))),
    goods: { gems: goods?.gems ?? [], tomes: goods?.tomes ?? [], items: goods?.items ?? [], spoils: goods?.spoils ?? [] },
    own: me?.own ?? null,
    arming: me && phase === 'arming' && !me.chosen ? { most: settingsOf(state).wper, choices: allChoices(state, you) } : null,
    morph: me && planOf(me, 'morphing') ? { reason: isTheirTurn(state, you) ? morphProblem(state, you) : 'It is not your turn.' } : null,
    auction: seenAuction(state, you),
    players: state.players.map(({ name, deck, hand, lanes, lost, tarots, spare, mana, tower, sore, sparks, asksDraw, asleep, slots = [], plans = [], ground = null, smoke, goods }, seat) => ({
      name,
      cardsInDeck: deck.length,
      cardsInHand: hand.length,
      lanes: lanes.map((held, lane) => held && seen(state, seat, held, lane, you)),
      lost: lost.map((held) => (seat !== you && isHidden(held) ? null : held.card)),
      // What the other one chooses between rounds stays with them until both are done.
      ...(seat !== you && before ? before[seat] : { ...awake({ tarots, asleep }), spare }),
      // Not in use, so not for whoever only looks on.
      ...(isWatching && { spare: [] }),
      mana,
      tower,
      sore,
      sparks: sparks === true,
      asksDraw,
      asleep: asleep?.tarot.id ?? null,
      pouches: (goods?.gems.length ?? 0) + (state.auction && state.auction.stage !== 'over' ? state.auction.bidders[seat].fakes : 0),
      spoils: goods?.spoils.length ?? 0,
      spells: slots.filter((key) => key !== null).length,
      openHand: hand.filter((held) => 'rank' in held.card && ranks.includes(held.card.rank) && isOpen(held)).sort((a, b) => rankOf(a) - rankOf(b) || a.key.localeCompare(b.key)).map((held) => seen(state, seat, held, null, you)),
      banners: goods?.banners ?? [],
      plans,
      ground,
      smoke: smoke === true,
    })),
    round,
    phase,
    opening,
    turn,
    turns,
    quiet: Math.max(0, quiet),
    busy,
    step: isMyMoment ? seenStep(state, you) : null,
    pending: seenPending(pending, you, showing),
    winner,
    champion,
    had,
    wins,
    settings: settingsOf(state),
    actions,
    log: (before ? untold(state.log, you) : state.log).flatMap((entry) => logFor(entry, you) ?? []),
  }
}
