import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TAROTS } from '../../data'
import { cardId, type PlayingCard, type Rank } from '../../engine/cards'
import { chooseMove, playBotGame } from '../../games/taroker/bots'
import { handsFrom, scoreHand, type HandId, type HandScore } from '../../games/taroker/hands'
import { createGame, playAction, taroker, type TarokerState } from '../../games/taroker/rules'
import { playingCardName } from '../cards/catalogue'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { AREA, columnsFor } from './layouts/columns'
import { OpenHand } from './layouts/OpenHand'
import { TarokerTable } from './layouts/TarokerTable'
import { MenuPanel } from './MenuPanel'
import { scoreLines, tableData, type Selection, type TableActions, type TableData } from './tableData'
import { changeText, headline, jokerName } from './words'

const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  pick: nothing, choose: nothing, play: nothing, discard: nothing, sort: nothing, next: nothing, leave: nothing, openMenu: nothing, openHand: nothing,
}
const NONE: Selection = { picked: [], chosen: null, sortedBy: 'rank' }
const dataOf = (state: TarokerState, picked: PlayingCard[] = [], more: Partial<Selection> = {}, showEnd = true) =>
  tableData(taroker.viewFor(state, 0), { ...NONE, picked: picked.map(cardId), ...more }, showEnd)
const draw = (data: TableData, shape: Shape = 'computer') =>
  renderToStaticMarkup(<TarokerTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const step = (state: TarokerState) => {
  const seat = taroker.toAct(state)!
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
  const state = createGame(NAMES, 3)
  const players = state.players.map((player, seat) => (seat === 0 ? { ...player, hand, ...change } : player))
  return { ...state, players, turn: 0, ...more }
}

describe.each(EVERY_SHAPE)('the table on a %s screen', (shape) => {
  it('shows four players with you last, and seven cards', () => {
    const html = draw(dataOf(createGame(NAMES, 3)), shape)
    expect([...html.matchAll(/<h2>(\w+)<\/h2>/g)].map((match) => match[1])).toEqual(['Ash', 'Vesper', 'Rook', 'You'])
    expect(html.match(/class="fan-card/g)).toHaveLength(7)
  })
  it('never gives away a card in another hand', () => {
    const state = createGame(NAMES, 3)
    const html = draw(dataOf(state), shape)
    const mine = state.players[0].hand.map(playingCardName)
    for (const player of state.players.slice(1)) {
      for (const card of player.hand) if (!mine.includes(playingCardName(card))) expect(html).not.toContain(`"${playingCardName(card)}"`)
    }
  })
  it('starts with Play and Discard off, because nothing is picked', () => {
    const html = draw(dataOf(yours([...queens, spare])), shape)
    expect(html).toMatch(/<button class="tb go" disabled="">Play/)
    expect(html).toMatch(/<button class="tb" disabled="">Discard/)
    expect(text(html)).toContain('Pick cards')
  })
  it('offers every hand the cards can make, best one highlighted, and never a score', () => {
    const html = draw(dataOf(yours(twosAndJokers), twosAndJokers), shape)
    expect(html).toMatch(/aria-pressed="true">Two Pair<.*aria-pressed="false">Four of a Kind</)
    const controls = text(html.slice(html.indexOf('class="controls"')))
    expect(controls).not.toMatch(/\d/)
  })
  it('shows no places for things that are not in the game yet', () => {
    const html = draw(dataOf(finishRound(createGame(NAMES, 12))), shape)
    expect(text(html)).not.toMatch(/Constellation|Relic|Tarot|later/i)
    expect(html).not.toMatch(/aria-label="(Tarots|Playing cards)"/)
  })
  it('has every hand on the table at the end of a round, and a way on', () => {
    const done = finishRound(createGame(NAMES, 12))
    const html = draw(dataOf(done), shape)
    expect(html.match(/class="hand"/g)).toHaveLength(12)
    expect(html).toContain(`>${headline(taroker.viewFor(done, 0)).label}<`)
    expect(text(html)).toContain('Next round')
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
  it('three rows fit a computer without scrolling, starting large and shrinking together', () => {
    for (const [w, h] of [[1440, 900], [1024, 600], [1920, 1080]]) {
      const screen = screenFor(w, h)
      const room = screen.height - AREA.computer.top - AREA.computer.bottom
      const cards = [1, 2, 3].map((most) => columnsFor(screen, 4, most).card)
      expect(cards[0]).toBeGreaterThan(cards[2])
      cards.forEach((card, i) => expect((card * 1.4 + 4.6) * (i + 1)).toBeLessThanOrEqual(room + 0.001))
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
    expect(data.players.map((player) => player.isMarked)).toEqual([false, true, false, false])
    expect(dataOf(yours(queens, {}, { turn: 2 })).prompt.text).toBe("Vesper's turn")
  })
  it('gives every player a colour of their own', () => {
    expect(new Set(dataOf(createGame(NAMES, 3)).players.map((player) => player.color)).size).toBe(4)
  })
  it('says who starts, then how many cards someone discarded, not which', () => {
    let state = createGame(NAMES, 3)
    expect(dataOf(state).message).toMatch(/^Round 1\. (You go|\w+ goes) first$/)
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
  it('holds back the result for a moment after the last hand', () => {
    const done = finishRound(createGame(NAMES, 12))
    expect(dataOf(done, [], {}, false)).toMatchObject({ heading: null, end: null, canPlay: false })
    expect(dataOf(done)).toMatchObject({ end: { next: 'Next round', isGameOver: false } })
  })
})

describe('the end of a round', () => {
  const done = finishRound(createGame(NAMES, 12))
  it.each([
    [[0], 'You win the round'],
    [[2], 'Vesper wins the round'],
    [[0, 3], 'You and Rook tie'],
    [[0, 1, 2], 'Three way tie'],
    [[0, 1, 2, 3], 'Four way tie'],
  ])('names the winners: %j', (winners, label) => {
    const data = dataOf({ ...done, winners })
    expect(data.heading?.label).toBe(label)
    expect(data.players.filter((player) => player.isMarked)).toHaveLength(winners.length)
    if (winners.length > 1) expect(data.prompt.note).toBe('Every tied player wins the round')
  })
  it('offers a tiebreak when more than one player has 3 wins', () => {
    const players = done.players.map((player, seat) => ({ ...player, wins: seat < 2 ? 3 : 1 }))
    expect(dataOf({ ...done, players, winners: [0, 1] })).toMatchObject({
      end: { next: 'Tiebreak' }, prompt: { note: 'One more hand each to decide the game' },
    })
  })
  it('offers another game or the main menu when the game is over', () => {
    const over = playBotGame(4, 5)
    const state = { ...over, players: over.players.map((player, seat) => ({ ...player, name: NAMES[seat] })) }
    const data = dataOf(state)
    expect(data.heading?.label).toMatch(/^(You win|\w+ wins) the game$/)
    expect(text(draw(data))).toMatch(/Play again Main menu/)
  })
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
  it('has room for what Tarots will add, multiply and say', () => {
    const plain = scoreHand(nines)!
    const hand: HandScore = {
      ...plain,
      cards: [{ ...plain.cards[0], points: 12, changed: { from: 9, changes: [{ by: 'The Star', add: 3 }] } }, plain.cards[1]],
      changes: [{ by: 'The Sun', times: 2 }],
      total: 42,
    }
    expect(scoreLines(hand).map(({ label, detail, points }) => [label, detail, points])).toEqual([
      ['9 of Cups', '9 +3 The Star', '12'],
      ['9 of Wands', '', '9'],
      ['Whole hand', 'x2 The Sun', ''],
    ])
    const star = TAROTS.taroker.find((tarot) => tarot.id === 'star')!
    const withTarot = { ...played(nines), extras: [{ item: { kind: 'tarot' as const, id: 'star', tarot: star }, name: 'The Star' }] }
    expect(open(withTarot)).toContain('aria-label="The Star"')
    const data = dataOf(yours(nines))
    const table = draw({ ...data, players: data.players.map((player) => (player.isYou ? { ...player, hands: [withTarot] } : player)) })
    expect(table).toMatch(/class="hand-cards".*class="extra".*The Star|class="hand-cards".*class="extra"/)
  })
  it('writes changes with plain signs', () => {
    expect(changeText({ by: 'The Moon', add: -3 })).toBe('-3 The Moon')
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

describe('the menu', () => {
  it('lists every hand and its bonus', () => {
    const shown = text(renderToStaticMarkup(<MenuPanel screen={SCREENS.upright} onClose={nothing} onNewGame={nothing} onLeave={nothing} />))
    expect(shown).toContain('Royal Flush 5 +25')
    expect(shown).toContain('High Card 1 -')
  })
})
