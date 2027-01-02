/** Checks whole games between bots. The tests share it, so that they can run several parts at the same time. */
import { expect } from 'vitest'
import { playBotGame, WILD } from './bots'
import { isOpen } from './cards'
import { shownBy } from './eyes'
import type { FightEntry, LogEntry } from './log'
import { manaHeld } from './mana'
import { shuffle } from '../../engine/random'
import { fits, newTarot, ranksFor } from './picks'
import { createGame, legalActions, warot } from './rules'
import { CARDS_ONLY, perksIn, tarotsIn } from './settings'
import { filled, withPlayer, type WarotState } from './state'
import { everyCard } from './testing'

const [TAROTS, PERKS] = [tarotsIn(CARDS_ONLY), perksIn(CARDS_ONLY)]

/** Something the other player did that this one is never told about: only mana goes down. */
const isUntold = (entry: LogEntry, you: number) => 'seat' in entry && entry.seat !== you && (entry.type === 'armed' || (entry.type === 'perk' && entry.perk?.id === 'mighty'))
/** Something they chose between rounds. That is told when the next one begins. */
const isLater = (entry: LogEntry, you: number) => 'seat' in entry && entry.seat !== you && ['took', 'attached', 'deleted'].includes(entry.type)
/** The newest entries in the log that this player is told about. */
const toldOf = ({ log, phase }: WarotState, you: number) => log.slice(-6).filter((entry) => !isUntold(entry, you) && !(phase === 'between' && isLater(entry, you)))

/** What a player may never read in the log about the other one. */
function checkLog(state: WarotState, log: LogEntry[], you: number) {
  const kept = toldOf(state, you)
  const read = log.slice(log.length - kept.length)
  read.forEach((entry, i) => {
    const full = kept[i]
    if (entry.type === 'fight' && full.type === 'fight') {
      entry.sides.forEach((side, n) => {
        const was = full.sides[n]
        const isKnown = side.seat === you || was.open || full.lost.some((dead) => dead.seat === was.seat && dead.lane === was.lane)
        if (side.seat !== you && (was.unseen || !isKnown)) expect([side.card, side.numbers, side.perks]).toEqual([null, null, []])
        for (const change of side.numbers?.changes ?? []) expect(change.unseenBy).toBeUndefined()
      })
      for (const { seat, hidden, card } of entry.lost) if (hidden && seat !== you) expect(card).toBeNull()
    }
    if (!('seat' in entry) || entry.seat === you) return
    if (entry.type === 'play' && !entry.open) expect(entry.card).toBeNull()
    if (entry.type === 'draw') expect(entry.cards.every((card) => card === null)).toBe(true)
    if (entry.type === 'marked') expect(entry.card).toBeNull()
    if (entry.type === 'ability' && entry.ability === 'two') expect(entry.became).toBeNull()
    if (entry.type === 'swap') expect(entry.in.card).toBeNull()
    if (entry.type === 'turnedBack') expect([entry.from, entry.into]).toEqual([null, null])
    if (entry.type === 'perk') {
      expect(entry.perk?.id).not.toBe('lamb')
      if (entry.perk && !['taunt', 'time-bomb', 'devouring'].includes(entry.perk.id)) expect(entry.cards.every(({ card }) => card === null)).toBe(true)
      if (!entry.perk) expect(entry).toEqual({ type: 'perk', seat: entry.seat, perk: null, lane: null, cards: [] })
    }
  })
}

/** The start of each number and everything that changed it add up to the number that was used. */
function checkNumbers({ sides, shield, winner, why }: FightEntry) {
  for (const { numbers } of sides) {
    if (!numbers) continue
    const { start, attack, defense, changes } = numbers
    expect(changes.reduce((sum, change) => sum + change.attack, start)).toBe(attack)
    expect(changes.reduce((sum, change) => sum + change.defense, start)).toBe(defense)
    expect(Math.min(attack, defense)).toBeGreaterThanOrEqual(0)
  }
  const [attacker, defender] = sides.map(({ numbers }) => numbers)
  if (why === 'numbers' && attacker) expect(winner).toBe(attacker.attack > defender!.defense ? 'attacker' : 'defender')
  if (shield && attacker) expect(shield.broke).toBe(attacker.attack >= shield.value)
}

/** Whether a card of theirs may show in numbers that this player can see: on a card of theirs that lies open or that Hunter or Doomsayer shows, or, with a Tyrant, on any. */
export function shows(state: WarotState, you: number): boolean {
  const { lanes, tarots } = state.players[1 - you]
  return lanes.some((held, lane) => held && (isOpen(held) || shownBy(state, you, lane))) || tarots.some(({ perks }) => perks.some((perk) => perk?.id === 'tyrant'))
}

/** The same game, but with something else for every card of theirs that this player may not see. */
export function otherwise(state: WarotState, you: number): WarotState {
  const theirs = 1 - you
  const change = <T extends { card: unknown }>(held: T) => ({ ...held, card: { rank: 'A' as const, suit: 'wands' as const } })
  const players = state.players.map((player, seat) =>
    seat === theirs
      ? { ...player, hand: player.hand.map((held) => (isOpen(held) ? held : change(held))), deck: player.deck.map(change), lanes: player.lanes.map((held) => held && change(held)), lost: player.lost.map((held) => (held.marks?.hidden ? change(held) : held)) }
      : player,
  )
  return { ...state, players }
}

/** A game where both have three Tarots from the start, with a perk in every slot, so that many of them meet. */
export function fullStart(seed: number): WarotState {
  let state = createGame(['Bot 1', 'Bot 2'], seed, CARDS_ONLY)
  for (const seat of [0, 1]) {
    const [ids, next] = shuffle(TAROTS, state.seed)
    state = { ...state, seed: next }
    const tarots = ids.slice(0, CARDS_ONLY.most).map(newTarot)
    const taken = new Set<string>()
    for (const { id, perks } of tarots) {
      perks.forEach((_, slot) => {
        const [able, after] = shuffle(PERKS.filter((perk) => fits(perk, id, slot) && ranksFor(perk).some((rank) => !taken.has(rank))), state.seed)
        if (able.length === 0) return
        const [ranks, last] = shuffle(ranksFor(able[0]).filter((rank) => !taken.has(rank)), after)
        perks[slot] = { key: `perk-${state.made}`, id: able[0], ranks: ranks.slice(0, 2) }
        for (const rank of perks[slot].ranks) taken.add(rank)
        state = { ...state, seed: last, made: state.made + 1 }
      })
    }
    state = withPlayer(state, seat, { tarots })
  }
  return state
}

const doneIn = (log: LogEntry[]) =>
  log.flatMap((entry): string[] => {
    if (entry.type === 'took') return 'tarot' in entry.offer ? [entry.offer.tarot] : []
    if (entry.type === 'attached') return [entry.perk.id]
    if (entry.type === 'perk') return entry.perk ? [`used ${entry.perk.id}`] : []
    if (entry.type === 'roundEnd') return entry.draw ? [`draw ${entry.draw}`] : []
    if (entry.type === 'swap' || entry.type === 'bomb' || entry.type === 'turnedBack' || entry.type === 'armed' || entry.type === 'reaped' || entry.type === 'sacrifice' || entry.type === 'shuffled' || entry.type === 'tookBack' || entry.type === 'judged') return [entry.type]
    if (entry.type !== 'fight') return []
    return [entry.how, entry.shield && 'shield hit', entry.mine && 'mine exploded', entry.scout && 'scout lived', entry.kamikaze && 'kamikaze', entry.why === 'missed' && 'missed', entry.why === 'cautious' && 'cautious', entry.lost.some(({ back }) => back) && 'came back', entry.lost.some(({ instead }) => instead !== undefined) && 'lamb died'].filter((what) => typeof what === 'string')
  })
/** Everything that happens again and again. A copy that lives long enough to turn back, a Time Bomb that lives long enough to go off, a Lamb that dies for another card, and a Shapeshifter or Subterfuge that is used are rare, and have tests of their own. */
const EVERYTHING = [
  ...TAROTS, ...PERKS, 'swap', 'armed', 'reaped', 'sacrifice', 'shuffled', 'tookBack', 'judged',
  'attack', 'justice', 'lash-out', 'ranged', 'counter', 'shield hit', 'mine exploded', 'scout lived', 'came back',
  'kamikaze', 'missed', 'cautious', 'hunter shows', 'doomsayer shows', 'asked intel',
  ...['lamb', 'backup', 'bodyguard', 'devouring', 'demoralizing', 'knight', 'mighty', 'organize', 'time-bomb', 'taunt', 'shield-pack'].map((id) => `used ${id}`),
]

/** Plays these games. They all finish, nothing is ever wrong on the way, and everything in the game is used. */
export function checkGames(from: number, to: number) {
  const used = new Set<string>()
  let games = 0
  let rounds = 0
  let turns = 0
  for (let i = from; i < to; i++) {
    let read = 0
    const isClose = i % 25 < 2
    // Every other game starts with perks everywhere.
    const isFull = i % 2 === 1
    const game = playBotGame(i * 7919, (state) => {
      for (const { mana } of state.players) if (Math.min(...Object.values(mana)) < 0 || manaHeld(mana) > CARDS_ONLY.mana) throw new Error(`Wrong mana: ${JSON.stringify(mana)}`)
      for (const entry of state.log.slice(read)) if (entry.type === 'fight') checkNumbers(entry)
      read = state.log.length
      if (state.pending?.type === 'choice') used.add(`asked ${state.pending.what}`)
      for (const seat of [0, 1]) {
        for (const lane of filled(state.players[1 - seat])) {
          const by = shownBy(state, seat, lane)
          if (by) used.add(`${by.id} shows`)
        }
        const keys = everyCard(state, seat).map(({ key }) => key)
        if (keys.length !== CARDS_ONLY.deck || new Set(keys).size !== CARDS_ONLY.deck) throw new Error(`Player ${seat} has ${keys.length} cards`)
        // A 2 that was used is only something else while the round goes on.
        const { deck, lost } = state.players[seat]
        if ((state.phase === 'playing' ? [...deck, ...lost] : everyCard(state, seat)).some(({ marks }) => marks?.two)) throw new Error('A 2 did not turn back')
      }
      if (!isClose) return
      // Someone who has to do something always can. Saved as text and read back, it is the same game.
      for (const seat of [0, 1]) expect(legalActions(state, seat).length > 0).toBe(warot.waitingFor(state).includes(seat))
      expect(JSON.parse(JSON.stringify(state))).toEqual(state)
      for (const you of [0, 1]) {
        const view = warot.viewFor(state, you)
        checkLog(state, view.log, you)
        if (!shows(state, you) && view.step?.type !== 'judge') expect(JSON.stringify(warot.viewFor(otherwise(state, you), you))).toBe(JSON.stringify(view))
      }
    }, isFull ? fullStart(i) : createGame(['Bot 1', 'Bot 2'], i * 7919, CARDS_ONLY), WILD)
    expect(game.phase).toBe('gameOver')
    for (const what of doneIn(game.log)) used.add(what)
    if (isFull) continue
    games += 1
    rounds += game.round
    turns += game.turns
  }
  expect(EVERYTHING.filter((what) => !used.has(what))).toEqual([])
  expect(rounds / games).toBeGreaterThan(4)
  expect(rounds / games).toBeLessThan(9)
  expect(turns / games).toBeLessThan(150)
}
