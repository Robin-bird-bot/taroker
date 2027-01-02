import { expect, it } from 'vitest'
import { nameless, readBadMove, type BadMove } from './badMoves'
import { ONLINE, play } from './games'

it('a position has no names, and the same person is still the same', () => {
  const hands = [{ name: 'Full House' }]
  expect(nameless({ players: [{ name: 'Anna', hands }, { name: 'Ben' }, { name: 'Anna' }], by: { name: 'Ben' } })).toEqual({ players: [{ name: 'Player 1', hands }, { name: 'Player 2' }, { name: 'Player 1' }], by: { name: 'Player 2' } })
})

/*
 * Every bad move that `npm run reports` has fetched is played again here. `verdict` says what became of it: null while nobody
 * has looked at it, "fixed" when that move must not be made there any more, or why it was right after all.
 */
const REPORTED = import.meta.glob('../../docs/bots/bad-moves/*.json', { eager: true, import: 'default' }) as Record<string, BadMove & { verdict: string | null }>
it('the bad moves that were reported can all still be read', () => {
  for (const one of Object.values(REPORTED)) expect(readBadMove(one)).not.toBeNull()
})
for (const [file, { verdict, game, state, seat, memory, action }] of Object.entries(REPORTED)) {
  if (verdict !== 'fixed') continue
  it(`${file.split('/').at(-1)} is not made again`, () => {
    for (let seed = 1; seed <= 5; seed++) expect(play(ONLINE[game], state as never, seat, memory as never, seed).actions.at(-1)).not.toEqual(action)
  })
}
