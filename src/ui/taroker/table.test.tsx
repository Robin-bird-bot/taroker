import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TAROTS } from '../../data'
import { cardId, type PlayingCard, type Rank } from '../../engine/cards'
import { chooseMove, playBotGame } from '../../games/taroker/bots'
import { HANDS, type HandId } from '../../games/taroker/hands'
import { createGame, discardAction, playAction, taroker } from '../../games/taroker/rules'
import { STANDARD } from '../../games/taroker/settings'
import { handsFrom, scoreHand, type HandScore } from '../../games/taroker/scoring'
import type { TarokerState } from '../../games/taroker/state'
import { act, throughAltar, withThemes } from '../../games/taroker/testing'
import { playingCardName } from '../cards/catalogue'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { AREA, columnsFor } from './layouts/columns'
import { OpenHand } from './layouts/OpenHand'
import { TarokerTable } from './layouts/TarokerTable'
import { lettersFor } from './layouts/Turn'
import { TablePanel } from './Panels'
import { Pips } from './pieces'
import type { Selection } from './picks'
import { orderFor } from './handOrder'
import { sceneOf } from './sight'
import { scoreLines, tableData, type PanelName, type TableActions, type TableData } from './tableData'
import { colorOf, personAt } from '../table/people'
import { jokerName, result } from './words'
import { runningTotals } from './scoring'

const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
/** A new game in which everyone has left the altar without playing anything. */
const dealt = (names: string[], seed: number) => throughAltar(withThemes(createGame(names, seed, STANDARD, ['canis-major'])))
const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  take: nothing, pick: nothing, choose: nothing, play: nothing, timeUp: nothing, discard: nothing, arrange: nothing, next: nothing, leave: nothing, openPanel: nothing, openHand: nothing,
  aim: nothing, hold: nothing, answer: nothing, comesTo: () => null, turnDown: nothing, power: nothing, chooseThemes: nothing, place: nothing, takeBack: nothing, throwAway: nothing, turnOver: nothing, begin: nothing,
}
const NONE: Selection = { picked: [], chosen: null }
const dataOf = (state: TarokerState, picked: PlayingCard[] = [], more: Partial<Selection> = {}, busy = false, order: string[] = []) =>
  tableData(sceneOf(taroker.viewFor(state, 0)), { ...NONE, picked: picked.map(cardId), ...more }, order, busy)
const draw = (data: TableData, shape: Shape = 'computer') =>
  renderToStaticMarkup(<TarokerTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const step = (state: TarokerState) => {
  const [seat] = taroker.waitingFor(state)
  const result = taroker.applyAction(state, chooseMove(taroker.viewFor(state, seat)))
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const finishRound = (state: TarokerState) => {
  while (state.phase === 'playing') state = step(state)
  return state
}

const of = (rank: Rank, suit: 'cups' | 'swords' | 'wands' | 'pentagrams' = 'cups'): PlayingCard => ({ rank, suit })
const queens = [of('Q', 'swords'), of('Q')]
const nines = [of('9'), of('9', 'wands')]
const twosAndJokers: PlayingCard[] = [of('2'), of('2', 'swords'), { joker: 1 }, { joker: 2 }]
const spare = of('4', 'pentagrams')
/** Your turn, holding set cards. */
const yours = (hand: PlayingCard[], change: Partial<TarokerState['players'][0]> = {}, more: Partial<TarokerState> = {}): TarokerState => {
  const state = dealt(NAMES, 3)
  const players = state.players.map((player, seat) => (seat === 0 ? { ...player, hand, ...change } : player))
  return { ...state, players, turn: 0, ...more }
}

describe.each(EVERY_SHAPE)('the table on a %s screen', (shape) => {
  it('shows four players with you last, and seven cards and three Tarots', () => {
    const html = draw(dataOf(dealt(NAMES, 3)), shape)
    expect([...html.matchAll(/<h2><span[^>]*>(\w+)<\/span><\/h2>/g)].map((match) => match[1])).toEqual(['Ash', 'Vesper', 'Rook', 'You'])
    expect(html.match(/class="fan-card/g)).toHaveLength(10)
    expect(html).toMatch(/aria-label="Playing cards".*aria-label="Tarots"/)
  })
  it('never gives away a card in another hand', () => {
    const state = dealt(NAMES, 3)
    const html = draw(dataOf(state), shape)
    const mine = state.players[0].hand.map(playingCardName)
    for (const player of state.players.slice(1)) {
      for (const card of player.hand) if (!mine.includes(playingCardName(card))) expect(html).not.toContain(`"${playingCardName(card)}"`)
    }
  })
  it('starts with Play and Discard off, because nothing is picked', () => {
    const html = draw(dataOf(yours([...queens, spare])), shape)
    expect(html).toMatch(/<button class="tb go [^"]*"[^>]* disabled="">Play/)
    expect(html).toMatch(/<button class="tb blue [^"]*"[^>]* disabled="">Discard/)
    expect(text(html)).toContain('Your turn Play Discard')
  })
  it('offers every hand the cards can make, best one highlighted, and never a score', () => {
    const html = draw(dataOf(yours(twosAndJokers), twosAndJokers), shape)
    expect(html).toMatch(/aria-pressed="true">Two Pair<.*aria-pressed="false">Four of a Kind</)
    const controls = text(html.slice(html.indexOf('class="controls"')))
    expect(controls).not.toMatch(/\d/)
  })
  it('shows no places for things that are not in the game yet', () => {
    const html = draw(dataOf(finishRound(dealt(NAMES, 12))), shape)
    expect(text(html)).not.toMatch(/Relic|Item|later/i)
    expect(text(html)).not.toMatch(/Sort/)
  })
  it('has every hand on the table at the end of a round, and a way on', () => {
    const done = finishRound(dealt(NAMES, 12))
    const html = draw(dataOf(done), shape)
    expect(html.match(/class="hand ?"/g)).toHaveLength(done.players.reduce((sum, { played }) => sum + played.length, 0))
    expect(html).toMatch(/aria-label="(Round won|[\w, ]+ won the round)"/)
    expect(text(html)).toContain('Click to continue')
  })
})

describe('the size of played hands', () => {
  it.each(EVERY_SHAPE)('%s: hands of five always fit their column, and show every corner', (shape) => {
    for (const players of [2, 3, 4]) {
      for (const most of [0, 1, 2, 3]) {
        const columns = columnsFor(SCREENS[shape], players, most)
        for (const count of [1, 2, 3, 4, 5, 7]) {
          expect(columns.card + columns.step(count) * (count - 1)).toBeLessThan(columns.width)
          if (count > 1 && count <= 5) expect(columns.step(count) / columns.card).toBeGreaterThan(0.28)
        }
        expect(columns.left).toBeGreaterThanOrEqual(0)
        expect(columns.left + columns.width * players).toBeLessThanOrEqual(SHAPES[shape].width)
      }
    }
  })
  it('is the same from the first hand to the third on a computer, and only then shrinks to fit', () => {
    for (const [w, h] of [[1440, 900], [1024, 600], [1920, 1080]]) {
      const screen = screenFor(w, h)
      const room = screen.height - AREA.computer.top - AREA.computer.bottom
      const cards = [0, 1, 2, 3, 4, 6].map((most) => columnsFor(screen, 4, most).card)
      expect(new Set(cards.slice(0, 4)).size).toBe(1)
      for (const [i, most] of [3, 4, 6].entries()) {
        expect((cards[i + 3] * 1.4 + 4.3) * most).toBeLessThanOrEqual(room + 0.001)
      }
      expect(cards[4]).toBeLessThan(cards[3])
    }
  })
  it('gives every player the same share of the table', () => {
    for (const shape of EVERY_SHAPE) {
      const total = [2, 3, 4].map((players) => columnsFor(SCREENS[shape], players, 1).width * players)
      for (const width of total) expect(width).toBeCloseTo(total[0])
    }
  })
  it('stays the same on a phone, however many there are', () => {
    for (const shape of ['sideways', 'upright'] as const) {
      expect(columnsFor(SCREENS[shape], 4, 1).card).toBe(columnsFor(SCREENS[shape], 4, 3).card)
    }
  })
})

describe('what a layout is given', () => {
  it('plays the best hand, unless you choose another', () => {
    const state = yours(twosAndJokers)
    expect(dataOf(state, twosAndJokers).choices).toEqual([
      { id: 'two-pair', name: 'Two Pair', isChosen: true },
      { id: 'four-of-a-kind', name: 'Four of a Kind', isChosen: false },
    ])
    const chosen = dataOf(state, twosAndJokers, { chosen: 'four-of-a-kind' })
    expect(chosen.choices.map((choice) => choice.isChosen)).toEqual([false, true])
    // A choice these cards cannot make counts for nothing.
    expect(dataOf(state, twosAndJokers, { chosen: 'flush' as HandId }).choices[0].isChosen).toBe(true)
  })
  it('turns Play off for anything that is not a hand, but still allows a discard', () => {
    expect(dataOf(yours([...queens, spare]), [...queens, spare])).toMatchObject({ choices: [], prompt: { text: 'Not a hand' }, canPlay: false, canDiscard: true })
  })
  it('turns Discard off when none are left', () => {
    expect(dataOf(yours(queens, { discardsLeft: 0 }), queens)).toMatchObject({ canPlay: true, canDiscard: false, discardsLeft: { left: 0, of: 2 } })
  })
  it('turns both off when it is not your turn, but keeps your cards picked', () => {
    const data = dataOf(yours(queens, {}, { turn: 2 }), queens)
    expect(data).toMatchObject({ canPlay: false, canDiscard: false })
    expect(data.choices).toHaveLength(1)
    expect(data.players.map((player) => player.isTurn)).toEqual([false, true, false, false])
    expect(dataOf(yours(queens, {}, { turn: 2 })).prompt.text).toBe("Vesper's turn")
  })
  it('gives every player a colour of their own', () => {
    expect(new Set(dataOf(dealt(NAMES, 3)).players.map((player) => player.color)).size).toBe(4)
  })
  it('says which round it is, then how many cards someone discarded, not which', () => {
    let state = dealt(NAMES, 3)
    expect(dataOf(state)).toMatchObject({ round: 'Round 1', message: '' })
    expect(dataOf(state).spoken).toMatch(/^Round 1\. Canis Major: .+ (You go|\w+ goes) first/)
    while (state.log.at(-1)?.type !== 'discard') state = step(state)
    expect(dataOf(state).message).toMatch(/^\w+ discarded \d cards?$/)
  })
  it('names the newest hand, so a phone can scroll to it', () => {
    const played = taroker.applyAction(yours([...queens, ...nines]), playAction(0, [...queens, ...nines]))
    if (!played.ok) throw new Error(played.reason)
    const data = dataOf(played.state)
    expect(data.newest).toBe('0-0')
    expect(data.players[3].hands[0]).toMatchObject({ id: '0-0', name: 'Two Pair', score: 42 })
    expect(data.spoken).toContain('You played Two Pair for 42')
  })
  it('keeps a hand out of sight while it is being scored, and lets nothing else be played', () => {
    const played = taroker.applyAction(yours([...queens, ...nines]), playAction(0, [...queens, ...nines]))
    if (!played.ok) throw new Error(played.reason)
    const data = tableData({ ...taroker.viewFor(played.state, 0), hidden: '0-0', note: '' }, NONE, [], true)
    expect(data).toMatchObject({ newest: '0-0', message: '', canPlay: false, canDiscard: false })
    expect(draw(data)).toMatch(/data-hand="0-0" class="unseen"/)
    expect(dataOf(yours(queens), queens, {}, true)).toMatchObject({ canPlay: false, canDiscard: false })
    expect(dataOf(yours(queens), queens)).toMatchObject({ canPlay: true, canDiscard: true })
  })
})

describe('the end of a round', () => {
  const done = finishRound(dealt(NAMES, 12))
  it.each([
    [[0], true, undefined, ''],
    [[2], false, 'Vesper', ''],
    [[0, 3], true, undefined, 'Shared with Rook'],
    [[1, 2, 3], false, 'Ash, Vesper and Rook', ''],
  ])('names the winner when it is somebody else, with the score and the stars: %j', (winners, won, who, note) => {
    const log = done.log.map((entry) => (entry.type === 'roundEnd' ? { ...entry, winners, given: NAMES.map((_, seat) => (winners.includes(seat) ? 1 : 0)) } : entry))
    const data = dataOf({ ...done, log, winners, players: done.players.map((player, seat) => ({ ...player, wins: winners.includes(seat) ? 2 : 1 })) })
    expect(data.ending).toMatchObject({ won, isGame: false, note })
    expect(data.ending?.who).toBe(who)
    expect(data.ending?.winners).toEqual(winners.map((seat) => ({ seat, name: NAMES[seat], color: colorOf(seat), person: personAt(seat), score: data.players.find((player) => player.seat === seat)?.score, stars: 2, fresh: 1 })))
    expect(data.players.filter((player) => player.isWinner)).toHaveLength(winners.length)
    const html = draw(data)
    expect(html).toContain(`aria-label="${won ? 'Round won' : `${who} won the round`}"`)
    const shown = html.slice(html.indexOf('ending-winners'))
    expect(shown.match(/class="star on"/g)).toHaveLength(2 * winners.length)
    expect(shown.match(/class="star "/g)).toHaveLength(winners.length)
  })
  it('has three stars beside every score, one filled for each round won, that name the Constellations', () => {
    const players = done.players.map((player, seat) => ({ ...player, wins: seat, constellations: (['leo', 'virgo', 'libra'] as const).slice(0, seat) }))
    const html = draw(dataOf({ ...done, phase: 'playing', players }))
    // You are last at the table.
    const seats = html.split('data-seat="').slice(1)
    expect(seats.map((seat) => [seat.match(/class="star on"/g)?.length ?? 0, seat.match(/class="star /g)?.length])).toEqual([[1, 3], [2, 3], [3, 3], [0, 3]])
    expect(html).toContain('Ash: 1 of 3 rounds won, under Leo')
    expect(html).toContain('Rook: 3 of 3 rounds won, under Leo, Virgo and Libra')
  })
  it('waits for a click to go on, and has no Next button', () => {
    const html = text(draw(dataOf(done)))
    expect(html).toContain('Click to continue')
    expect(html).not.toContain('Next')
  })
  it('offers a tiebreak when more than one player has 3 wins', () => {
    const players = done.players.map((player, seat) => ({ ...player, wins: seat < 2 ? 3 : 1 }))
    expect(dataOf({ ...done, players, winners: [0, 1] }).ending?.note).toBe('Shared with Ash. One more hand each to decide the game')
    // Tied again, so nobody has won yet.
    expect(dataOf({ ...done, players, winners: [0, 1], tiebreak: 1 }).ending?.won).toBe(null)
  })
  it('names whoever took the game', () => {
    const over = playBotGame(4, 5)
    const state = { ...over, players: over.players.map((player, seat) => ({ ...player, name: NAMES[seat] })) }
    expect(result(taroker.viewFor(state, 0))).toMatch(/^(You win|\w+ wins) the game$/)
    for (const champion of [0, 1]) {
      const { ending } = dataOf({ ...state, champions: [champion] })
      expect(ending).toMatchObject({ won: champion === 0, isGame: true, note: '', winners: [{ seat: champion, name: champion ? 'Ash' : 'You' }] })
      expect(ending?.who).toBe(champion ? 'Ash' : undefined)
    }
  }, 20_000)
})

describe('a hand up close', () => {
  const open = (hand: TableData['players'][0]['hands'][0], shape: Shape = 'computer') =>
    renderToStaticMarkup(<OpenHand hand={hand} color="#f2b632" screen={SCREENS[shape]} onClose={nothing} />)
  const played = (cards: PlayingCard[], as?: HandId) => {
    const result = taroker.applyAction(yours(cards), playAction(0, cards, as))
    if (!result.ok) throw new Error(result.reason)
    return dataOf(result.state).players[3].hands[0]
  }

  it.each(EVERY_SHAPE)('lists each card, the bonus and the total on a %s screen', (shape) => {
    const shown = text(open(played(twosAndJokers, 'four-of-a-kind'), shape))
    expect(shown).toMatch(/2 of Cups 2 2 of Swords 2 Joker as 2 2 Joker as 2 2 Four of a Kind bonus \+10 Total 18/)
  })
  it('leaves the bonus out when there is none', () => {
    const shown = text(open(played(twosAndJokers)))
    expect(shown).toMatch(/Joker 10 Joker 10 Total 24/)
    expect(shown).not.toContain('bonus')
  })
  it('says what every Tarot and Constellation added or took away', () => {
    const plain = scoreHand(nines)!
    const hand: HandScore = {
      ...plain,
      steps: [
        ...plain.steps,
        { type: 'effect', by: { kind: 'constellation', id: 'pisces' }, cards: [0, 0], hand: 10 },
        { type: 'effect', by: { kind: 'tarot', id: 'star' }, cards: [0, 3], hand: 0 },
        { type: 'effect', by: { kind: 'tarot', id: 'emperor' }, cards: [-3, -3], hand: 0 },
      ],
      total: 25,
    }
    expect(scoreLines(hand).map(({ label, detail, points }) => [label, detail, points])).toEqual([
      ['9 of Cups', '9 -3 The Emperor', '6'],
      ['9 of Wands', '9 +3 The Star -3 The Emperor', '9'],
      ['Pisces', '', '+10'],
    ])
    expect(runningTotals(hand.steps).at(-1)).toBe(hand.total)
    const star = TAROTS.taroker.find((tarot) => tarot.id === 'star')!
    const withTarot = { ...played(nines), extras: [{ id: 'star-0', item: { kind: 'tarot' as const, id: 'star', tarot: star }, name: 'The Star' }] }
    expect(open(withTarot)).toContain('aria-label="The Star"')
    const data = dataOf(yours(nines))
    const table = draw({ ...data, players: data.players.map((player) => (player.isYou ? { ...player, hands: [withTarot] } : player)) })
    expect(table).toMatch(/class="hand-cards".*class="extra".*The Star|class="hand-cards".*class="extra"/)
  })
})

describe('a Joker', () => {
  const became = (cards: PlayingCard[], as?: HandId) => {
    const hand = handsFrom(cards).find(({ hand }) => !as || hand === as)!
    return hand.cards.flatMap((card) => (card.as ? [jokerName(card.as)] : []))
  }
  it('says what it became', () => {
    expect(became([of('Q'), { joker: 1 }])).toEqual(['Joker as Queen'])
    expect(became([of('K'), of('J'), of('8'), of('2'), { joker: 1 }])).toEqual(['Joker as Cups'])
    expect(became([of('K'), of('Q'), of('J'), of('10'), { joker: 1 }])).toEqual(['Joker as Ace of Cups'])
    expect(became([{ joker: 1 }])).toEqual(['Joker'])
  })
})

describe('whose turn it is', () => {
  it.each([2, 3, 4])('lights up exactly one player, and at the altar everyone who is still choosing, all through a game of %i', (seats) => {
    let state = dealt(NAMES.slice(0, seats), 8)
    while (state.phase !== 'gameOver') {
      const lit = dataOf(state).players.filter((player) => player.isTurn).map((player) => player.seat)
      const waiting = taroker.waitingFor(state)
      expect(lit.sort()).toEqual(waiting)
      if (state.phase !== 'rituals') expect(waiting).toHaveLength(state.phase === 'playing' ? 1 : 0)
      if (state.phase !== 'roundEnd') expect(draw(dataOf(state)).match(/class="seat[^"]* turn/g)).toHaveLength(waiting.length)
      const next = state.phase !== 'roundEnd' ? null : taroker.applyAction(state, { type: 'nextRound' })
      state = next?.ok ? next.state : step(state)
    }
  }, 20_000)
  it('is said in that player\'s colour while no cards are picked, with a light under them and the others in the dark', () => {
    const theirs = dataOf(yours(queens, {}, { turn: 2 }))
    expect(theirs).toMatchObject({ turn: { seat: 2, color: colorOf(2), isYours: false }, prompt: { text: "Vesper's turn", color: colorOf(2) } })
    expect(draw(theirs)).toMatch(/class="table tt [^"]*has-turn their-turn.*class="turn-light"/)
    const mine = dataOf(yours(queens))
    expect(mine).toMatchObject({ turn: { seat: 0, isYours: true }, prompt: { text: 'Your turn', color: colorOf(0) } })
    expect(draw(mine)).toContain('has-turn my-turn')
    expect(dataOf(yours(queens), queens).prompt.color).toBeUndefined()
  })
  it('is nobody\'s while cards are dealt, and once the round is over', () => {
    const view = sceneOf(taroker.viewFor(yours(queens), 0))
    for (const scene of [{ ...view, isBetweenTurns: true }, { ...view, isSkyHidden: true }, { ...view, isUndealt: true }, sceneOf(taroker.viewFor(finishRound(yours(queens)), 0))]) {
      const data = tableData(scene, NONE, [], true)
      expect(data).toMatchObject({ turn: null, prompt: { text: '' } })
      expect(data.players.every(({ cardsShown }) => cardsShown === null)).toBe(true)
      expect(draw(data)).not.toMatch(/has-turn|turn-light|their-hand/)
    }
  })
  it('shows the backs of the others\' cards in their turn, and says nothing but how many they are', () => {
    const state = yours(queens, {}, { turn: 2 })
    expect(dataOf(state).players.map(({ cardsShown }) => cardsShown)).toEqual([null, state.players[2].hand.length, null, null])
    expect(draw(dataOf(state)).match(/class="their-hand"/g)).toHaveLength(1)
    expect(dataOf(yours(queens)).players.every(({ cardsShown }) => cardsShown === null)).toBe(true)
  })
  it.each(EVERY_SHAPE)('makes the letters smaller for a long name, never larger, on a %s screen', (shape) => {
    const [short, long] = ['Your turn', "Hierophant the Third's turn"].map((line) => parseFloat(lettersFor(line, shape)))
    expect(short).toBe(1.25)
    expect(long).toBeLessThanOrEqual(short)
    expect(long).toBeGreaterThan(0.5)
  })
  it('and only players in a tiebreak', () => {
    const state = yours(queens, {}, { tiebreak: 1, inRound: [0, 2], turn: 2 })
    const data = dataOf(state)
    expect(data).toMatchObject({ round: 'Tiebreak', message: 'One hand each, no discards' })
    expect(data.players.map((player) => [player.name, player.isTurn, player.isOut])).toEqual([
      ['Ash', false, true], ['Vesper', true, false], ['Rook', false, true], ['You', false, false],
    ])
  })
})

describe('the order you keep your cards in', () => {
  const cards = [of('2'), of('9'), of('Q'), of('5'), of('K')]
  const ids = (state: TarokerState, order: string[]) => dataOf(state, [], {}, true, order).hand.filter((card) => !card.special).map((card) => card.id)
  const mine = [cards[4], cards[0], cards[3], cards[2], cards[1]].map(cardId)

  it('starts as dealt', () => {
    expect(ids(yours(cards), [])).toEqual(cards.map(cardId))
  })
  it.each(['played', 'discarded'])('survives cards being %s and new ones drawn, which join at the end', (how) => {
    const kept = taroker.applyAction(yours(cards), { type: 'arrange', seat: 0, order: orderFor(taroker.viewFor(yours(cards), 0), mine) })
    if (!kept.ok) throw new Error(kept.reason)
    const state = kept.state
    const gone = [cards[0]]
    const result = taroker.applyAction(state, how === 'played' ? playAction(0, gone) : discardAction(0, gone))
    if (!result.ok) throw new Error(result.reason)
    const drawn = result.state.players[0].hand.filter((card) => !cards.includes(card)).map(cardId)
    expect(drawn.length).toBeGreaterThan(0)
    expect(ids(result.state, mine)).toEqual([...mine.filter((id) => id !== cardId(cards[0])), ...drawn])
  })
})

describe('the symbols on Play and Discard', () => {
  const pips = (left: number, of: number) => renderToStaticMarkup(<Pips left={left} of={of} shape="crosses" label="discards" />)
  it.each([
    [0, 2, 2, 0],
    [1, 2, 2, 1],
    [3, 3, 3, 3],
    [3, 2, 3, 3],
    [0, 5, 5, 0],
    [5, 5, 5, 5],
  ])('%i left of %i: %i symbols, %i of them bright, no number', (left, of, symbols, bright) => {
    const html = pips(left, of)
    expect([html.match(/<i/g)?.length ?? 0, html.match(/class="on"/g)?.length ?? 0]).toEqual([symbols, bright])
    expect(html).not.toContain('<b>')
    expect(html).toContain(`aria-label="${left} discards left"`)
  })
  it.each([[6, 6], [10, 10], [6, 2], [3, 6], [0, 6]])('%i left of %i: one symbol and the number', (left, of) => {
    const html = pips(left, of)
    expect(html.match(/<i/g)).toHaveLength(1)
    expect(html).toContain(`<b>${left}</b>`)
  })
})

describe('what opens over the table', () => {
  const panel = (name: PanelName, data: TableData) =>
    renderToStaticMarkup(<TablePanel panel={name} data={data} scene={sceneOf(taroker.viewFor(start, 0))} screen={SCREENS.upright} onClose={nothing} onTake={nothing} onOpen={nothing} onNewGame={nothing} onLeave={nothing} />)
  const start = dealt(NAMES, 3)

  it('the ladder of hands matches the rules file, bonus for bonus', () => {
    const shown = panel('hands', dataOf(start))
    const rungs = [...shown.matchAll(/<b>([^<]*)<\/b><em>([^<]*)<\/em>/g)].map(([, name, bonus]) => [name.toLowerCase(), bonus.replace('+', '')])
    const rules = readFileSync('docs/rules/TAROKER.md', 'utf8')
    const table = rules.slice(rules.indexOf('| Hand | Cards | Bonus |')).split('\n\n')[0].split('\n').slice(2)
      .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    expect(rungs).toEqual(table.map(([name, , bonus]) => [name.toLowerCase(), Number(bonus.replace(/\D/g, '')) > 0 ? bonus.replace(/\D/g, '') : '']))
    expect(rungs).toHaveLength(HANDS.length)
  })
  it('the draw pile only ever says how many', () => {
    expect(text(panel('draw', dataOf(start)))).toContain('47 cards left to draw')
    const html = panel('draw', dataOf(start)) + draw(dataOf(start))
    const mine = start.players[0].hand.map(playingCardName)
    for (const card of start.players[0].draw) if (!mine.includes(playingCardName(card))) expect(html).not.toContain(`"${playingCardName(card)}"`)
  })
  it('the discard pile shows everything in it, newest last, and its top card on the table', () => {
    expect(text(panel('discards', dataOf(start)))).toContain('Nothing discarded yet')
    const thrown = [...queens, spare]
    const result = taroker.applyAction(yours(thrown), discardAction(0, thrown))
    if (!result.ok) throw new Error(result.reason)
    const names = [...panel('discards', dataOf(result.state)).matchAll(/alt="([^"]+)"/g)].map((match) => match[1])
    expect(names).toEqual(thrown.map(playingCardName))
    expect(dataOf(result.state).discards.at(-1)?.name).toBe(playingCardName(spare))
  })
  it('the menu has a way back, a new game and a way out', () => {
    expect(text(panel('menu', dataOf(start)))).toMatch(/Keep playing Settings New game Main menu/)
  })
})

describe('the log', () => {
  const lines = (state: TarokerState) => dataOf(state).log.map(({ who, text }) => (who ? `${who.name} ${text}` : text))

  it('says what was played and for how much, but only how many cards were discarded', () => {
    let state = yours([...queens, ...nines])
    const played = taroker.applyAction(state, playAction(0, [...queens, ...nines]))
    if (!played.ok) throw new Error(played.reason)
    state = played.state
    const seat = state.turn
    const thrown = taroker.applyAction(state, discardAction(seat, state.players[seat].hand.slice(0, 3)))
    if (!thrown.ok) throw new Error(thrown.reason)
    expect(lines(thrown.state)).toEqual(['Round 1 · Canis Major', 'You played Two Pair: 42', `${NAMES[seat]} discarded 3 cards`])
  })
  it('has a heading for every round and tiebreak of a whole game, and ends with the winner', () => {
    // Ties are rare, so the last round here ends with two players on 3 wins.
    const ended: TarokerState[] = []
    playBotGame(4, 5, undefined, (state) => state.phase === 'roundEnd' && ended.push(state))
    let [over] = ended
    over = { ...over, players: over.players.map((player, i) => (i < 2 ? { ...player, wins: 3, constellations: ['leo', 'virgo', 'libra'] } : player)) }
    while (over.phase !== 'gameOver') {
      const [seat] = taroker.waitingFor(over)
      over = act(over, seat === undefined ? { type: 'nextRound' } : chooseMove(taroker.viewFor(over, seat)))
    }
    expect(over.tiebreak).toBeGreaterThan(0)
    const log = dataOf(over).log
    const headings = log.filter((line) => line.isHeading).map((line) => line.text)
    const rounds = headings.filter((heading) => !heading.startsWith('Tiebreak · '))
    expect(rounds.map((heading) => heading.split(' · ')[0])).toEqual(rounds.map((_, i) => `Round ${i + 1}`))
    expect(headings.length - rounds.length).toBe(over.tiebreak)
    expect(log.at(-1)).toMatchObject({ who: { name: over.players[over.champions[0]].name }, text: 'won the game' })
    expect(log.filter((line) => /tiebreak/.test(line.text)).length).toBe(over.tiebreak)
  })
})
