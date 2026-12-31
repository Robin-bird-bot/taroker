import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { betweenRounds } from '../../../games/warot/rounds'
import { createGame, warot, type WarotAction } from '../../../games/warot/rules'
import type { Offer, WarotState } from '../../../games/warot/state'
import { act, perk, table } from '../../../games/warot/testing'
import { screenFor, SHAPES, type Shape } from '../../table/screen'
import { NOTHING, tableData, type ArrangeInfo } from '../tableData'
import { PerkScreen } from './PerkScreen'
import { sizesFor, slotWidth } from './sizes'

const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }

/** You have the Sun, with a perk in its slot for Swords, and Justice. You can still take one of these. */
function choosing(offers: Offer[] | null, spare: string[] = []): WarotState {
  const between = betweenRounds({ ...table({ lanes: ['KS'] }, { lanes: ['3C'] }), phase: 'roundEnd', winner: 0 })
  const tarots = [{ id: 'sun' as const, perks: [perk('strong 9'), null] }, { id: 'justice' as const, perks: [null] }]
  return { ...between, players: between.players.map((player, seat) => (seat === 0 ? { ...player, tarots, spare: spare.map(perk), todo: [{ type: 'arrange', options: offers, attaching: null }] } : player)) }
}
const dataOf = (state: WarotState) => tableData(warot.viewFor(state, 0), NOTHING, [], false)
/** The screen as it is drawn when it opens. Cards to choose from are still face down then. */
function draw(state: WarotState, shape: Shape = 'computer') {
  const data = dataOf(state)
  return renderToStaticMarkup(<PerkScreen title="Tarots and perks" player={data.players.you} arranging={data.step as ArrangeInfo} onArrange={() => true} screen={SCREENS[shape]} />)
}
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0

describe('the screen for taking a card and placing perks', () => {
  const offers: Offer[] = [{ perk: perk('strong 8') }, { perk: perk('mine 5') }, { tarot: 'moon' }]

  it('is one screen: the choices, your Tarots with their slots, and your loose perks', () => {
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      const page = draw(choosing(offers, ['mine 6']), shape)
      expect([count(page, /class="option /g), count(page, /data-own=/g), count(page, /class="own-slot /g), count(page, /class="own-perk /g)]).toEqual([3, 2, 3, 1])
      expect(page).toContain('>Take</button>')
      expect(page).not.toContain('Your Tarots')
    }
  })
  it('says Ready once a card is taken, and not while there are four Tarots', () => {
    const state = act(choosing(offers, ['mine 6']), { type: 'pick', seat: 0, option: 0 })
    expect(dataOf(state).step).toMatchObject({ type: 'arrange', title: 'Tarots and perks', options: null, mustDelete: false })
    expect(draw(state)).toContain('>Ready</button>')
    const four = choosing(null)
    four.players[0] = { ...four.players[0], tarots: (['sun', 'justice', 'moon', 'star'] as const).map((id) => ({ id, perks: [] })) }
    expect(dataOf(four).step).toMatchObject({ mustDelete: true })
    expect(draw(four)).toContain('disabled="">Ready</button>')
  })
  it('marks a perk that fits an empty slot, but not one that could only replace another', () => {
    const marks = (state: WarotState) => count(draw(state), /class="fits-mark"/g)
    // The Swords slot of the Sun is taken, and Justice has one for Swords as well.
    expect(marks(choosing(null, ['mine 6']))).toBe(1)
    const full = act(choosing(null, ['mine 6', 'mine 4']), { type: 'attach', seat: 0, perk: 'mine 6', tarot: 'justice', slot: 0 })
    expect(marks(full)).toBe(0)
  })
  it('has no marks where Tarots are only looked at', () => {
    const { players } = dataOf(choosing(null, ['mine 6']))
    const page = renderToStaticMarkup(<PerkScreen title="Your Tarots" player={players.you} screen={SCREENS.computer} onClose={() => {}} />)
    expect(page).not.toContain('fits-mark')
    expect(page).toContain('>Close</button>')
  })
  it('asks which perk keeps a number, also for one that is not taken yet', () => {
    const state = act(choosing([{ perk: perk('mine 9') }]), { type: 'attach', seat: 0, perk: 'mine 9', tarot: 'justice', slot: 0 })
    const page = draw(state)
    expect(page).toContain('Which perk keeps the 9s?')
    expect(page).toContain('Cancel')
    expect(dataOf(act(state, { type: 'cancel', seat: 0 })).step).toMatchObject({ options: [{ perk: { key: 'mine 9' } }] })
  })
  it('is gone once you are ready, and says that the other player is still choosing', () => {
    const ready: WarotAction = { type: 'ready', seat: 0 }
    const { step, message } = dataOf(act(choosing(null, ['mine 6']), ready))
    expect([step, message]).toEqual([null, { text: 'Ash is choosing', answers: [], timer: null }])
  })
  it('says so when the other player’s Judgement discards one of your cards meanwhile', () => {
    const lost = betweenRounds({ ...table({ lanes: ['KS'], deck: ['QC', '5S', '6S'] }, { lanes: ['3C'], tarots: ['judgement'] }), phase: 'roundEnd', winner: 0, log: [{ type: 'roundEnd', round: 1, winner: 0 }] })
    const none = act(lost, { type: 'judge', seat: 1, card: null })
    const state = act(lost, { type: 'judge', seat: 1, card: lost.players[0].deck[0].key })
    expect([lost, none, state].map((each) => (dataOf(each).step as ArrangeInfo).news)).toEqual([null, null, "Ash's Judgement discarded your Queen of Cups."])
    expect(draw(state)).toContain('Judgement discarded your Queen of Cups.')
  })
  it('has your deck by rank on every screen, dim where nothing is left', () => {
    const state = choosing(offers)
    const { left } = dataOf(state).step as ArrangeInfo
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      const page = draw(state, shape)
      expect(count(page, /class="deck-rank /g)).toBe(13)
      expect(count(page, /class="deck-rank none/g)).toBe(left!.filter((cards) => cards === 0).length)
      // A little card for each one, and none of them lit while nothing is picked.
      expect(count(page, /<i><\/i>/g)).toBe(left!.reduce((sum, cards) => sum + cards))
      expect(page).not.toContain('any-lit')
    }
  })
  it('lights the rank that two perks want', () => {
    const page = draw(act(choosing([{ perk: perk('mine 9') }]), { type: 'attach', seat: 0, perk: 'mine 9', tarot: 'justice', slot: 0 }))
    expect(count(page, /class="deck-rank (none )? ?lit/g)).toBe(1)
    expect(page).toMatch(/lit" role="img" aria-label="9: 0"/)
  })
  it('leaves your deck out where Tarots are only looked at, and before the first round', () => {
    const { players } = dataOf(choosing(null, ['mine 6']))
    expect(renderToStaticMarkup(<PerkScreen title="Your Tarots" player={players.you} screen={SCREENS.computer} onClose={() => {}} />)).not.toContain('deck-rank')
    const start = createGame(['You', 'Ash'], 3)
    expect(dataOf(start).step).toMatchObject({ title: 'Choose a Tarot', left: null })
    expect(draw(start)).not.toContain('deck-rank')
  })
  it('has large slots, also for three of them, that never lie over each other', () => {
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      for (const tarots of [1, 2, 3, 4]) {
        for (const options of [0, 3, 5]) {
          const sizes = sizesFor(shape, tarots, options, 0)
          for (const slots of [1, 2, 3]) expect(slotWidth(sizes, slots) * slots + 1.1 * (slots - 1)).toBeLessThanOrEqual(sizes.place + 0.001)
          expect(slotWidth(sizes, 1)).toBe(sizes.slot)
          expect(sizes.slot / sizes.tarot).toBeGreaterThan(0.5)
        }
      }
    }
  })
})
