import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { chooseMove, newMemory, playBotGame, quickly, watch } from '../../games/warot/bots'
import { newTarot } from '../../games/warot/picks'
import { deal } from '../../games/warot/rounds'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import { NORMAL } from '../../games/warot/settings'
import type { WarotState } from '../../games/warot/state'
import { shownBy } from '../../games/warot/eyes'
import { isOpen } from '../../games/warot/cards'
import { act, attack, card, choose, playCard, seen, table, use, useHand, useTarot } from '../../games/warot/testing'
import { playingCardName } from '../cards/catalogue'
import { personAt, sitDown, withNames, type Guest } from '../table/people'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { auctionInfo } from './auction/auctionData'
import { WarotTable } from './layouts/WarotTable'
import { placesFor } from './layouts/places'
import { warLog, type LogFight, type LogLine } from './logData'
import { askFor, openTome } from './casting'
import { aimAction, attackAction, LOOK_TIME, nextLane, NOTHING, tableData, type Selection, type TableActions, type TableData } from './tableData'

const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  pick: nothing, quickPlace: () => false, arrange: nothing, timeUp: nothing, hold: nothing, tapLane: nothing, lift: nothing, place: nothing, confirm: nothing, attack: nothing, use: nothing,
  useTarot: nothing, usePlan: nothing, arm: nothing, openTome: nothing, closeTome: nothing, cast: nothing, draw: nothing, askDraw: nothing, answer: nothing, next: nothing, openPanel: nothing, openTarots: nothing, leave: nothing,
}
const dataOf = (state: WarotState, more: Partial<Selection> = {}, busy = false) => tableData(warot.viewFor(state, 0), { ...NOTHING, ...more }, [], busy)
const draw = (data: TableData, shape: Shape = 'computer') =>
  renderToStaticMarkup(<WarotTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0

/** Both have taken their first Tarot, and the opening cards are being put down. */
const opening = (seed = 3) => {
  let state = createGame(['You', 'Ash'], seed, { ...NORMAL, field: 0 })
  for (const seat of [0, 1]) state = act(state, { type: 'pick', seat, option: 0 })
  return state
}
const targets = (data: TableData) => data.lanes.filter((lane) => lane.isTarget).map(({ side, lane }) => `${side} ${lane}`)
const lines = (state: WarotState) => warLog(warot.viewFor(state, 0)).flatMap(({ items }) => items)
const said = (state: WarotState) => lines(state).flatMap((item) => (item.kind === 'line' ? [(item as LogLine).text] : []))
const fights = (state: WarotState) => lines(state).filter((item): item is LogFight => item.kind === 'fight')

describe('a card that a finger put in a lane', () => {
  const state = () => table({ lanes: ['9C', null, null], hand: ['3C', '7S'] }, { lanes: ['4C', '8S', null] })
  const wait = { card: '0-1', side: 'you', lane: 1 } as const
  it('waits there with a Confirm button beside it, out of the hand, and the other open lanes stay lit', () => {
    const data = dataOf(state(), { wait })
    expect(data.lanes.find(({ waits }) => waits)).toMatchObject({ side: 'you', lane: 1, waits: '0-1', card: { name: '3 of Cups' }, isTarget: false })
    expect(data.hand.map(({ id }) => id)).toEqual(['0-2'])
    expect(targets(data)).toEqual(['you 2'])
    expect(data.confirm).toEqual({ side: 'you', lane: 1 })
    for (const shape of EVERY_SHAPE) expect(draw(data, shape)).toContain('>Confirm</button>')
    // Nothing has happened in the game yet.
    expect(draw(dataOf(state()))).not.toContain('Confirm')
  })
  it('lights every open lane for a card in focus, and shows nothing to confirm while something is played out', () => {
    expect(targets(dataOf(state(), { held: '0-2' }))).toEqual(['you 1', 'you 2'])
    expect(dataOf(state(), { wait }, true).confirm).toBeNull()
  })
  it('stays in the hand when only its perk is used on the lane', () => {
    const data = dataOf(table({ lanes: ['9C', '5W'], hand: ['AW'], perks: ['subterfuge A'] }, { lanes: ['4C'] }), { wait: { card: '0-2', side: 'you', lane: 1 } })
    expect(data.hand.map(({ id, picked }) => [id, picked])).toEqual([['0-2', true]])
    expect(data.lanes.find(({ waits }) => waits)?.card?.name).toContain('5 of Wands')
  })
})

describe.each(EVERY_SHAPE)('the Warot table on a %s screen', (shape) => {
  it('begins a round with empty lanes, seven cards, and the next lane outlined', () => {
    const state = opening()
    const data = dataOf(state)
    const html = draw(data, shape)
    expect(count(html, /class="lane-empty"/g)).toBe(data.lanes.length)
    expect(count(html, /class="fan-card/g)).toBe(7)
    expect(data.lanes.filter(({ isNext }) => isNext).map(({ side, lane }) => `${side} ${lane}`)).toEqual(['you 0'])
  })
  it('shows your cards in play and only the backs of theirs', () => {
    const html = draw(dataOf(table({ lanes: ['9C', 'KS', null] }, { lanes: ['3W', 'AC', 'J1'] })), shape)
    expect(html).toContain('Your left lane: 9 of Cups')
    expect(html).toContain('Your right lane: empty')
    expect(count(html, /Their \w+ lane: Face-down card/g)).toBe(3)
    for (const hidden of ['3 of Wands', 'Ace of Cups', 'Joker', 'wands-3', 'cups-A', 'joker-1']) expect(html).not.toContain(hidden)
  })
  it.each([3, 4])('keeps every card of %i lanes on the table, clear of each other', (lanes) => {
    const screen = SCREENS[shape]
    const places = placesFor(screen, lanes)
    for (const side of ['you', 'them'] as const) {
      for (let lane = 0; lane < lanes; lane++) {
        const { left, top, width, height } = places.lane(side, lane)
        expect(left).toBeGreaterThan(places.side)
        expect(left + width).toBeLessThan(screen.width - places.side)
        expect(top).toBeGreaterThan(places.top)
        expect(top + height!).toBeLessThan(screen.height - places.bottom)
        if (lane < lanes - 1) expect(places.lane(side, lane + 1).left).toBeGreaterThan(left + width)
      }
    }
    const [mine, theirs] = [places.lane('you', 0), places.lane('them', 0)]
    expect(mine.top).toBeGreaterThan(theirs.top + theirs.height! + 2)
  })
  it('has a place for each Tarot, a bar of four mana for both, and a Use button', () => {
    const state = table({ lanes: ['9C'], hand: ['4C'], tarots: ['death', 'sun'], mana: { red: 2, blue: 1 } }, { lanes: ['3C'], tarots: ['world'] })
    const data = dataOf(state)
    const html = draw(data, shape)
    for (const id of ['death', 'sun', 'world']) expect(html).toContain(`data-owned="${id}"`)
    expect(data.players.you.mana).toHaveLength(3)
    expect(count(html, /\/mana-(r|b|w|none)\.png" alt=""/g)).toBeGreaterThanOrEqual(8)
    expect(data.uses).toMatchObject([{ id: 'death', reason: null }])
  })
})

describe('what can be done on the Warot table', () => {
  const fight = table({ lanes: ['9C', '2C', null], hand: ['4C'] }, { lanes: ['3C', null, 'KC'] })
  const [mine] = fight.players[0].hand.map(({ key }) => key)

  it('lights up every card a picked card can hit, and the empty lanes a card from the hand can go in', () => {
    expect(targets(dataOf(fight))).toEqual([])
    expect(targets(dataOf(fight, { lane: 0 }))).toEqual(['them 0', 'them 2'])
    expect(targets(dataOf(fight, { hand: mine }))).toEqual(['you 2'])
    expect(targets(dataOf(fight, { held: mine }))).toEqual(['you 2'])
    expect(targets(dataOf(fight, { lane: 0 }, true))).toEqual([])
    expect(targets(dataOf({ ...fight, turn: 1 }, { lane: 0 }))).toEqual([])
  })
  it('puts Use on a picked card that has an ability, and on no other', () => {
    const uses = (more: Partial<Selection>) => dataOf(fight, more).lanes.flatMap((lane) => lane.uses.map(({ id }) => id))
    expect(uses({})).toEqual([])
    expect(uses({ lane: 0 })).toEqual([])
    expect(uses({ lane: 1 })).toEqual(['two'])
  })
  it('gives a perk with a price its button, and says why it cannot be used yet', () => {
    const mineOf = (red: number) => table({ lanes: ['8C'], perks: ['mine 8'], mana: { red } }, { lanes: ['3C'] })
    const [poor] = dataOf(mineOf(1), { lane: 0 }).lanes.flatMap(({ uses }) => uses)
    const [rich] = dataOf(mineOf(2), { lane: 0 }).lanes.flatMap(({ uses }) => uses)
    expect(poor.reason).toBeTruthy()
    expect(rich).toMatchObject({ id: 'mine', reason: null })
  })
  it('puts opening cards in the outlined lane, which can be another one', () => {
    const view = warot.viewFor(opening(), 0)
    expect(nextLane(view, NOTHING)).toBe(0)
    expect(nextLane(view, { ...NOTHING, next: 2 })).toBe(2)
    const placed = warot.viewFor(act(opening(), { type: 'play', seat: 0, card: view.hand[0].key, lane: 0 }), 0)
    expect(nextLane(placed, NOTHING)).toBe(1)
    expect(nextLane(placed, { ...NOTHING, next: 0 })).toBe(1)
    expect(nextLane(warot.viewFor(fight, 0), NOTHING)).toBeNull()
  })
  it('says whose turn it is and never tells you what to do', () => {
    expect(dataOf(fight).message.text).toBe('Your turn')
    expect(dataOf({ ...fight, turn: 1 }).message.text).toBe('Ash is thinking')
  })
  it('asks about a tie, and who goes first', () => {
    const tie = act(table({ lanes: ['9C', '5C'] }, { lanes: ['9W', 'KC'] }), attack(0, 0))
    const data = dataOf(tie)
    expect(data.message.answers.map(({ id }) => id)).toEqual(['stay', 'die'])
    expect(data.lanes.filter((lane) => lane.isUp)).toHaveLength(2)
    const waiting: WarotState = { ...fight, phase: 'between', winner: 1, players: fight.players.map((player, seat) => ({ ...player, todo: seat === 0 ? [{ type: 'first' }] : [] })) }
    expect(dataOf(waiting).message).toMatchObject({ text: 'Who goes first?', answers: [{ id: 'you', label: 'You' }, { id: 'them', label: 'Ash' }], isWhoFirst: true })
  })
  it('gives six seconds to look after a Joker, with a button to end it', () => {
    const joker = act(table({ lanes: ['J1', '5C'] }, { lanes: ['9C', 'KC'] }), use(0, 'joker'))
    const data = dataOf(joker)
    expect(LOOK_TIME).toBe(6000)
    expect(data.message).toMatchObject({ timer: LOOK_TIME, answers: [{ id: 'seen', label: 'Okay' }] })
    expect(draw(data)).toContain('Their left lane: 9 of Cups')
    expect(draw(dataOf(seen(joker)))).not.toContain('9 of Cups')
  })
  it('lets a Tarot be aimed or cancelled, at cards in play or in the hand', () => {
    const death = act(table({ lanes: ['9C', '5C'], tarots: ['death'], mana: { red: 2 } }, { lanes: ['KC', '3C'] }), { type: 'useTarot', seat: 0, tarot: 'death' })
    expect(targets(dataOf(death))).toEqual(['you 0', 'you 1'])
    expect(dataOf(death).message.answers.map(({ id }) => id)).toEqual(['cancel'])
    expect(aimAction(warot.viewFor(death, 0), { side: 'you', lane: 1 })).toMatchObject({ type: 'aim', at: { lane: 1 } })
    const devil = act(table({ lanes: ['9C'], hand: ['4C', '5C'], tarots: ['devil'] }, { lanes: ['KC'] }), { type: 'useTarot', seat: 0, tarot: 'devil' })
    expect(targets(dataOf(devil))).toEqual([])
    expect(aimAction(warot.viewFor(devil, 0), { card: devil.players[0].hand[1].key })).toMatchObject({ type: 'aim' })
  })
  it('takes Justice’s card off the pile while it is out', () => {
    const start = table({ lanes: ['9C'], lost: ['4C', 'KW'], tarots: ['justice'], mana: { red: 2 } }, { lanes: ['QC'] })
    const aiming = dataOf(act(start, { type: 'useTarot', seat: 0, tarot: 'justice' }))
    expect(aiming.extra?.card?.name).toContain('King of Wands')
    expect(aiming.players.you.lost.map(({ name }) => name)).toEqual(['4 of Cups'])
    const over = dataOf(seen(useTarot(start, 'justice', 0)))
    expect(over.extra).toBeNull()
    expect(over.players.you.lost).toHaveLength(2)
  })
})

describe('what a perk asks', () => {
  const muted = (data: TableData) => data.hand.filter(({ isMuted }) => isMuted).map(({ name }) => name)
  it('shows only the name of the perk and a way out, and outlines the lanes', () => {
    const start = table({ lanes: ['4C', '9S'], perks: ['counter 4'] }, { lanes: ['KC', '3W', null] })
    const data = dataOf(seen(act(start, attack(0, 0))))
    expect(data.message).toMatchObject({ text: 'Counter', answers: [{ id: 'skip', label: 'Skip' }] })
    expect(targets(data)).toEqual(['them 0', 'them 1'])
  })
  it('darkens the cards in the hand that cannot be picked', () => {
    const start = table({ lanes: ['QS', '5C'], hand: ['9C', '4C'], perks: ['knight Q'], mana: { blue: 2 } }, { lanes: ['KC', '3C'] })
    const data = dataOf(seen(act(start, attack(0, 0))))
    expect(data).toMatchObject({ picksCard: true, message: { text: 'Knight' } })
    expect(muted(data)).toEqual(['4 of Cups'])
    // Nothing is dark while something is still being shown.
    expect(muted(dataOf(seen(act(start, attack(0, 0))), {}, true))).toEqual([])
  })
  it('outlines the empty lane that Backup fills', () => {
    const start = table({ lanes: ['4C', '5C'], hand: ['9C'], perks: ['backup 4'] }, { lanes: ['KC', '3C'] })
    const data = dataOf(seen(act(start, attack(0, 0))))
    expect(data.lanes.filter(({ isNext }) => isNext).map(({ side, lane }) => `${side} ${lane}`)).toEqual(['you 0'])
  })
  it('shows both cards of the fight while a Lamb is offered, and what would die', () => {
    const start = table({ lanes: ['9C', '3S'], marks: [{}, { lamb: true }] }, { lanes: ['KC', '3C'] })
    const data = dataOf(act(start, attack(0, 0)))
    expect(data.message).toMatchObject({ text: 'Lamb', answers: [{ id: 'skip' }] })
    expect(data.lanes.filter(({ isUp }) => isUp).map(({ side, lane }) => `${side} ${lane}`)).toEqual(['them 0', 'you 0'])
    expect(targets(data)).toEqual(['you 1'])
  })
  it('says nothing about what the other player has to pick', () => {
    const start = table({ lanes: ['KC', '3C'] }, { lanes: ['9C', '3S'], marks: [{}, { lamb: true }] })
    const data = dataOf(act(start, attack(0, 0)))
    expect(data.message).toMatchObject({ text: 'Ash is thinking', answers: [] })
    expect(JSON.stringify(data)).not.toMatch(/"isLamb":true|"lamb"|a lamb/i)
    expect(targets(data)).toEqual([])
  })
})

describe('perks used from the hand', () => {
  it('can be used when every lane is full: Ranged on their cards, Shield Pack on yours', () => {
    const start = table({ lanes: ['9C', '8C', '7C'], hand: ['5C', '3S', '4S'], perks: ['ranged 5', 'shield-pack 3'], mana: { red: 1, blue: 2 } }, { lanes: ['KC', null, '3C'] })
    const [ranged, pack, plain] = start.players[0].hand.map(({ key }) => key)
    expect(targets(dataOf(start, { hand: ranged }))).toEqual(['them 0', 'them 2'])
    expect(targets(dataOf(start, { hand: pack }))).toEqual(['you 0', 'you 1', 'you 2'])
    expect(targets(dataOf(start, { hand: plain }))).toEqual([])
    expect(dataOf(start, { hand: plain }).message.text).toBe('Your lanes are full')
    expect(dataOf(start).hand.map(({ canPlace }) => canPlace)).toEqual([true, true, false])
  })
  it('takes a card out of the hand while it attacks from there', () => {
    const start = table({ lanes: ['9C'], hand: ['10C', '4S'], perks: ['ranged 10'], mana: { red: 1 } }, { lanes: ['3C', '3W'] })
    const during = act(start, useHand(start.players[0].hand[0].key, 0))
    expect(dataOf(during).extra).toMatchObject({ side: 'you', lane: 'hand', card: { name: expect.stringContaining('10 of Cups') } })
    expect(dataOf(during).hand.map(({ name }) => name)).toEqual(['4 of Swords'])
    expect(dataOf(seen(during)).hand).toHaveLength(2)
    expect(dataOf(seen(during)).extra).toBeNull()
  })
})

describe('asking for a draw', () => {
  const start = table({ lanes: ['9C'] }, { lanes: ['KC'] })
  it('is a button that shows who has asked, and ends the round once both have', () => {
    expect(draw(dataOf(start))).toContain('Ask for draw')
    const mine = act(start, { type: 'askDraw', seat: 0, on: true })
    expect(dataOf(mine).draw).toEqual({ isMine: true, isTheirs: false })
    expect(draw(dataOf(mine))).toContain('Asked for draw')
    const theirs = act(start, { type: 'askDraw', seat: 1, on: true })
    expect(draw(dataOf(theirs))).toContain('Accept draw')
    expect(dataOf(theirs).message.text).toBe('Ash asks for a draw')
    const over = act(theirs, { type: 'askDraw', seat: 0, on: true })
    expect(dataOf(over)).toMatchObject({ draw: null, ending: { won: null, note: 'A draw. You both keep your hands' } })
  })
})

describe('what a card on the Warot table says about itself', () => {
  it('shows numbers only once something has changed them, and what did', () => {
    const [plain, strong] = dataOf(table({ lanes: ['9C', '8C'], perks: ['strong 8'] }, { lanes: ['KC'] })).lanes.filter(({ side }) => side === 'you')
    expect(plain.card!.look.stats).toBeNull()
    expect(strong.card!.look).toMatchObject({ film: 'swords', stats: { start: 8 } })
    expect(strong.card!.why.map(({ name }) => name)).toEqual(['Strong'])
  })
  it('has an eye once the other player can see it, a lamb, a bomb and a red mark for a Taunt', () => {
    const { lanes } = dataOf(act(table({ lanes: ['3C', '4C', '3W'], marks: [{}, { lamb: true }], perks: ['taunt 3'] }, { lanes: ['KC'] }), use(0, 'taunt')))
    const [taunting, lamb, plain] = lanes.filter(({ side }) => side === 'you').map(({ card }) => card!.look)
    expect(taunting).toMatchObject({ isSeen: true, isTaunting: true, isLamb: false })
    expect(lamb).toMatchObject({ isSeen: false, isLamb: true })
    expect(plain).toMatchObject({ isSeen: false, isTaunting: false, isLamb: false })
    const theirs = dataOf(table({ lanes: ['KC'] }, { lanes: ['3C'], marks: [{ lamb: true }] })).lanes[0]
    expect(theirs.card!.look.isLamb).toBe(false)
  })
  it('says what a copy turns back into, to its owner', () => {
    const start = table({ lanes: ['4C'], hand: ['KS'], perks: ['shapeshifter 4'], mana: { red: 1, blue: 1 } }, { lanes: ['KC'] })
    const copied = act(start, use(0, 'shapeshifter'), choose(start.players[0].hand[0].key))
    const [mine] = dataOf(copied).lanes.filter(({ side }) => side === 'you')
    expect(mine.card!.name).toContain('King of Swords')
    expect(mine.card!.why.map(({ name }) => name)).toContain('Turns back into the 4 of Cups')
  })
  it('never shows a number below 0', () => {
    const { lanes } = dataOf(table({ lanes: ['3C'], tarots: ['emperor', 'empress'], perks: ['glass-cannon 3'] }, { lanes: ['KC'] }))
    for (const { card } of lanes) for (const value of [card?.look.stats?.attack, card?.look.stats?.defense]) expect(value ?? 0).toBeGreaterThanOrEqual(0)
  })
})

describe('Warot’s log', () => {
  it('says why a fight ended the way it did, with everything that changed the numbers', () => {
    const state = act(table({ lanes: ['8C'], perks: ['strong 8'] }, { lanes: ['9W'] }), attack(0, 0))
    const [fight] = fights(state)
    const [attacker, defender] = fight.sides
    expect(fight.winner).toBe(attacker.attack! > defender.defense! ? 'you' : 'them')
    expect(fight.notes[0]).toContain(`${Math.max(attacker.attack!, defender.defense!)}`)
    expect(attacker.changes.map(({ name }) => name)).toEqual(['Strong'])
    // The number a card starts with and everything that changed it add up to the number that counted.
    expect(attacker.changes.reduce((sum, { attack }) => sum + attack, attacker.start!)).toBe(attacker.attack)
  })
  it('says that a 2 was used, but never what it became', () => {
    const start = { ...table({ lanes: ['9C'] }, { lanes: ['2W'] }), turn: 1 }
    const after = act(start, use(0, 'two', 1))
    const became = playingCardName(after.players[1].lanes[0]!.card)
    expect(said(after)).toContain('Ash used a 2 to change a card')
    expect(JSON.stringify([{ ...dataOf(after), hand: [] }, warLog(warot.viewFor(after, 0))])).not.toContain(became)
  })
})

describe('what the log says about the other perks', () => {
  it('names a Lamb to its owner only', () => {
    const [mana, perks] = [{ white: 1 }, ['lamb 3']]
    expect(said(act(table({ lanes: ['3S', '9C'], perks, mana }, { lanes: ['KC'] }), use(0, 'lamb'))).join()).toMatch(/lamb/i)
    const theirs = act({ ...table({ lanes: ['KC'] }, { lanes: ['3S', '9C'], perks, mana }), turn: 1 }, use(0, 'lamb', 1))
    expect(said(theirs).join()).toContain('Ash used a perk')
    expect(JSON.stringify(warLog(warot.viewFor(theirs, 0)))).not.toMatch(/lamb|3 of Swords/i)
  })
  it('says that the attack missed, and which card a Bodyguard covers only to its owner', () => {
    const start = table({ lanes: ['9C'], hand: ['QS'], perks: ['bodyguard Q'] }, { lanes: ['KC'] })
    const after = act(start, playCard(start.players[0].hand[0].key, 1))
    expect(said(after).join()).toContain('9 of Cups')
    expect(JSON.stringify(warLog(warot.viewFor(after, 1)))).not.toMatch(/9 of Cups|cups-9/)
  })
})

describe('what stays hidden on the Warot table', () => {
  it('shows both cards while a fight is shown, and turns theirs back over after it', () => {
    const during = act(table({ lanes: ['JW', '5C'] }, { lanes: ['3S', 'KP'] }), attack(1, 1))
    expect(dataOf(during).message.text).toBe('King of Pentagrams beats 5 of Cups')
    expect(draw(dataOf(during))).toContain('Their middle lane: King of Pentagrams')
    const after = dataOf(seen(during))
    // Only what is read out, like the log, still says which card it was.
    expect(JSON.stringify({ ...after, spoken: '' })).not.toMatch(/pentagrams-K|King of Pentagrams/)
    expect(draw(after)).not.toContain('Their middle lane: King of Pentagrams')
  })

  /** The same game, except that every card you cannot know is another one. What you see must stay exactly the same. */
  const twin = (state: WarotState): WarotState => {
    const { pending } = state
    const up = new Set(pending && 'shown' in pending ? pending.shown.filter(({ seat }) => seat === 1).map(({ lane }) => lane) : [])
    const other = <T extends { card: PlayingCard }>(held: T): T => ({ ...held, card: card('rank' in held.card && held.card.rank === '6' ? 'QS' : '6P') })
    const [me, them] = state.players
    const seesDeck = me.todo[0]?.type === 'judge'
    return {
      ...state,
      players: [
        // While you pick a card and place perks you may know how many cards of each rank are left, but not their order or their suits.
        { ...me, deck: ['pick', 'arrange'].includes(me.todo[0]?.type) ? me.deck.map((held) => ({ ...held, card: 'rank' in held.card ? { rank: held.card.rank, suit: 'wands' as const } : held.card })).reverse() : me.deck.map(other) },
        {
          ...them,
          deck: seesDeck ? them.deck : them.deck.map(other),
          // A War item can have opened some of them.
          hand: them.hand.map((held) => (isOpen(held) ? held : other(held))),
          // Your Hunter or your Doomsayer can show you one.
          lanes: them.lanes.map((held, lane) => (held && !isOpen(held) && !up.has(lane) && !shownBy(state, 0, lane) ? other(held) : held)),
          lost: them.lost.map((held) => (held.marks?.hidden ? other(held) : held)),
        },
      ],
    }
  }
  const expectSame = (state: WarotState) => {
    const views = [state, twin(state)].map((each) => warot.viewFor(each, 0))
    const [real, other] = views.map((view) => JSON.stringify([tableData(view, NOTHING, [], false), warLog(view)]))
    // A perk of a card you cannot see may work on one that you can. Its number says so on purpose, and names it "unseen".
    if (views.some((view) => JSON.stringify(view).includes('"by":"unseen"'))) return 0
    expect(other).toBe(real)
    return 1
  }
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('tells you nothing about a card you cannot see, in whole game %i', (seed) => {
    let [compared, all] = [0, 0]
    playBotGame(seed, (state) => {
      compared += expectSame(state)
      all++
    })
    expect(compared).toBeGreaterThan(all / 3)
  })
  it.each([
    ['sun', 'moon', 'strength'],
    ['moon', 'justice', 'hermit'],
    ['tower', 'lovers', 'moon'],
    ['sun', 'emperor', 'death'],
  ] as const)('nor when Ash has %s, %s and %s', (...tarots) => {
    const perks = ['guardian 5 6', 'mine 7 8', 'infinite 9 10', 'curse 3 4']
    let start = table({ lanes: ['9C', 'KS'], tarots: ['star'] }, { lanes: ['8C', '4S', 'QC'], tarots: tarots.slice(0, 2), perks })
    // Dealt again, so that the Sun and the Moon pick a card.
    start = { ...start, players: start.players.map((player, seat) => ({ ...player, deck: createGame(['You', 'Ash'], 9).players[seat].deck, tarots: seat === 1 ? [...player.tarots, newTarot(tarots[2])] : player.tarots })) }
    let rounds = 0
    playOn(deal(start), (state) => {
      expectSame(state)
      if (state.phase === 'roundEnd') rounds++
      return rounds < 3
    })
    expect(rounds).toBeGreaterThan(0)
  })
})

describe('the ice around one of your own cards', () => {
  const state = table({ lanes: ['9C', 'KS', '5C'], marks: [{}, { frozen: 2 }, {}] }, { lanes: ['4C', null, '8S'] })
  it('can be broken by another card of yours, which is lit beside what it can attack', () => {
    expect(targets(dataOf(state, { lane: 0 }))).toEqual(['them 0', 'them 2', 'you 1'])
    expect(attackAction(warot.viewFor(state, 0), 0, 'you', 1)).toEqual({ type: 'crack', seat: 0, lane: 0, target: 1 })
  })
  it('is all there is to break: not a card without ice, and not by the frozen one itself', () => {
    expect(attackAction(warot.viewFor(state, 0), 0, 'you', 2)).toBeNull()
    expect(targets(dataOf(state, { lane: 1 }))).toEqual([])
  })
})

describe('playing Warot only with what the table offers', () => {
  it.each([11, 12, 13])('never leaves you without anything to do, in game %i', (seed) => {
    const last = playOn(createGame(['You', 'Ash'], seed), (state, action) => {
      if (state.phase === 'roundEnd') expect(dataOf(state).ending).not.toBeNull()
      else if (action && 'seat' in action && action.seat === 0) expect([action, offers(state, action)]).toEqual([action, true])
    })
    expect(last.phase).toBe('gameOver')
  })
})

/** Lets two bots go on from here, until the game is over or `onState` says false. */
function playOn(start: WarotState, onState: (state: WarotState, action: WarotAction | null) => boolean | void): WarotState {
  let state = start
  const memories = [newMemory(1), newMemory(2)]
  for (let moves = 0; moves < 5000; moves++) {
    if (state.phase === 'roundEnd' || state.phase === 'gameOver') {
      if (onState(state, null) === false || state.phase === 'gameOver') return state
      state = act(state, { type: 'nextRound' })
      continue
    }
    const [seat] = warot.waitingFor(state)
    const view = warot.viewFor(state, seat)
    const { action, memory } = chooseMove(view, watch(memories[seat], view), quickly(1))
    if (onState(state, action) === false) return state
    memories[seat] = memory
    state = act(state, action)
  }
  throw new Error('This game never ends')
}
/** Whether the table has something to press for this move. */
function offers(state: WarotState, action: WarotAction): boolean {
  const view = warot.viewFor(state, 0)
  const data = dataOf(state)
  const answers = data.message.answers.map(({ id }) => id)
  const auction = view.auction && auctionInfo({ ...view, auction: view.auction, settled: undefined, showdown: undefined }, [0, 1].map(personAt))
  switch (action.type) {
    case 'ready':
    case 'pass':
      // The perks are placed with the same word.
      if (view.step?.type === 'arrange') return true
      return action.type === 'ready' ? auction!.stage === 'viewing' && !auction!.isReady : auction!.isYourTurn
    case 'cast': {
      // One choice after another, each of them lit on the table.
      const tome = view.slots.find((slot) => slot?.key === action.tome)!
      if (!data.tomes.some(({ key, canUse }) => key === action.tome && canUse)) return false
      let casting = openTome(action.tome)
      for (const target of action.at ?? []) {
        const now = askFor(tome, casting)
        // With only one left it is chosen by itself.
        if (now && now.what !== 'open' && now.what !== 'target') break
        const lit = dataOf(state, { tome: casting }).lanes.find(({ side, lane }) => side === (target.seat === 0 ? 'you' : 'them') && lane === target.lane)
        if (!lit?.isTarget) return false
        casting = { ...casting, at: [...casting.at, target], isOn: true }
      }
      const last = askFor(tome, { ...casting, isOn: true })
      if (last?.what === 'card' || last?.what === 'many') return action.cards!.every((key) => last.cards.includes(key)) && (last.what === 'many' || action.cards!.length === 1)
      if (last?.what === 'mana') return last.amounts.some(({ red, blue, white }) => red + blue + white === action.mana!.red + action.mana!.blue + action.mana!.white)
      return last?.what === 'nothing'
    }
    case 'arm':
      // Every item and every choice for it is there to press.
      return data.arming !== null && action.items.length <= data.arming.most && action.items.every(({ item, side, rank, tarot }) => {
        const one = data.arming!.cards.find(({ id }) => id === item)
        if (one?.asks === 'side') return data.arming!.sides.some((each) => each.side === side)
        if (one?.asks === 'rank') return one.ranks.includes(rank!)
        return one?.asks === 'tarot' ? one.tarots.some(({ id }) => id === tarot) : one?.asks === 'nothing'
      })
    case 'morph':
      return data.players.you.plans.some(({ id, canUse }) => id === 'morphing' && canUse) && dataOf(state, { plan: 'morphing' }).picksCard && data.hand.some(({ id }) => id === action.card)
    case 'bid':
      return auction!.isYourTurn && auction!.laid < auction!.most && auction!.purse!.some(({ gem, count }) => gem === action.gem && count > 0) && auction!.lots.some(({ key, isShut }) => key === action.lot && !isShut)
    case 'spoil':
      return auction!.spoils.some(({ id, canPlay }, at) => canPlay && view.goods.spoils[at] === id)
    case 'unpack':
      return view.step?.type === 'pack'
    case 'play':
      return targets(dataOf(state, { held: action.card })).includes(`you ${action.lane}`)
    case 'attack':
      return targets(dataOf(state, { lane: action.lane })).includes(`them ${action.target}`)
    case 'crack':
      return targets(dataOf(state, { lane: action.lane })).includes(`you ${action.target}`)
    case 'draw':
      return data.canDraw
    case 'useAbility':
      return dataOf(state, { lane: action.lane }).lanes.some(({ uses }) => uses.some(({ id, reason }) => id === action.ability && reason === null))
    case 'useHand': {
      const side = data.hand.find(({ id }) => id === action.card)!.card.look && view.hand.find(({ key }) => key === action.card)!.use!.side === 'theirs' ? 'them' : 'you'
      return data.hand.some(({ id, canPlace }) => id === action.card && canPlace) && targets(dataOf(state, { held: action.card })).includes(`${side} ${action.lane}`)
    }
    case 'choose': {
      const { at } = action
      if (at === null) return answers.includes('skip')
      return 'card' in at ? data.picksCard && data.hand.some(({ id, isMuted }) => id === at.card && !isMuted) : targets(data).some((target) => target.endsWith(` ${at.lane}`))
    }
    case 'askDraw':
      return data.draw !== null
    case 'useTarot':
      return data.uses.some(({ id, reason }) => id === action.tarot && reason === null)
    case 'aim':
      return 'card' in action.at ? data.hand.some(({ id }) => 'card' in action.at && id === action.at.card) : targets(data).length > 0
    case 'cancel':
    case 'seen':
      // Only a Joker asks for a button. After a fight the table goes on by itself.
      return action.type === 'cancel' ? answers.includes('cancel') : state.pending?.type === 'look' || auction?.stage === 'over'
    case 'tie':
      return answers.includes(action.choice)
    case 'shuffle':
      return answers.includes(action.yes ? 'shuffle' : 'keep')
    case 'first':
      return answers.length === 2
    default:
      return data.step !== null
  }
}

describe('the backs of the cards', () => {
  it('have the colour of whoever owns the card, on both devices, all game long', () => {
    const guests: Guest[] = [2, 5].map((color, seat) => ({ name: `P${seat}`, character: seat, color, inCardColors: false, away: null }))
    const backs = (what: unknown) => [...JSON.stringify(what).matchAll(/"kind":"back"[^}]*?"owner":(\d)/g)].map(([, owner]) => Number(owner))
    const every = (what: unknown) => JSON.stringify(what).match(/"kind":"back"/g)?.length ?? 0
    const seen = [0, 0]
    // There are no pictures here, and a banner asks for some.
    vi.stubGlobal('Image', class {})
    try {
      playBotGame(11, (state) => {
        for (const you of [0, 1]) {
          sitDown(guests, you)
          const data = tableData(warot.viewFor(state, you), NOTHING, [], false)
          for (const side of ['you', 'them'] as const) {
            const theirs = [data.players[side], ...[...data.lanes, data.extra].filter((lane) => lane?.side === side)]
            const owner = guests[side === 'you' ? you : 1 - you].color
            expect(backs(theirs)).toEqual(Array(every(theirs)).fill(owner))
            seen[you] += every(theirs)
          }
          expect(every([data.hand, data.step])).toBe(0)
          if (state.log.length % 40 === 0) expect(draw(data)).not.toMatch(/warot\/back\.png/)
        }
      })
    } finally {
      sitDown(null)
      vi.unstubAllGlobals()
    }
    expect(Math.min(...seen)).toBeGreaterThan(200)
  })
})

describe('a round that you only watch', () => {
  const people = ['Ada', 'Bo'].map((name, i): Guest => ({ name, character: i + 3, color: i, away: null, inCardColors: false }))
  beforeAll(() => sitDown(people, -1, [0, 1]))
  afterAll(() => sitDown(null))
  const watch = (state: WarotState, records?: { wins: number; losses: number }[]) =>
    tableData({ ...withNames(warot.watch(state)), ...(records && { records }) }, NOTHING, [], false)
  const scene = () => ({ ...table({ lanes: ['9C', null, null], hand: ['3C', '7S'], deck: ['2C'] }, { lanes: ['4C', '8S', null], hand: ['5D'] }), turn: 0 })

  it('is the ordinary table, with both players across from somebody and nothing to press but the way out', () => {
    for (const shape of EVERY_SHAPE) {
      const html = renderToStaticMarkup(<WarotTable data={watch(scene())} actions={actions} covered={false} screen={SCREENS[shape]} wayOut="Back" />)
      expect(count(html, /class="rival (you|them)/g)).toBe(2)
      expect(count(html, /class="rival-card"/g)).toBe(3)
      expect(html).toContain('Back')
      for (const what of ['fan-card', 'log-button', 'menu-button', 'Ask for draw', 'your', 'Your', '>You<']) expect(html).not.toContain(what)
    }
  })
  it('says whose turn it is by name, and how many cards everybody has left', () => {
    const data = watch(scene())
    expect(data).toMatchObject({ isWatching: true, message: { text: 'Ada is thinking', answers: [] }, hand: [], uses: [], draw: null, ending: null, result: null })
    expect(data.players.you).toMatchObject({ name: 'Ada', cardsLeft: 4 })
    expect(data.players.them).toMatchObject({ name: 'Bo', cardsLeft: 3 + scene().players[1].deck.length })
    // Nobody's lane can be used.
    expect(data.lanes.some(({ isTarget }) => isTarget)).toBe(false)
  })
  it('has the wins and losses of the whole tournament, or in a game for two those of the two', () => {
    const state = { ...scene(), wins: [2, 1] }
    expect([watch(state).players.you.record, watch(state).players.them.record]).toEqual(['2 wins, 1 loss', '1 win, 2 losses'])
    const inAll = watch(state, [{ wins: 0, losses: 1 }, { wins: 3, losses: 0 }])
    expect([inAll.players.you.record, inAll.players.them.record]).toEqual(['0 wins, 1 loss', '3 wins, 0 losses'])
  })
  it('says who won across the table, and never that you did', () => {
    const over = { ...scene(), phase: 'roundEnd' as const, winner: 1 }
    expect(watch(over)).toMatchObject({ ending: null, result: { text: 'Bo won the round' } })
    expect(watch({ ...over, winner: null }).result).toEqual({ text: 'Nobody won the round', color: null })
    expect(watch({ ...over, phase: 'gameOver', champion: 1 }).result?.text).toBe('Bo won the game')
    // For the board, the last round is one like any other.
    expect(watch({ ...over, phase: 'gameOver', champion: 1 }, [{ wins: 0, losses: 1 }, { wins: 1, losses: 0 }]).result?.text).toBe('Bo won the round')
  })
})
