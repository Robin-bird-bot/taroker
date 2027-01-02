import { describe, expect, it } from 'vitest'
import type { RoundFacts } from '../../engine/facts'
import { playBotGame } from './bots'
import { cardsLeft } from './rounds'
import { boughtBy, LANE_RANKS, roundFacts } from './facts'
import { createGame, warot } from './rules'
import { STANDARD } from './settings'
import type { LogEntry } from './log'
import type { WarotState } from './state'
import { act, attack, pass, seen, table } from './testing'

const isOver = (state: WarotState | null) => state?.phase === 'roundEnd' || state?.phase === 'gameOver'
/** A whole game, with everything counted a second time from how things stood before and after each action. */
function checkGame(seed: number) {
  const all: RoundFacts[][] = [[], []]
  let before: WarotState | null = null
  let lost = [new Set<string>(), new Set<string>()]
  let turns = 0
  const wrong: string[] = []
  const check = (isFine: boolean, what: string) => void (!isFine && wrong.push(`seed ${seed}, ${what}`))
  const last = playBotGame(seed, (state) => {
    if (state.phase === 'playing' && before?.phase !== 'playing') {
      lost = [new Set(), new Set()]
      turns = state.log.filter(({ type }) => type === 'turn').length
    }
    if (!isOver(state)) state.players.forEach((player, seat) => before && player.lost.forEach(({ key }) => !before!.players[seat].lost.some((held) => held.key === key) && lost[seat].add(key)))
    if (isOver(state) && !isOver(before)) {
      for (const seat of [0, 1]) {
        const facts = roundFacts(state, seat)!
        const { did, used, lanes } = facts
        const where = `round ${facts.key}, seat ${seat}`
        all[seat].push(facts)
        check(facts.won === (state.winner === seat), `${where}: won`)
        check(did.left === undefined ? cardsLeft(state.players[seat]) === 0 : did.left === cardsLeft(state.players[seat]), `${where}: left`)
        // Cards on the discard pile at the last moment before the end, and those of the last action.
        const now = state.winner === seat ? state.players[seat].lost.filter(({ key }) => !before!.players[seat].lost.some((held) => held.key === key)).map(({ key }) => key) : []
        if (state.winner === seat) check((did.lost ?? 0) >= new Set([...lost[seat], ...now]).size && (did.lost === undefined) === (new Set([...lost[seat], ...now]).size === 0), `${where}: lost ${did.lost} and not ${[...lost[seat], ...now]}`)
        check((did.beaten ?? 0) >= (did.streak ?? 0) && (did.kings ?? 0) >= (did.ace ?? 0), `${where}: beaten`)
        check(lanes!.every(([rank, nth, lane]) => LANE_RANKS[rank] !== undefined && nth <= 3 && lane <= 2), `${where}: lanes`)
        check(used.tarot.length <= state.players[seat].tarots.length, `${where}: tarots`)
        const drawn = state.log.filter((line) => line.type === 'draw' && line.seat === seat).length
        check(all[seat].reduce((sum, each) => sum + (each.did.draws ?? 0), 0) === drawn, `${where}: draws`)
      }
      check((roundFacts(state, 0)!.did.turns ?? 0) === (roundFacts(state, 1)!.did.turns ?? 0), 'turns')
      check((roundFacts(state, 0)!.did.turns ?? 0) >= state.log.filter(({ type }) => type === 'turn').length - turns, 'turns of this round')
    }
    before = state
  }, createGame(['Bot 1', 'Bot 2'], seed, STANDARD))
  const count = (type: LogEntry['type'], seat: number, more: (line: never) => boolean = () => true) => last.log.filter((line) => line.type === type && 'seat' in line && line.seat === seat && more(line as never)).length
  for (const seat of [0, 1]) {
    const sum = (name: string) => all[seat].reduce((total, { did }) => total + (did[name] ?? 0), 0)
    check(sum('spells') === count('cast', seat), `seat ${seat}: spells`)
    check(sum('items') === count('item', seat, (line: { kept?: true }) => !line.kept), `seat ${seat}: items`)
    const bought = boughtBy(last.log, seat)
    check(sum('bids') === bought.bids.length, `seat ${seat}: bids`)
    check(all[seat].filter(({ won }) => won).length === last.wins[seat], `seat ${seat}: wins`)
    check(new Set(all[seat].map(({ key }) => key)).size === all[seat].length, 'keys')
  }
  expect(wrong).toEqual([])
  return all
}

describe('what a round was like', () => {
  it.each([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]])('agrees with whole games, seeds %i to %#', (...seeds) => {
    const rounds = (seeds as number[]).flatMap((seed) => checkGame(seed * 7907).flat())
    const sum = (name: string) => rounds.reduce((total, { did }) => total + (did[name] ?? 0), 0)
    for (const name of ['beaten', 'killed:cups', 'killed:wands', 'lost', 'turns', 'draws', 'spells', 'items', 'bids', 'kings']) expect(sum(name), name).toBeGreaterThan(0)
    expect(sum('beaten')).toBeLessThanOrEqual(['cups', 'wands', 'swords', 'pentagrams'].reduce((total, suit) => total + sum(`killed:${suit}`), 0))
  }, 120_000)

  /** Plays until the round is over: everybody draws, or attacks with what is given. */
  const end = (state: WarotState, winner: 0 | 1 | null): WarotState => ({ ...state, log: [{ type: 'round', round: 1, first: 0 } as LogEntry, ...state.log, { type: 'roundEnd', round: 1, winner } as LogEntry], phase: 'roundEnd', winner })
  it('a card that wins counts what it beats, by its suit, and an Ace that beats a King', () => {
    const state = seen(act(table({ lanes: ['AC', '2W', null] }, { lanes: ['KS', '5P', null], hand: ['3S'] }), attack(0, 0)))
    const facts = roundFacts(end(state, 0), 0)!
    expect(facts.did).toMatchObject({ beaten: 1, kings: 1, ace: 1, 'killed:cups': 1, streak: 1, 'hit:0': 1 })
    expect(facts.did.lost).toBeUndefined()
    expect(roundFacts(end(state, 0), 1)!.did).toMatchObject({ lost: 1 })
  })
  it('two cards that both die have beaten nobody, but each was killed by the other', () => {
    const state = seen(act(table({ lanes: ['7C', '2W', null], hand: ['2C'] }, { lanes: ['7W', '4S', null], hand: ['3S'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' }))
    const [mine, theirs] = [0, 1].map((seat) => roundFacts(end(state, null), seat)!.did)
    expect(mine).toMatchObject({ 'killed:cups': 1, lost: 1 })
    expect(theirs).toMatchObject({ 'killed:wands': 1, lost: 1 })
    expect([mine.beaten, theirs.beaten]).toEqual([undefined, undefined])
  })
  it('a turn that was used to draw is counted', () => {
    const state = pass(table({ lanes: ['7C', null, null], deck: ['9C', '8C'] }, { lanes: ['7S', null, null], deck: ['3S'] }))
    expect(roundFacts(end(state, 0), 0)!.did.draws).toBe(1)
    expect(roundFacts(end(state, 0), 1)!.did.draws).toBeUndefined()
  })
  it('no player is ever told which card is which in a fight', () => {
    const state = seen(act(table({ lanes: ['AC', '2W', null] }, { lanes: ['KS', '5P', null], hand: ['3S'] }), attack(0, 0)))
    expect(JSON.stringify(state.log)).toMatch(/"key"/)
    for (const seat of [0, 1]) for (const line of warot.viewFor(state, seat).log) if (line.type === 'fight') for (const side of line.sides) expect(side).not.toHaveProperty('key')
  })
})
