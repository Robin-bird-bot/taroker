import { GAMES, VERSION, type Game } from '../data'
import shop from '../data/shop.json'
import { counted, isDone, newBoard, newWeek, onBoard, sundayOf, toCollect, type Board } from './bounties'
import { COPIES, isCard, startOf, type CardKey } from './cards'
import { nameColorOf, tasksCounted, tasksOf, type TaskCounts } from './colors'
import { readDecks, type DeckBox } from './decks'
import { DAY_PACK, drawPack, packOf, singlesOf, type Chance, type Drawn } from './packs'
import { isPart, type Part } from './page'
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
  /** Every look they own, such as `golden:tarot:sun`, which one a card wears, such as `golden`, and those they have never put on. */
  looks: { own: string[]; worn: Worn; fresh: string[] }
  /** Special colours they own, and the one their name has now. */
  colors: string[]
  color: string | null
  /** Nothing for a game: they have only the deck everybody begins with. */
  decks: Partial<Record<Game, DeckBox>>
  stats: Record<Game, Stats>
  tasks: TaskCounts
  board: Board
  /** The bounties of the week. */
  weekly: Board
  /** How many packs of the day they have bought today. */
  dayPacks: number
  /** When they have looked at the bounties last, as a day, and how many games they had played when they were in the shop. */
  looked: { bounties: number; shop: number }
  /** A pack that is waiting for them to choose what to keep. */
  open: { pack: string; drawn: Drawn[]; keep: number } | null
  /** Games played alone are paid up to this moment, see `isTooSoon`. */
  paidUntil: number
  /** The version whose news they have looked at last. Empty for somebody from before there were any. */
  seen: string
  /** Parts of their profile page that others do not see. */
  hidden: Part[]
}
export const newProfile = (now: number, day: number): Profile => ({
  version: PROFILE_VERSION, made: now, tickets: shop.tickets.start, earned: 0, cards: {}, looks: { own: [], worn: {}, fresh: [] }, colors: [], color: null,
  decks: {}, stats: { taroker: newStats(), warot: newStats() }, tasks: {}, board: newBoard(day), weekly: newWeek(day),
  dayPacks: 0, looked: { bounties: 0, shop: 0 }, open: null, paidUntil: now - HEAD_START, seen: VERSION, hidden: [],
})
/** A profile from an older version, in the form it has now. What it did not have yet begins anew, and nothing is lost. */
export function completed(profile: Profile): Profile {
  const { looks } = profile
  return {
    ...newProfile(profile.made, profile.board.day), ...profile, version: PROFILE_VERSION, seen: profile.seen ?? '',
    // Nobody knows whether they have ever worn the golden ones they have.
    looks: { ...looks, fresh: looks.fresh ?? looks.own.filter((look) => !Object.entries(looks.worn).some(([card, worn]) => look === `${worn}:${card}`)) },
    stats: { taroker: { ...newStats(), ...profile.stats.taroker }, warot: { ...newStats(), ...profile.stats.warot } },
  }
}
/** How many games they have played to the end. */
export const gamesIn = ({ stats }: Pick<Profile, 'stats'>) => GAMES.flatMap((game) => [...stats[game].people.games, ...stats[game].bots.games]).reduce((sum, each) => sum + each, 0)
/** How many copies of a card somebody has. */
export const copiesOf = ({ cards }: Pick<Profile, 'cards'>, key: CardKey) => Math.min(COPIES, startOf(key) + (cards[key] ?? 0))

/** What a device, or a room, can ask for. */
export type Ask =
  /** Nothing but the newest state. With it a profile begins, and a new day. */
  | { do: 'hello'; day: number }
  | { do: 'played'; played: Played }
  | { do: 'collect'; bounty: string; day: number }
  | { do: 'buy'; pack: string; day: number }
  /** One of the four cards of the day. */
  | { do: 'card'; card: CardKey; day: number }
  /** Which ones they keep, by their places. */
  | { do: 'choose'; keep: number[] }
  | { do: 'unlock'; color: string }
  | { do: 'color'; color: string | null }
  | { do: 'wear'; card: CardKey; look: string | null }
  | { do: 'decks'; game: Game; box: DeckBox }
  /** They have looked at what is new. */
  | { do: 'seen'; version: string }
  /** They are at the bounty board or in the shop. */
  | { do: 'looked'; at: 'bounties' | 'shop'; day: number }
  /** Whether others see this part of their profile page. */
  | { do: 'hide'; part: Part; isHidden: boolean }

/** What came of a request. `no` says why nothing happened. */
export type Answer = {
  no?: 'poor' | 'nothing' | 'waiting' | 'early' | 'soldOut' | 'unknown'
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
  const isNewWeek = sundayOf(to) > profile.weekly.day
  const pay = [profile.board, ...(isNewWeek ? [profile.weekly] : [])].flatMap(toCollect).reduce((sum, bounty) => sum + bounty.pay, 0)
  const next = { ...earn(profile, pay), board: newBoard(to), dayPacks: 0, ...(isNewWeek && { weekly: newWeek(to) }) }
  return [next, pay > 0 ? { tickets: { bounties: pay } } : {}]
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
  const weekly = game.day >= profile.weekly.day ? counted(profile.weekly, game) : profile.weekly
  const done = [[profile.board, board], [profile.weekly, weekly]].flatMap(([before, now]) => onBoard(now).filter((bounty) => isDone(now, bounty) && !isDone(before, bounty)).map(({ id }) => id))
  const next: Profile = {
    ...earn(profile, sumOf(tickets)), paidUntil, board, weekly,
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
  const won = new Set<string>()
  for (const { card, golden } of drawn) {
    if (copiesOf({ cards }, card) < COPIES) cards[card] = (cards[card] ?? 0) + 1
    if (golden && !profile.looks.own.includes(`golden:${card}`)) won.add(`golden:${card}`)
  }
  const { own, fresh } = profile.looks
  return { ...profile, cards, looks: { ...profile.looks, own: [...own, ...won], fresh: [...fresh, ...won] } }
}
function buy(before: Profile, ask: Extract<Ask, { do: 'buy' }>, { now, chance }: Around): Result {
  const [profile, turned] = turnedTo(before, ask.day, now)
  const pack = packOf(ask.pack)
  if (!pack) return [profile, { ...turned, no: 'unknown' }]
  const isOfDay = pack.id === DAY_PACK.pack
  if (isOfDay && profile.dayPacks >= DAY_PACK.perDay) return [profile, { ...turned, no: 'soldOut' }]
  if (profile.open) return [profile, { ...turned, no: 'waiting' }]
  if (profile.tickets < pack.price) return [profile, { ...turned, no: 'poor' }]
  const drawn = drawPack(pack, (key) => copiesOf(profile, key), profile.board.day, chance)
  if (drawn.length === 0) return [profile, { ...turned, no: 'nothing' }]
  const paid = { ...profile, tickets: profile.tickets - pack.price, dayPacks: profile.dayPacks + (isOfDay ? 1 : 0) }
  const isChoice = drawn.length > pack.keep
  return [isChoice ? { ...paid, open: { pack: pack.id, drawn, keep: pack.keep } } : given(paid, drawn), { ...turned, drawn, ...(isChoice && { keep: pack.keep }) }]
}
function buyCard(before: Profile, { card, day }: Extract<Ask, { do: 'card' }>, now: number): Result {
  const [profile, turned] = turnedTo(before, day, now)
  const no = (why: Answer['no']): Result => [profile, { ...turned, no: why }]
  const single = shop.open.daily ? GAMES.flatMap((game) => singlesOf(game, profile.board.day)).find((each) => each.card === card) : undefined
  if (!single) return no('unknown')
  if (copiesOf(profile, card) >= COPIES) return no('nothing')
  if (profile.tickets < single.price) return no('poor')
  return [given({ ...profile, tickets: profile.tickets - single.price }, [{ card }]), { ...turned, drawn: [{ card }] }]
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
      const name = ask.bounty.endsWith('-weekly') ? 'weekly' : 'board'
      const board = profile[name]
      const bounty = toCollect(board).find(({ id }) => id === ask.bounty)
      if (!bounty || ask.day !== board.day) return no('unknown')
      return [{ ...earn(profile, bounty.pay), [name]: { ...board, paid: [...board.paid, bounty.id] } }, { tickets: { bounties: bounty.pay } }]
    }
    case 'buy': return buy(profile, ask, around)
    case 'card': return buyCard(profile, ask, around.now)
    case 'choose': return choose(profile, ask.keep)
    case 'unlock': return unlock(profile, ask.color)
    case 'color': return ask.color === null || profile.colors.includes(ask.color) ? [{ ...profile, color: ask.color }, {}] : no('unknown')
    case 'wear': {
      const { [ask.card]: _, ...worn } = profile.looks.worn
      if (ask.look === null) return [{ ...profile, looks: { ...profile.looks, worn } }, {}]
      if (!profile.looks.own.includes(`${ask.look}:${ask.card}`)) return no('unknown')
      return [{ ...profile, looks: { ...profile.looks, worn: { ...worn, [ask.card]: ask.look }, fresh: profile.looks.fresh.filter((look) => look !== `${ask.look}:${ask.card}`) } }, {}]
    }
    case 'seen': return [profile.seen === ask.version ? profile : { ...profile, seen: ask.version }, {}]
    case 'hide': {
      const hidden = profile.hidden.filter((part) => part !== ask.part)
      return [{ ...profile, hidden: ask.isHidden ? [...hidden, ask.part] : hidden }, {}]
    }
    case 'looked': {
      const [now, turned] = turnedTo(profile, ask.day, around.now)
      const looked = { ...now.looked, [ask.at]: ask.at === 'shop' ? gamesIn(now) : now.board.day }
      return [looked[ask.at] === now.looked[ask.at] ? now : { ...now, looked }, turned]
    }
    case 'decks': return [{ ...profile, decks: { ...profile.decks, [ask.game]: ask.box } }, {}]
  }
}
/** What a device can work out by itself, before the server has answered. Nothing is spent without the server. */
export const isForeseeable = ({ do: what }: Ask) => what !== 'buy' && what !== 'card' && what !== 'choose' && what !== 'unlock'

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
    case 'card': return isDay && isCard(ask.card) ? { do: 'card', card: ask.card, day: ask.day as number } : null
    case 'choose': return Array.isArray(ask.keep) && ask.keep.length <= 10 && ask.keep.every(Number.isInteger) ? { do: 'choose', keep: ask.keep as number[] } : null
    case 'unlock': return isText(ask.color) ? { do: 'unlock', color: ask.color } : null
    case 'seen': return isText(ask.version) ? { do: 'seen', version: ask.version } : null
    case 'looked': return isDay && (ask.at === 'bounties' || ask.at === 'shop') ? { do: 'looked', at: ask.at, day: ask.day as number } : null
    case 'hide': return isPart(ask.part) ? { do: 'hide', part: ask.part, isHidden: ask.isHidden === true } : null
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
