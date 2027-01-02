import { VERSION, type Game } from '../data'
import shop from '../data/shop.json'
import { bountiesOf, counted, isDone, newBoard, toCollect, type Board } from './bounties'
import { COPIES, isCard, startOf, type CardKey } from './cards'
import { nameColorOf, tasksCounted, tasksOf, type TaskCounts } from './colors'
import { readDecks, type DeckBox } from './decks'
import { drawPack, packOf, type Chance, type Drawn } from './packs'
import { readPlayed, type Played } from './played'
import { newStats, withPlayed, type Stats } from './stats'

/*
 * Everything somebody owns and has done: their profile. It lives on the server, in an object of its own, and every device
 * keeps a copy. This file says what each request does to it. The server asks it with real luck, and the device asks it as
 * well, for requests that are still on their way, so that both always agree. See docs/SHOP.md, "Where things are kept".
 */

export const PROFILE_VERSION = 1
/** Which look each card wears, such as `golden`. Cards that are not in it look the way they always do. */
export type Worn = Partial<Record<CardKey, string>>
export interface Profile {
  version: number
  /** When it was made. */
  made: number
  tickets: number
  /** All tickets ever earned by playing. What they began with is not among them. */
  earned: number
  /** Cards beyond those everybody begins with. */
  cards: Partial<Record<CardKey, number>>
  /** Every look they own, such as `golden:tarot:sun`, and which one a card wears, such as `golden`. */
  looks: { own: string[]; worn: Worn }
  /** Special colours they own, and the one their name has now. */
  colors: string[]
  color: string | null
  /** Nothing for a game: they have only the deck everybody begins with. */
  decks: Partial<Record<Game, DeckBox>>
  stats: Record<Game, Stats>
  tasks: TaskCounts
  board: Board
  /** A pack that is waiting for them to choose what to keep. */
  open: { pack: string; drawn: Drawn[]; keep: number } | null
  /** Games played alone are paid up to this moment, see `isTooSoon`. */
  paidUntil: number
  /** The version whose news they have looked at last. Empty for somebody from before there were any. */
  seen: string
}
export const newProfile = (now: number, day: number): Profile => ({
  version: PROFILE_VERSION, made: now, tickets: shop.tickets.start, earned: 0, cards: {}, looks: { own: [], worn: {} }, colors: [], color: null,
  decks: {}, stats: { taroker: newStats(), warot: newStats() }, tasks: {}, board: newBoard(day), open: null, paidUntil: now - HEAD_START, seen: VERSION,
})
/** How many copies of a card somebody has. */
export const copiesOf = ({ cards }: Pick<Profile, 'cards'>, key: CardKey) => Math.min(COPIES, startOf(key) + (cards[key] ?? 0))

/** What a device, or a room, can ask for. */
export type Ask =
  /** Nothing but the newest state. With it a profile begins, and a new day. */
  | { do: 'hello'; day: number }
  | { do: 'played'; played: Played }
  | { do: 'collect'; bounty: string; day: number }
  | { do: 'buy'; pack: string; day: number }
  /** Which ones they keep, by their places. */
  | { do: 'choose'; keep: number[] }
  | { do: 'unlock'; color: string }
  | { do: 'color'; color: string | null }
  | { do: 'wear'; card: CardKey; look: string | null }
  | { do: 'decks'; game: Game; box: DeckBox }
  /** They have looked at what is new. */
  | { do: 'seen'; version: string }

/** What came of a request. `no` says why nothing happened. */
export type Answer = {
  no?: 'poor' | 'nothing' | 'waiting' | 'early' | 'unknown'
  /** What was earned, and for what. */
  tickets?: { finish?: number; win?: number; rival?: number; bounties?: number }
  /** Bounties that were finished just now. */
  done?: string[]
  /** What was in the pack. With `keep` they still have to choose. */
  drawn?: Drawn[]
  keep?: number
}
export type Result = [profile: Profile, answer: Answer]

/** A room has seen the game itself. Games somebody played alone are taken at their word. */
export type From = 'device' | 'room'
export interface Around {
  now: number
  chance: Chance
  from: From
}

const DAY = 864e5
/** The day it can be at most anywhere on Earth. A clock that is ahead gets no bounties early. */
const latestDay = (now: number) => Math.floor((now + 14 * 36e5) / DAY)

/** Turns to a new day. What was finished and never collected is paid. An earlier day changes nothing. */
function turnedTo(profile: Profile, day: number, now: number): Result {
  const to = Math.min(day, latestDay(now))
  if (!(to > profile.board.day)) return [profile, {}]
  const pay = toCollect(profile.board).reduce((sum, bounty) => sum + bounty.pay, 0)
  return [{ ...earn(profile, pay), board: newBoard(to) }, pay > 0 ? { tickets: { bounties: pay } } : {}]
}
const earn = (profile: Profile, tickets: number): Profile => ({ ...profile, tickets: profile.tickets + tickets, earned: profile.earned + tickets })

// ---------- Games that somebody played alone ----------

/** So many games alone are paid at most: one a minute since the last ones. Ranked will need more than this, and it goes here. */
const EACH_GAME = 60_000
const HEAD_START = 2 * EACH_GAME
/** When the next game can be paid, or null if it is too soon for another one. */
function nextPay(profile: Profile, now: number): number | null {
  const next = Math.max(profile.paidUntil, now - DAY) + EACH_GAME
  return next <= now + HEAD_START ? next : null
}

const { finishGame, winGame, strongestOpponent: RIVALS, warotForTwo } = shop.tickets
const RIVAL_PAY = { easy: RIVALS.easyBot, normal: RIVALS.normalBot, hard: RIVALS.hardBot, people: RIVALS.person }
/** What a game brings, without the bounties. Only one that came to its end. Warot for two brings more for everything, each rounded up from a half. */
export function payFor({ game, end }: Pick<Played, 'game' | 'end'>): NonNullable<Answer['tickets']> {
  if (!end) return {}
  const times = game === 'warot' && !end.isTournament ? warotForTwo : 1
  const pay = (amount: number) => Math.round(amount * times)
  return { finish: pay(finishGame), ...(end.won && { win: pay(winGame) }), ...(RIVAL_PAY[end.vs] > 0 && { rival: pay(RIVAL_PAY[end.vs]) }) }
}
const sumOf = (tickets: NonNullable<Answer['tickets']>) => Object.values(tickets).reduce((sum, each) => sum + each, 0)

function played(before: Profile, game: Played, { now, from }: Around): Result {
  const [profile, turned] = turnedTo(before, game.day, now)
  let { paidUntil } = profile
  if (from === 'device' && game.end) {
    const next = nextPay(profile, now)
    if (next === null) return [profile, { ...turned, no: 'early' }]
    paidUntil = next
  }
  const tickets = payFor(game)
  // A report from a day that is over still counts for everything else.
  const board = game.day >= profile.board.day ? counted(profile.board, game) : profile.board
  const done = bountiesOf(board.day).filter((bounty) => isDone(board, bounty) && !isDone(profile.board, bounty)).map(({ id }) => id)
  const next: Profile = {
    ...earn(profile, sumOf(tickets)), paidUntil, board,
    stats: { ...profile.stats, [game.game]: withPlayed(profile.stats[game.game], game) },
    tasks: tasksCounted(profile.tasks, game),
  }
  const all = { ...turned.tickets, ...tickets }
  return [next, { ...(Object.keys(all).length > 0 && { tickets: all }), ...(done.length > 0 && { done }) }]
}

// ---------- Spending ----------

/** Puts cards from a pack to the others. Never more of one than somebody can have. */
function given(profile: Profile, drawn: readonly Drawn[]): Profile {
  const cards = { ...profile.cards }
  const own = new Set(profile.looks.own)
  for (const { card, golden } of drawn) {
    if (copiesOf({ cards }, card) < COPIES) cards[card] = (cards[card] ?? 0) + 1
    if (golden) own.add(`golden:${card}`)
  }
  return { ...profile, cards, looks: { ...profile.looks, own: [...own] } }
}
function buy(before: Profile, ask: Extract<Ask, { do: 'buy' }>, { now, chance }: Around): Result {
  const [profile, turned] = turnedTo(before, ask.day, now)
  const pack = packOf(ask.pack)
  if (!pack || pack.soldOut) return [profile, { ...turned, no: 'unknown' }]
  if (profile.open) return [profile, { ...turned, no: 'waiting' }]
  if (profile.tickets < pack.price) return [profile, { ...turned, no: 'poor' }]
  const drawn = drawPack(pack, (key) => copiesOf(profile, key), profile.board.day, chance)
  if (drawn.length === 0) return [profile, { ...turned, no: 'nothing' }]
  const paid = { ...profile, tickets: profile.tickets - pack.price }
  const isChoice = drawn.length > pack.keep
  return [isChoice ? { ...paid, open: { pack: pack.id, drawn, keep: pack.keep } } : given(paid, drawn), { ...turned, drawn, ...(isChoice && { keep: pack.keep }) }]
}
function choose(profile: Profile, keep: number[]): Result {
  const { open } = profile
  const places = [...new Set(keep)]
  if (!open || places.length !== open.keep || !places.every((at) => open.drawn[at])) return [profile, { no: 'unknown' }]
  const drawn = places.map((at) => open.drawn[at])
  return [{ ...given(profile, drawn), open: null }, { drawn }]
}
function unlock(profile: Profile, id: string): Result {
  const color = nameColorOf(id)
  if (!color || color.price === null || profile.colors.includes(id)) return [profile, { no: 'unknown' }]
  if (tasksOf(color, profile).some(({ done, times }) => done < times)) return [profile, { no: 'early' }]
  if (profile.tickets < color.price) return [profile, { no: 'poor' }]
  return [{ ...profile, tickets: profile.tickets - color.price, colors: [...profile.colors, id] }, {}]
}

// ---------- Everything ----------

/** What a request does. Nothing else ever changes a profile. */
export function asked(profile: Profile, ask: Ask, around: Around): Result {
  const no = (why: Answer['no']): Result => [profile, { no: why }]
  switch (ask.do) {
    case 'hello': return turnedTo(profile, ask.day, around.now)
    case 'played': return played(profile, ask.played, around)
    case 'collect': {
      const bounty = toCollect(profile.board).find(({ id }) => id === ask.bounty)
      if (!bounty || ask.day !== profile.board.day) return no('unknown')
      return [{ ...earn(profile, bounty.pay), board: { ...profile.board, paid: [...profile.board.paid, bounty.id] } }, { tickets: { bounties: bounty.pay } }]
    }
    case 'buy': return buy(profile, ask, around)
    case 'choose': return choose(profile, ask.keep)
    case 'unlock': return unlock(profile, ask.color)
    case 'color': return ask.color === null || profile.colors.includes(ask.color) ? [{ ...profile, color: ask.color }, {}] : no('unknown')
    case 'wear': {
      const { [ask.card]: _, ...worn } = profile.looks.worn
      if (ask.look === null) return [{ ...profile, looks: { ...profile.looks, worn } }, {}]
      if (!profile.looks.own.includes(`${ask.look}:${ask.card}`)) return no('unknown')
      return [{ ...profile, looks: { ...profile.looks, worn: { ...worn, [ask.card]: ask.look } } }, {}]
    }
    case 'seen': return [profile.seen === ask.version ? profile : { ...profile, seen: ask.version }, {}]
    case 'decks': return [{ ...profile, decks: { ...profile.decks, [ask.game]: ask.box } }, {}]
  }
}
/** What a device can work out by itself, before the server has answered. Nothing is spent without the server. */
export const isForeseeable = ({ do: what }: Ask) => what !== 'buy' && what !== 'choose' && what !== 'unlock'

/** Reads a request as it came in. Null if it is none. */
export function readAsk(from: unknown): Ask | null {
  if (typeof from !== 'object' || from === null) return null
  const ask = from as Record<string, unknown>
  const isDay = Number.isInteger(ask.day)
  const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 40
  switch (ask.do) {
    case 'hello': return isDay ? { do: 'hello', day: ask.day as number } : null
    case 'played': {
      const game = readPlayed(ask.played)
      return game && { do: 'played', played: game }
    }
    case 'collect': return isDay && isText(ask.bounty) ? { do: 'collect', bounty: ask.bounty, day: ask.day as number } : null
    case 'buy': return isDay && isText(ask.pack) ? { do: 'buy', pack: ask.pack, day: ask.day as number } : null
    case 'choose': return Array.isArray(ask.keep) && ask.keep.length <= 10 && ask.keep.every(Number.isInteger) ? { do: 'choose', keep: ask.keep as number[] } : null
    case 'unlock': return isText(ask.color) ? { do: 'unlock', color: ask.color } : null
    case 'seen': return isText(ask.version) ? { do: 'seen', version: ask.version } : null
    case 'color': return ask.color === null || isText(ask.color) ? { do: 'color', color: ask.color } : null
    case 'wear': return isCard(ask.card) && (ask.look === null || isText(ask.look)) ? { do: 'wear', card: ask.card, look: ask.look } : null
    case 'decks': {
      if (ask.game !== 'taroker' && ask.game !== 'warot') return null
      const box = readDecks(ask.game, ask.box)
      return box && { do: 'decks', game: ask.game, box }
    }
    default: return null
  }
}
