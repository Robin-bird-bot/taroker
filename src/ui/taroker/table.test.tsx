import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { chooseMove, playBotGame } from '../../games/taroker/bots'
import { scoreHand } from '../../games/taroker/hands'
import { createGame, taroker, type TarokerState } from '../../games/taroker/rules'
import { playingCardName } from '../cards/catalogue'
import { MenuPanel, PlayerPanel, RoundEnd } from './Panels'
import { jokerNotes } from './PlayedHand'
import { Table } from './Table'

const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
const nothing = () => {}
const table = (state: TarokerState) =>
  renderToStaticMarkup(<Table view={taroker.viewFor(state, 0)} covered={false} onMenu={nothing} onPlayer={nothing} />)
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
