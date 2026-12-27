/** Checks whole games between bots. The tests share it, so that they can run several parts at the same time. */
import { expect } from 'vitest'
import { playBotGame } from './bots'
import type { FightEntry, LogEntry } from './log'
import { MANA_LIMIT, manaHeld } from './mana'
import { legalActions, warot } from './rules'
import { DECK_SIZE, PERK_IDS, TAROT_IDS, type WarotState } from './state'
import { everyCard } from './testing'

/** What a player may never read in the log about the other one. */
function checkLog(raw: LogEntry[], read: LogEntry[], you: number) {
  const secrets = raw.filter((entry) => entry.type === 'armed' && entry.seat !== you)
  expect(read).toHaveLength(raw.length - secrets.length)
  const kept = raw.filter((entry) => !secrets.includes(entry))
  read.forEach((entry, i) => {
    const full = kept[i]
    if (entry.type === 'fight' && full.type === 'fight') {
      entry.sides.forEach((side, n) => {
        if (full.sides[n].unseen && side.seat !== you) expect([side.card, side.numbers]).toEqual([null, null])
        for (const change of side.numbers?.changes ?? []) expect(change.unseenBy).toBeUndefined()
      })
      for (const { seat, hidden, card } of entry.lost) if (hidden && seat !== you) expect(card).toBeNull()
    }
    if (!('seat' in entry) || entry.seat === you) return
    if (entry.type === 'play' && !entry.open) expect(entry.card).toBeNull()
    if (entry.type === 'draw') expect(entry.cards.every((card) => card === null)).toBe(true)
    if (entry.type === 'marked') expect(entry.card).toBeNull()
    if (entry.type === 'ability' && entry.ability === 'two') expect(entry.became).toBeNull()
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

/** The same game, but with something else for every card of theirs that this player may not see. */
function otherwise(state: WarotState, you: number): WarotState {
  const theirs = 1 - you
  const change = <T extends { card: unknown }>(held: T) => ({ ...held, card: { rank: 'A' as const, suit: 'wands' as const } })
  const players = state.players.map((player, seat) =>
    seat === theirs
      ? { ...player, hand: player.hand.map(change), deck: player.deck.map(change), lanes: player.lanes.map((held) => held && change(held)), lost: player.lost.map((held) => (held.marks?.hidden ? change(held) : held)) }
      : player,
  )
  return { ...state, players }
}

const doneIn = (log: LogEntry[]) =>
  log.flatMap((entry): string[] => {
    if (entry.type === 'took') return 'tarot' in entry.offer ? [entry.offer.tarot] : []
    if (entry.type === 'attached') return [entry.perk.id]
    if (entry.type === 'swap' || entry.type === 'armed' || entry.type === 'reaped' || entry.type === 'sacrifice' || entry.type === 'shuffled' || entry.type === 'tookBack' || entry.type === 'judged') return [entry.type]
    if (entry.type !== 'fight') return []
    return [entry.how, entry.shield && 'shield hit', entry.mine && 'mine exploded', entry.scout && 'scout lived', entry.lost.some(({ back }) => back) && 'came back'].filter((what) => typeof what === 'string')
  })
const EVERYTHING = [
  ...TAROT_IDS, ...PERK_IDS, 'swap', 'armed', 'reaped', 'sacrifice', 'shuffled', 'tookBack', 'judged',
  'attack', 'justice', 'lash-out', 'shield hit', 'mine exploded', 'scout lived', 'came back',
]

/** Plays these games. They all finish, nothing is ever wrong on the way, and everything in the game is used. */
export function checkGames(from: number, to: number) {
  const used = new Set<string>()
  let rounds = 0
  let turns = 0
  for (let i = from; i < to; i++) {
    let read = 0
    const isClose = i % 25 === 0
    const game = playBotGame(i * 7919, (state) => {
      for (const { mana } of state.players) if (Math.min(...Object.values(mana)) < 0 || manaHeld(mana) > MANA_LIMIT) throw new Error(`Wrong mana: ${JSON.stringify(mana)}`)
      for (const entry of state.log.slice(read)) if (entry.type === 'fight') checkNumbers(entry)
      read = state.log.length
      for (const seat of [0, 1]) {
        const keys = everyCard(state, seat).map(({ key }) => key)
        if (keys.length !== DECK_SIZE || new Set(keys).size !== DECK_SIZE) throw new Error(`Player ${seat} has ${keys.length} cards`)
      }
      if (!isClose) return
      // Someone who has to do something always can. Saved as text and read back, it is the same game.
      for (const seat of [0, 1]) expect(legalActions(state, seat).length > 0).toBe(warot.waitingFor(state).includes(seat))
      expect(JSON.parse(JSON.stringify(state))).toEqual(state)
      for (const you of [0, 1]) {
        const view = warot.viewFor(state, you)
        checkLog(state.log.slice(-6), view.log.slice(-6 + state.log.slice(-6).filter((entry) => entry.type === 'armed' && entry.seat !== you).length), you)
        // A card of theirs that lies open can show what the card next to it does to its numbers.
        const hasOpen = state.players[1 - you].lanes.some((held) => held?.marks?.glowing)
        if (!hasOpen && view.step?.type !== 'judge') expect(JSON.stringify(warot.viewFor(otherwise(state, you), you))).toBe(JSON.stringify(view))
      }
    })
    expect(game.phase).toBe('gameOver')
    for (const what of doneIn(game.log)) used.add(what)
    rounds += game.round
    turns += game.turns
  }
  expect(EVERYTHING.filter((what) => !used.has(what))).toEqual([])
  expect(rounds / (to - from)).toBeGreaterThan(4)
  expect(rounds / (to - from)).toBeLessThan(9)
  expect(turns / (to - from)).toBeLessThan(150)
}
