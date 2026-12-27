import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { chooseMove, newMemory, playBotGame, watch } from '../../games/warot/bots'
import { newTarot } from '../../games/warot/picks'
import { deal } from '../../games/warot/rounds'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { act, attack, card, seen, table, use, useTarot } from '../../games/warot/testing'
import { playingCardName } from '../cards/catalogue'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { WarotTable } from './layouts/WarotTable'
import { placesFor } from './layouts/places'
import { warLog, type LogFight, type LogLine } from './logData'
import { aimAction, LOOK_TIME, nextLane, nextTargets, NOTHING, tableData, type Selection, type TableActions, type TableData } from './tableData'

const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  pick: nothing, quickPlace: () => false, arrange: nothing, hold: nothing, tapLane: nothing, lift: nothing, place: nothing, attack: nothing, use: nothing,
  useTarot: nothing, draw: nothing, answer: nothing, next: nothing, openPanel: nothing, openTarots: nothing,
}
const dataOf = (state: WarotState, more: Partial<Selection> = {}, busy = false) => tableData(warot.viewFor(state, 0), { ...NOTHING, ...more }, [], busy)
const draw = (data: TableData, shape: Shape = 'computer') =>
  renderToStaticMarkup(<WarotTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0

/** Both have taken their first Tarot, and the opening cards are being put down. */
const opening = (seed = 3) => {
  let state = createGame(['You', 'Ash'], seed)
  for (const seat of [0, 1]) state = act(state, { type: 'pick', seat, option: 0 })
  return state
}
const targets = (data: TableData) => data.lanes.filter((lane) => lane.isTarget).map(({ side, lane }) => `${side} ${lane}`)
const lines = (state: WarotState) => warLog(warot.viewFor(state, 0)).flatMap(({ items }) => items)
const said = (state: WarotState) => lines(state).flatMap((item) => (item.kind === 'line' ? [(item as LogLine).text] : []))
const fights = (state: WarotState) => lines(state).filter((item): item is LogFight => item.kind === 'fight')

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
    expect(dataOf(waiting).message).toMatchObject({ text: 'Who goes first?', answers: [{ id: 'you', label: 'You' }, { id: 'them', label: 'Ash' }] })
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

describe('what a card on the Warot table says about itself', () => {
  it('shows numbers only once something has changed them, and what did', () => {
    const [plain, strong] = dataOf(table({ lanes: ['9C', '8C'], perks: ['strong 8'] }, { lanes: ['KC'] })).lanes.filter(({ side }) => side === 'you')
    expect(plain.card!.look.stats).toBeNull()
    expect(strong.card!.look).toMatchObject({ film: 'swords', stats: { start: 8 } })
    expect(strong.card!.why.map(({ name }) => name)).toEqual(['Strong'])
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
        { ...me, deck: me.deck.map(other) },
        {
          ...them,
          deck: seesDeck ? them.deck : them.deck.map(other),
          hand: them.hand.map(other),
          lanes: them.lanes.map((held, lane) => (held && !held.marks?.glowing && !up.has(lane) ? other(held) : held)),
          lost: them.lost.map((held) => (held.marks?.hidden ? other(held) : held)),
        },
      ],
    }
  }
  const expectSame = (state: WarotState) => {
    const [real, other] = [state, twin(state)].map((each) => {
      const view = warot.viewFor(each, 0)
      return JSON.stringify([tableData(view, NOTHING, [], false), warLog(view)])
    })
    expect(other).toBe(real)
  }
  it.each([1, 2, 3, 4])('tells you nothing about a card you cannot see, in whole game %i', (seed) => {
    playBotGame(seed, expectSame)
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
    const { action, memory } = chooseMove(view, watch(memories[seat], view))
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
  switch (action.type) {
    case 'play':
      return targets(dataOf(state, { held: action.card })).includes(`you ${action.lane}`)
    case 'attack':
      return targets(dataOf(state, { lane: action.lane })).includes(`them ${action.target}`)
    case 'draw':
      return data.canDraw
    case 'useAbility':
      return (
        dataOf(state, { lane: action.lane }).lanes.some(({ uses }) => uses.some(({ id, reason }) => id === action.ability && reason === null)) &&
        (action.targets.length === 0 || nextTargets(view, { ...NOTHING, lane: action.lane, using: { ability: action.ability, targets: [] } }).length > 0)
      )
    case 'useTarot':
      return data.uses.some(({ id, reason }) => id === action.tarot && reason === null)
    case 'aim':
      return 'card' in action.at ? data.hand.some(({ id }) => 'card' in action.at && id === action.at.card) : targets(data).length > 0
    case 'cancel':
    case 'seen':
      // Only a Joker asks for a button. After a fight the table goes on by itself.
      return action.type === 'cancel' ? answers.includes('cancel') : state.pending?.type === 'look'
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
