import { describe, expect, it } from 'vitest'
import { keyOf } from '../cards'
import { taroker } from '../rules'
import { withPlayer, type HeldTarot, type RitualId, type TarokerState, type TarotId } from '../state'
import { act, altarWith, burden, give, hold, lay, marked, missing, myTurn, stack, table, throughAltar, useTarot } from '../testing'
import { THEMED_IDS } from '../themes'
import { chooseMove, tidyUp } from '.'
import { costOfTarot } from './burdens'

/* How bots deal with Burdens and themed Tarots. */

const [ME, ASH] = [0, 1]
const view = (state: TarokerState) => taroker.viewFor(state, ME)
const move = (state: TarokerState) => chooseMove(view(state))
/** Exactly these cards, with what is on them, and no Tarots. */
const holding = (text: string, marks: Parameters<typeof marked>[1] = {}) => give(withPlayer(hold(myTurn(), ME, ''), ME, () => ({ tarots: [] })), ME, marked(text, marks))
const noDiscards = (state: TarokerState, handsLeft = 3) => withPlayer(state, ME, () => ({ discardsLeft: 0, handsLeft }))
/** A turn with these Rituals in play, these cards and these Tarots. */
const under = (rituals: RitualId[], hand: string, tarots: HeldTarot[]) => noDiscards(hold({ ...throughAltar(lay(altarWith(rituals), ME, ...rituals)), turn: ME }, ME, hand, tarots))
/** What they answer until there is nothing left to ask. */
function answers(state: TarokerState): { state: TarokerState; picks: string[][] } {
  const picks: string[][] = []
  while (state.pending) {
    const action = move(state)
    if (action.type !== 'choose' || !action.picks) throw new Error('Not an answer')
    picks.push(action.picks)
    state = act(state, action)
  }
  return { state, picks }
}

describe('how bots keep their cards', () => {
  const order = (state: TarokerState) => tidyUp(state, [ME]).players[ME].hand.map(keyOf)
  it('lays Sanguine cards side by side', () => {
    const state = burden(hold(myTurn(), ME, '9c Ks 4c 7w Jc'), ME, { id: 'corrupted', stacks: 2, suit: 'cups' })
    expect(order(state).slice(-3).sort()).toEqual(['cups-4', 'cups-9', 'cups-J'])
  })
  it('lays the sick ones together at one end, with the least beside them', () => {
    const state = give(myTurn(), ME, marked('Kc 9s 3c 7w 2p', { '9s': { infected: 1 }, '2p': { infected: 2 } }))
    expect(order(state).slice(-3)).toEqual(['cups-3', 'swords-9', 'pentagrams-2'])
  })
  it('leaves everything where it is when it does not matter', () => {
    const state = hold(myTurn(), ME, '9c Ks 4c')
    expect(tidyUp(state, [ME])).toBe(state)
  })
})

describe('bots and what Burdens do to cards', () => {
  it('play what is on fire before it burns up', () => {
    expect(move(noDiscards(holding('Ks Qw 8c 5p 3s 2w', { Qw: { fire: true } })))).toMatchObject({ type: 'play', cards: ['wands-Q'] })
    // There is no next turn to save it from.
    expect(move(noDiscards(holding('Ks 7w 5p 3s 2w', { '7w': { fire: true } }), 1))).toMatchObject({ type: 'play', cards: ['swords-K'] })
  })
  it('play cards they cannot see along with a hand that has room for them', () => {
    const state = noDiscards(holding('Ks Kw 8c 5p', { '8c': { blind: 1 }, '5p': { blind: 2 } }))
    const action = move(state)
    const picked = action.type === 'play' ? action.cards : []
    expect([picked.length, picked.includes('swords-K'), picked.includes('wands-K')]).toEqual([4, true, true])
    expect(taroker.applyAction(state, action).ok).toBe(true)
  })
})

describe('bots weigh the Burden against what a themed Tarot gives', () => {
  // Fiery Justice adds 2 to the King of Wands.
  const kings = 'Kw Ks 7c 5s 3c'
  it('leave it when it gives less than its Burden costs', () => {
    expect(move(noDiscards(hold(myTurn(), ME, kings, ['fiery-justice'])))).not.toHaveProperty('tarots')
  })
  it('play it when the Sigil against that Burden is theirs', () => {
    expect(move(under([39], kings, ['fiery-justice']))).toMatchObject({ type: 'play', tarots: ['fiery-justice'] })
    expect(move(under([42], kings, ['fiery-justice']))).not.toHaveProperty('tarots')
  })
  it('play it when it is worth more than that', () => {
    // Three Kings and two Queens: only face cards.
    expect(move(noDiscards(hold(myTurn(), ME, 'Kc Ks Kw Qw Qp 2s', ['fiery-emperor'])))).toMatchObject({ tarots: ['fiery-emperor'] })
  })
  it('count nothing for a Burden that Swiftmend takes away again, once the round is nearly over', () => {
    const state = under([47], kings, ['celestial-star'])
    const last = withPlayer(state, ME, () => ({ handsLeft: 1 }))
    expect(costOfTarot(view(last), 'celestial-star')).toBe(0)
    expect(costOfTarot(view(noDiscards(hold(myTurn(), ME, kings, ['celestial-star']), 1)), 'celestial-star')).toBeGreaterThan(5)
  })
  it('count less for more of the same while the game may be over soon', () => {
    const state = hold(myTurn(), ME, kings, ['plagued-justice'])
    const nearly = withPlayer(state, ASH, () => ({ wins: 2 }))
    expect(costOfTarot(view(nearly), 'plagued-justice')).toBeLessThan(costOfTarot(view(state), 'plagued-justice'))
  })
})

/* The bots hardly ever find these worth it, so their games may go by without one. Here each of them is. */
describe('bots know when these pay', () => {
  const uses = (state: TarokerState, tarot: TarotId) => {
    const action = move(state)
    return (action.type === 'tarot' && action.tarot === tarot) || (action.type === 'play' && action.tarots?.includes(tarot) === true)
  }
  it('Fiery Chariot, with two good hands that share their suits', () => {
    expect(uses(under([39], 'Kc Ks Qc Qs Jc Js 2p', ['fiery-chariot']), 'fiery-chariot')).toBe(true)
    expect(uses(noDiscards(hold(myTurn(), ME, 'Kc Ks 7w 5p 3c', ['fiery-chariot'])), 'fiery-chariot')).toBe(false)
  })
  it('Fiery Sun, when burning does not hurt', () => expect(uses(under([39], 'Kc Ks 7w 5p 3c', ['fiery-sun']), 'fiery-sun')).toBe(true))
  it('Celestial Moon and Magician, when they cannot go blind', () => {
    expect(uses(under([40], 'Kc Ks 7w 5p 3c', ['celestial-moon']), 'celestial-moon')).toBe(true)
    expect(uses(under([40], 'Kc Ks 7w 5p 3c', ['celestial-magician']), 'celestial-magician')).toBe(true)
  })
  it('Celestial Justice, with many Swords and Wands', () => expect(uses(under([40], '9s 9w 8s 8w 2c', ['celestial-justice']), 'celestial-justice')).toBe(true))
  it('Celestial Judgement, with hands that have room for many cards', () => {
    const state = table(table(under([40], 'Kc 7w 5p 3c 2s', ['celestial-judgement']), ME, 'Kp Ks Qp Qs Qw'), ME, '9c 9s 8c 8s')
    expect(uses(noDiscards(state, 1), 'celestial-judgement')).toBe(true)
  })
  it('Hexed Magician, with nothing in hand and no discards', () => expect(uses(under([43], '9c 7w 5p 3c 2s', ['hexed-magician']), 'hexed-magician')).toBe(true))
  it('Plagued World, for a poor hand', () => {
    const state = withPlayer(table(under([42], 'Kc 7w 5p 3c 2s', ['plagued-world']), ME, '2c 2w'), ME, () => ({ handsLeft: 2 }))
    expect(uses(state, 'plagued-world')).toBe(true)
  })
})

describe('bots answer what themed Tarots ask', () => {
  it('burn the face cards they do not need with Fiery Devil', () => {
    const state = useTarot(noDiscards(hold(table(myTurn(), ME, 'Ac As'), ME, '9c 9s 9w Kp Qc'), 1), 'fiery-devil', ME)
    expect(answers(state).picks).toEqual([['pentagrams-K', 'cups-Q']])
  })
  it('add to a hand across with Corrupted Tower', () => {
    const { state } = answers(useTarot(withPlayer(hold(table(myTurn(), ME, 'Kc Kp'), ME, 'Ks Kw 9s 5w 2c'), ME, () => ({ handsLeft: 0 })), 'corrupted-tower', ME))
    expect([state.players[ME].hand.length, missing(state)]).toEqual([3, null])
  })
  it('take the new cards of Celestial Star when they are better, and their own when not', () => {
    const start = noDiscards(hold(myTurn(), ME, 'Kc Ks 7w 5p 3c', ['celestial-star']))
    expect(answers(act(stack(start, ME, 'Kw Kp 9c'), { type: 'tarot', seat: ME, tarot: 'celestial-star' })).picks.at(-1)).toEqual(['new'])
    expect(answers(act(stack(start, ME, '2w 4p 9c'), { type: 'tarot', seat: ME, tarot: 'celestial-star' })).picks.at(-1)).toEqual(['old'])
  })
  it('guess the suit they have seen coming', () => {
    const state = { ...myTurn() }
    const known = act(hold(stack(state, ME, '4p'), ME, '9c 7w 5p 3c 2s 6s', ['hexed-magician']), { type: 'tarot', seat: ME, tarot: 'hexed-magician' })
    expect(known.pending).toMatchObject({ of: 'hand' })
    expect(answers(known).state.pending).toBeNull()
  })
  it.each(THEMED_IDS)('%s: whatever it asks, there is an answer, and no card gets lost', (tarot) => {
    for (const seat of [ME, ASH]) {
      const ready = table(table(table(noDiscards(hold(myTurn(), ME, 'Kc Ks Qw 9p 7w 5p 3c')), ME, 'Jc Js Jw 9c 9s'), ME, '4c 5c 6c 7c 8c'), ASH, 'Kw Kp Qc Qs')
      let state: TarokerState
      try {
        state = useTarot(withPlayer(ready, ME, () => ({ discardsLeft: 1 })), tarot, seat)
      } catch {
        continue // It cannot be played like this.
      }
      expect(missing(answers(state).state)).toBeNull()
    }
  })
})

describe('bots and the Rituals about Burdens', () => {
  const lies = (state: TarokerState) => {
    const action = move(state)
    return action.type === 'place' ? action.ritual : null
  }
  it('lay a guarding Sigil against a Burden they have, and not against the others', () => {
    const state = burden(altarWith([39, 42]), ME, { id: 'plagued', stacks: 4 })
    expect(lies(state)).toBe(42)
  })
  it('lay Relic of Purity when they have something to be cured of', () => {
    expect(lies(burden(altarWith([245]), ME, { id: 'celestial', stacks: 3 }))).toBe(245)
    expect(lies(altarWith([245]))).toBeNull()
  })
  it('lay Bounty of Healing in a round where Burdens end', () => {
    const ending = burden(burden(altarWith([102, 97]), ASH, { id: 'fiery', stacks: 1 }, { id: 'hexed', stacks: 1 }), 2, { id: 'plagued', stacks: 1 })
    expect([lies(ending), lies(altarWith([102, 97]))]).toEqual([102, 97])
  })
})
