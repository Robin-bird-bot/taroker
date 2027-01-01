import { describe, expect, it } from 'vitest'
import { ONLINE, play } from './games'
import { badMove, keep, LONGEST_WORDS, MOST_KEPT, nameless, readBadMove, type BadMove, type Kept } from './badMoves'
import { Hub, tarokerBrain, warotBrain } from './hub.testing'

/** A room with one person who tests, or not, and computer players, some way into a game. */
function inGame(game: 'taroker' | 'warot', tests: boolean, settings: unknown = {}, steps = 400) {
  const hub = new Hub(game, 21, settings)
  const device = hub.join('Somebody Real', {}, game === 'taroker' ? tarokerBrain(3) : warotBrain(3), tests)
  hub.say(device, { type: 'start' })
  let left = steps
  try {
    hub.play(() => {
      if (--left === 0) throw new Error('enough')
    })
  } catch (error) {
    if ((error as Error).message !== 'enough') throw error
  }
  return { hub, device }
}

describe('the last moves of computer players', () => {
  for (const [what, game, settings] of [
    ['Taroker', 'taroker', {}],
    ['Warot', 'warot', { players: 2 }],
    ['a tournament', 'warot', { players: 4, others: 3 }],
  ] as const) {
    it(`are kept in a room of ${what}, and can be sent in with the whole position and nobody’s name`, () => {
      const { hub, device } = inGame(game, true, settings)
      hub.say(device, { type: 'moves' })
      const moves = device.moves!
      expect(moves.length).toBeGreaterThan(0)
      expect(moves.length).toBeLessThanOrEqual(MOST_KEPT)
      // Only where to look in the log: the device has that already.
      for (const move of moves) expect(Object.keys(move).sort()).toEqual(['from', 'id', 'seat', 'to'])
      hub.say(device, { type: 'badMove', id: moves[0].id, words: '  Why that?  ' })
      const [one] = hub.reports
      expect(one).toMatchObject({ game: hub.room!.game, words: 'Why that?', seat: moves[0].seat })
      expect(JSON.stringify(one)).not.toContain('Somebody Real')
      expect(readBadMove(JSON.parse(JSON.stringify(one)))).toEqual(one)
      // It is the position the move was made in: it can be made there.
      expect(ONLINE[one.game].apply(one.state as never, { ...one.action, seat: one.seat } as never)).toMatchObject({ ok: true })
    })
  }
  it('are not kept when nobody tests, and nobody can send anything in', () => {
    const { hub, device } = inGame('warot', false, { players: 2 })
    expect(hub.room!.play!.kept ?? []).toEqual([])
    hub.say(device, { type: 'badMove', id: 1, words: 'x' })
    hub.say(device, { type: 'badMove', id: 'x', words: {} })
    expect(hub.reports).toEqual([])
  })
})

describe('a move that is sent in', () => {
  const one: Omit<Kept, 'id'> = { seat: 1, from: 3, to: 4, state: { players: [{ name: 'Anna' }, { name: 'Ben' }, { name: 'Anna' }] }, memory: {}, action: { type: 'draw' } as never }
  it('has no names, and the same person is still the same', () => {
    expect(nameless(one.state)).toEqual({ players: [{ name: 'Player 1' }, { name: 'Player 2' }, { name: 'Player 1' }] })
  })
  it('is one of the last few, each with a number of its own', () => {
    let list: Kept[] = []
    for (let i = 0; i < 9; i++) list = keep(list, one)
    expect(list.map(({ id }) => id)).toEqual([4, 5, 6, 7, 8, 9])
    const large = { ...one, state: 'x'.repeat(600_000) }
    expect(keep(keep(list, large), large)).toHaveLength(1)
  })
  it('is not too long, and anything else is not taken', () => {
    const sent = badMove('warot', { ...one, id: 1 }, [], 'a'.repeat(900), '', '2027-01-01')
    expect(sent.words).toHaveLength(LONGEST_WORDS)
    expect(readBadMove(sent)).toEqual(sent)
    for (const bad of [null, 'x', {}, { ...sent, game: 'chess' }, { ...sent, state: null }, { ...sent, seat: 'x' }, { ...sent, version: 'x'.repeat(99) }, { ...sent, best: 'none' }]) expect(readBadMove(bad)).toBeNull()
  })
})

/*
 * Every bad move that was fetched with `npm run badmoves` is played again here. `verdict` says what became of it:
 * null while nobody has looked at it, "fixed" when that move must not be made there any more, or why it was right after all.
 */
const REPORTED = import.meta.glob('../../docs/bots/bad-moves/*.json', { eager: true, import: 'default' }) as Record<string, BadMove & { verdict: string | null }>
describe('the bad moves that were reported', () => {
  it('can all still be read', () => {
    for (const one of Object.values(REPORTED)) expect(readBadMove(one)).not.toBeNull()
  })
  for (const [file, { verdict, game, state, seat, memory, action }] of Object.entries(REPORTED)) {
    if (verdict !== 'fixed') continue
    it(`${file.split('/').at(-1)} is not made again`, () => {
      for (let seed = 1; seed <= 5; seed++) expect(play(ONLINE[game], state as never, seat, memory as never, seed).action).not.toEqual(action)
    })
  }
})
