import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cardId, type PlayingCard } from '../../engine/cards'
import { chooseMove, playBotGame } from '../../games/taroker/bots'
import { scoreHand } from '../../games/taroker/hands'
import { createGame, playAction, taroker, type TarokerState } from '../../games/taroker/rules'
import { playingCardName } from '../cards/catalogue'
import { MenuPanel, PlayerPanel, RoundEnd } from './Panels'
import { SidePanels } from './layouts/SidePanels'
import { tableData, type TableActions } from './tableData'
import { jokerNotes } from './words'

const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
const nothing = () => {}
const actions: TableActions = { pick: nothing, play: nothing, discard: nothing, sort: nothing, openMenu: nothing, openPlayer: nothing }
const table = (state: TarokerState) =>
  renderToStaticMarkup(<SidePanels data={tableData(taroker.viewFor(state, 0), [], 'rank')} actions={actions} covered={false} />)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const step = (state: TarokerState) => {
  const seat = taroker.toAct(state)!
  const result = taroker.applyAction(state, chooseMove(taroker.viewFor(state, seat)))
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

describe('the table', () => {
  it('shows four players with you last, and seven cards', () => {
    const html = table(createGame(NAMES, 3))
    expect([...html.matchAll(/<span class="name">(\w+)<\/span><span class="score"/g)].map((match) => match[1])).toEqual([
      'Ash', 'Vesper', 'Rook', 'You',
    ])
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(7)
  })
  it('never gives away a card in another hand', () => {
    const state = createGame(NAMES, 3)
    const html = table(state)
    const mine = state.players[0].hand.map(playingCardName)
    for (const player of state.players.slice(1)) {
      for (const card of player.hand) if (!mine.includes(playingCardName(card))) expect(html).not.toContain(`"${playingCardName(card)}"`)
    }
  })
  it('starts with Play and Discard off, because nothing is picked', () => {
    const html = table({ ...createGame(NAMES, 3), turn: 0 })
    expect(html).toMatch(/<button class="t-btn go" disabled="">Play/)
    expect(html).toMatch(/<button class="t-btn" disabled="">Discard/)
  })
  it('says what was just played and how it scored', () => {
    let state = createGame(NAMES, 3)
    while (state.log.at(-1)?.type !== 'play') state = step(state)
    const last = state.log.at(-1)!
    if (last.type !== 'play') throw new Error()
    expect(text(table(state))).toContain(`${NAMES[last.seat]} played`)
    expect(text(table(state))).toContain(`${last.hand.name}: `)
  })
  it('tells you how many cards were discarded, not which', () => {
    let state = createGame(NAMES, 3)
    while (state.log.at(-1)?.type !== 'discard') state = step(state)
    expect(text(table(state))).toMatch(/\w+ discarded \d cards?\. /)
  })
})

describe('what every layout is given', () => {
  const queens: PlayingCard[] = [{ suit: 'swords', rank: 'Q' }, { suit: 'cups', rank: 'Q' }]
  const nines: PlayingCard[] = [{ suit: 'cups', rank: '9' }, { suit: 'wands', rank: '9' }]
  const spare: PlayingCard = { suit: 'pentagrams', rank: '4' }
  const mine: PlayingCard[] = [spare, ...queens, { joker: 1 }, ...nines]
  /** Your turn, holding the cards above. */
  const yours = (change: Partial<TarokerState['players'][0]> = {}, more: Partial<TarokerState> = {}) => {
    const state = createGame(NAMES, 3)
    const players = state.players.map((player, seat) => (seat === 0 ? { ...player, hand: mine, ...change } : player))
    return { ...state, players, turn: 0, ...more }
  }
  const data = (state: TarokerState, picked: PlayingCard[] = []) => tableData(taroker.viewFor(state, 0), picked.map(cardId), 'rank')

  it('names and scores what you picked, and says what the Joker became', () => {
    const { selection, canPlay, canDiscard } = data(yours(), [...queens, ...nines, { joker: 1 }])
    expect(selection).toEqual({ title: 'Full House', detail: '54 + 8', total: 62, jokers: ['Joker = Queen'] })
    expect([canPlay, canDiscard]).toEqual([true, true])
  })
  it('turns Play off for anything that is not a hand, but still allows a discard', () => {
    const { selection, canPlay, canDiscard } = data(yours(), [...queens, spare])
    expect(selection).toMatchObject({ title: 'Not a hand', total: null })
    expect([canPlay, canDiscard]).toEqual([false, true])
  })
  it('turns Discard off when none are left', () => {
    expect(data(yours({ discardsLeft: 0 }), queens)).toMatchObject({ canPlay: true, canDiscard: false })
  })
  it('turns both off when it is not your turn', () => {
    expect(data(yours({}, { turn: 2 }), queens)).toMatchObject({ canPlay: false, canDiscard: false })
  })
  it('has everything the other layout sketches show too', () => {
    const { players, you, sortedBy, hand } = data(yours({ wins: 2, handsLeft: 1 }, { dealer: 1 }), queens)
    expect(players.map((player) => player.name)).toEqual(['Ash', 'Vesper', 'Rook', 'You'])
    expect(players[0]).toMatchObject({ cardsInHand: 7, handsLeft: 3, discardsLeft: 2, wins: 0, score: 0, isDealer: true, isYou: false })
    expect(you).toMatchObject({ cardsInHand: 6, handsLeft: 1, wins: 2, isTurn: true, isYou: true })
    expect(sortedBy).toBe('rank')
    expect(hand.filter((card) => card.picked).map((card) => card.name)).toEqual(['Queen of Cups', 'Queen of Swords'])
  })
  it('gives the last hand, ready to print', () => {
    const played = taroker.applyAction(yours(), playAction(0, [...queens, ...nines, { joker: 1 }]))
    if (!played.ok) throw new Error(played.reason)
    expect(data(played.state).last).toMatchObject({ text: 'You played a Full House', sum: '54 + 8', hand: { total: 62 } })
    expect(data(yours()).last).toBeNull()
  })
})

describe('a Joker', () => {
  const joker: PlayingCard = { joker: 1 }
  const cups = (...ranks: ('K' | 'J' | '8' | '2' | 'Q')[]): PlayingCard[] => ranks.map((rank) => ({ suit: 'cups', rank }))
  it('says what it became', () => {
    expect(jokerNotes(scoreHand([...cups('Q'), joker])!)).toEqual(['Joker = Queen'])
    expect(jokerNotes(scoreHand([...cups('K', 'J', '8', '2'), joker])!)).toEqual(['Joker = Cups (10)'])
    expect(jokerNotes(scoreHand([joker])!)).toEqual(['Joker = 10'])
  })
})

describe('the end of a round', () => {
  const end = (state: TarokerState) =>
    text(renderToStaticMarkup(<RoundEnd view={taroker.viewFor(state, 0)} onNext={nothing} onAgain={nothing} onLeave={nothing} />))
  const label = (state: TarokerState) =>
    /role="dialog"[^>]*aria-label="([^"]+)"/.exec(
      renderToStaticMarkup(<RoundEnd view={taroker.viewFor(state, 0)} onNext={nothing} onAgain={nothing} onLeave={nothing} />),
    )![1]
  let done = createGame(NAMES, 12)
  while (done.phase === 'playing') done = step(done)

  it("shows everyone's three hands and totals, and offers the next round", () => {
    const shown = end(done)
    for (const player of taroker.viewFor(done, 0).players) {
      expect(shown).toContain(player.name)
      expect(shown).toContain(` ${player.score} `)
      for (const hand of player.played) expect(shown).toContain(hand.name)
    }
    expect(shown).toContain('Next round')
  })
  it.each([
    [[0], 'You win the round'],
    [[2], 'Vesper wins the round'],
    [[0, 3], 'You and Rook tie'],
    [[0, 1, 2], 'Three way tie'],
    [[0, 1, 2, 3], 'Four way tie'],
  ])('names the winners: %j', (winners, heading) => expect(label({ ...done, winners })).toBe(heading))
  it('offers another game or the main menu when the game is over', () => {
    const over = playBotGame(4, 5)
    const state = { ...over, players: over.players.map((player, seat) => ({ ...player, name: NAMES[seat] })) }
    expect(label(state)).toMatch(/^(You win|\w+ wins) the game$/)
    expect(end(state)).toMatch(/Play again Main menu/)
  })
})

describe('panels', () => {
  it('a player shows each hand this round, with the points of every card', () => {
    const [player] = taroker.viewFor({ ...createGame(NAMES, 3) }, 0).players
    const hand = scoreHand([{ suit: 'cups', rank: 'A' }, { suit: 'wands', rank: 'A' }, { joker: 2 }])!
    const shown = text(renderToStaticMarkup(<PlayerPanel player={{ ...player, played: [hand], score: 33 }} onClose={nothing} />))
    expect(shown).toMatch(/11 11 = Ace 11 Three of a Kind Cards 33, no bonus 33/)
  })
  it('the menu lists every hand and its bonus', () => {
    const shown = text(renderToStaticMarkup(<MenuPanel onClose={nothing} onNewGame={nothing} onLeave={nothing} />))
    expect(shown).toContain('Royal Flush 5 +25')
    expect(shown).toContain('High Card 1 -')
  })
})
