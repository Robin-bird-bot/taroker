import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { withDecks } from '../../games/warot/decks'
import { goodsOf } from '../../games/warot/goods'
import { createGame, warot } from '../../games/warot/rules'
import { NORMAL } from '../../games/warot/settings'
import type { Lot, WarotState } from '../../games/warot/state'
import { anyDeck } from '../../games/warot/testing'
import { newLot } from '../../games/warot/wares'
import { auctionInfo, type AuctionScene } from './auction/auctionData'
import { isItemEntry, itemLine } from './itemLines'
import { WareCard } from './pieces/Ware'

/** An auction with one lot of every kind, in which player 1 has laid a gem on everything. */
function auction(): WarotState {
  let state = createGame(['You', 'Ash'], 5, withDecks(NORMAL), [anyDeck(1), anyDeck(2)])
  state = {
    ...state, before: undefined, round: 1,
    players: state.players.map((player) => ({ ...player, todo: [{ type: 'auction' }, { type: 'settled' }], goods: { ...goodsOf(player), gems: [25] } })),
    auction: { stage: 'bidding', lots: [], order: [0, 1], turn: 0, laid: 0, worth: null, minimum: 0, settled: [], bidders: [0, 1].map(() => ({ ready: true, out: false, fakes: 0, minimum: 0, sees: [] })) },
  }
  for (const kind of ['perk', 'tarot', 'spell', 'item', 'pack'] as const) {
    const [lot, next] = newLot(state, kind)
    state = { ...next, auction: { ...next.auction!, lots: [...next.auction!.lots, { ...lot, minimum: 0, bids: [{ by: 1, gem: 25, worth: 25 }] } as Lot] } }
  }
  return state
}
const pass = (state: WarotState, seat: number) => {
  const result = warot.applyAction(state, { type: 'pass', seat })
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const PEOPLE = [0, 1].map((color) => ({ name: '', character: color ? 'sun' : 'moon', color: color ? 'red' : 'blue', back: 'stars' })) as never
const infoFor = (state: WarotState, seat: number) => auctionInfo(warot.viewFor(state, seat) as AuctionScene, PEOPLE)

describe('an auction when everyone has brought a deck', () => {
  const before = auction()
  const after = pass(pass(before, 0), 1)
  it('shows everybody the card from their own deck, with a picture of it', () => {
    for (const seat of [0, 1]) {
      const { lots } = infoFor(before, seat)
      expect(lots.map(({ isOwn }) => isOwn)).toEqual([true, true, true, true, false])
      for (const { ware, name } of lots) {
        expect(ware).not.toHaveProperty('each')
        expect(name).not.toMatch(/^An? /)
        expect(renderToStaticMarkup(<WareCard ware={ware} />)).toContain('<')
      }
    }
  })
  it('shows only the kind of what somebody else has won, from behind', () => {
    const [lost, won] = [infoFor(after, 0), infoFor(after, 1)]
    expect(lost.lots.slice(0, 4).map(({ ware, name }) => [ware, name])).toEqual([[{ each: 'perk' }, 'A perk'], [{ each: 'tarot' }, 'A Tarot'], [{ each: 'spell' }, 'A spell'], [{ each: 'item' }, 'A War item']])
    for (const { ware, name } of lost.lots.slice(0, 4)) expect(renderToStaticMarkup(<WareCard ware={ware} />)).toMatch(new RegExp(`aria-label="${name}"`, 'i'))
    expect(won.lots.map(({ ware }) => ware)).toEqual(infoFor(before, 1).lots.map(({ ware }) => ware))
  })
  it('says in the log what you won, and of the others only the kind', () => {
    const linesFor = (seat: number) => {
      const view = warot.viewFor(after, seat)
      return view.log.filter(isItemEntry).filter(({ type }) => type === 'lot').map((entry) => itemLine(view, entry).text)
    }
    expect(linesFor(0).slice(0, 4)).toEqual(['Ash won a perk for 25', 'Ash won a Tarot for 25', 'Ash won a spell for 25', 'Ash won a War item for 25'])
    expect(linesFor(1).slice(0, 4).join()).not.toMatch(/won an? /)
  })
})
