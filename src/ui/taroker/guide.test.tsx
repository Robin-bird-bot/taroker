import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ConstellationId } from '../../games/taroker/constellations'
import { HAND, HANDS, rankPoints } from '../../games/taroker/hands'
import { taroker } from '../../games/taroker/rules'
import { scoreHand } from '../../games/taroker/scoring'
import type { TarokerState } from '../../games/taroker/state'
import { altarWith, hold, QUIET, throughAltar } from '../../games/taroker/testing'
import { screenFor } from '../table/screen'
import { exampleOf, partsOfHand } from './examples'
import { HandGuide } from './HandGuide'
import { heldHands } from './picks'
import { sceneOf, viewOf } from './sight'

const nothing = () => {}
const holding = (text: string, sky: ConstellationId = QUIET) => hold(throughAltar(altarWith([], { sky })), 0, text)
const heldBy = (state: TarokerState) => heldHands(viewOf(sceneOf(taroker.viewFor(state, 0))))
const totals = (state: TarokerState) => Object.fromEntries([...heldBy(state)].map(([hand, { total }]) => [hand, total]))

describe('examples of hands', () => {
  it.each(HANDS.map(({ id }) => id))('%s: always that hand and nothing better, without the same card twice', (hand) => {
    for (let i = 0; i < 200; i++) {
      const cards = exampleOf(hand)
      expect(scoreHand(cards)).toMatchObject({ hand, total: cards.reduce((sum, { rank }) => sum + rankPoints(rank), HAND[hand].bonus as number) })
      expect(new Set(cards.map(({ rank, suit }) => rank + suit)).size).toBe(HAND[hand].cards)
      expect(partsOfHand(hand, cards).flat().sort()).toEqual(cards.map((_, at) => at))
    }
  })
  it('light up by rank, one by one or all together', () => {
    const [house, straight, flush] = (['full-house', 'straight', 'flush'] as const).map((hand) => partsOfHand(hand, exampleOf(hand)))
    expect(house).toEqual([[0, 1, 2], [3, 4]])
    expect(straight).toEqual([[4], [3], [2], [1], [0]])
    expect(flush).toEqual([[0, 1, 2, 3, 4]])
  })
})

describe('what you hold', () => {
  it('is the best of each kind of hand', () => {
    const state = holding('9c 9s 9w 4c 4p Kc 2s')
    expect(totals(state)).toEqual({ 'full-house': 43, 'three-of-a-kind': 27, 'two-pair': 26, pair: 18, 'high-card': 13 })
  })
  it('with a Joker, the same cards can be more than one kind', () => {
    expect([...heldBy(holding('9c 9s 4c 4p *')).keys()].sort()).toEqual(['full-house', 'high-card', 'pair', 'three-of-a-kind', 'two-pair'])
  })
  it('follows the Constellation: only flushes under the Ascended dog', () => {
    expect([...heldBy(holding('5c 6c 7c 8c Kc 5s', 'canis-major-ascended')).keys()]).toEqual(['flush'])
  })
})

describe('the hand guide', () => {
  const drawn = (state: TarokerState, canTake = true) => renderToStaticMarkup(<HandGuide scene={sceneOf(taroker.viewFor(state, 0))} screen={screenFor(1440, 900)} canTake={canTake} onTake={nothing} onClose={nothing} />)
  it('opens on the best hand you hold, with a star for each kind', () => {
    const html = drawn(holding('9c 9s 9w 4c 4p Kc 2s'))
    expect(html).toMatch(/<h2>Full House<\/h2><p>3 of one rank, 2 of another<\/p>/)
    expect(html.match(/You have it/g)).toHaveLength(5)
    expect(html).toContain('Your hand')
  })
  it('opens on the Royal Flush when you hold nothing at all', () => {
    const html = drawn(holding(''))
    expect(html).toContain('<h2>Royal Flush</h2>')
    expect(html).not.toContain('Your hand')
  })
  it('shows what you hold outside your turn too, but does not pick it', () => {
    expect(drawn(holding('9c 9s'), false)).toMatch(/<button disabled="">Your hand/)
  })
})