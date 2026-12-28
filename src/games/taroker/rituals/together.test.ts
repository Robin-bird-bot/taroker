import { describe, expect, it } from 'vitest'
import { isJoker } from '../../../engine/cards'
import { changeInHand, legalHands, stepPoints } from '../scoring'
import { discardAction, playAction, taroker } from '../rules'
import { withPlayer, type Active, type RitualId, type TarokerState } from '../state'
import { act, altarWith, backToMe, choose, hold, missing, newRound, playNow, playRituals, table, throughAltar, totals, withRituals } from '../testing'
import { RITUAL_IDS, RITUALS, typeOf } from '.'

/* Rituals that meet each other, and what has to be true of every one of them. */

const ME = 0
const RIVAL = 1
const mine = (state: TarokerState) => state.players[ME]
const view = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const WORKING = RITUAL_IDS.filter((id) => typeOf(id) !== 'specialty')
/** Puts these in play without the altar. */
const has = (state: TarokerState, seat: number, ...active: Active[]) => withPlayer(state, seat, () => ({ active }))
const SAMPLES = ['Kp Kc 3s 3w', '5c 6c 7c 8c 9c', 'Ap *', '* *', 'Qp Qc Qs *', 'Kc Jc 8c 5c *', '7p', '5c 6p 7c 8c 9w', 'Ap Ac As 5p 5c']

describe('the steps of a score', () => {
  it.each(['canis-major', 'aries', 'andromeda', 'cancer'] as const)('always add up to the total, with every Ritual, under %s', (sky) => {
    for (const id of WORKING) {
      const setup = has(withRituals([], { sky }), ME, { id, ranks: ['3', '5', 'K', 'A'], suits: ['cups', 'swords'] })
      for (const text of SAMPLES) {
        let state = table(setup, ME, text)
        state = act(hold({ ...state, turn: RIVAL }, RIVAL, 'Kp', ['emperor', 'hermit']), { type: 'tarot', seat: RIVAL, tarot: 'emperor', on: { seat: ME, hand: 0 } })
        for (const hand of view(state).players[ME].played) {
          expect(hand.steps.reduce((sum, step) => sum + stepPoints(step), 0), `${id} on ${text}`).toBe(hand.total)
          expect(hand.total).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })
  it('says nothing about a Ritual that changed nothing', () => {
    expect(view(playNow(withRituals([86]), 'Kp')).players[ME].played[0].steps).toHaveLength(1)
  })
  it('lists Potions after the Constellation and before Tarots, and hand Potions after the bonus', () => {
    const state = act(hold(withRituals([88, 95]), ME, 'Kc Jc 8c 5c 2c', ['star']), playAction(ME, hold(withRituals([]), ME, 'Kc Jc 8c 5c 2c').players[ME].hand, undefined, ['star']))
    const order = view(state).players[ME].played[0].steps.map((step) => (step.type === 'effect' ? step.by.id : step.type)).filter((name) => name !== 'card')
    expect(order).toEqual([88, 'star', 'bonus', 'canis-major', 95])
  })
})

describe('Size, Restriction and Cycles', () => {
  it('make straights and flushes of 4, 5 and 6 cards, around the Ace, and take away for 4 only', () => {
    const setup = withRituals([64, 218, 219])
    const of = (text: string) => view(playNow(setup, text)).players[ME].played[0]
    const lost = (text: string) => of(text).steps.flatMap((step) => (step.type === 'effect' && step.by.kind === 'ritual' ? [step.hand] : []))
    for (const [text, hand, change] of [
      ['Kc Ap 2c 3s', 'straight', [-3]],
      ['Qp Kc Ap 2c 3s', 'straight', []],
      ['Jp Qp Kc Ap 2c 3s', 'straight', []],
      ['Kc Ac 2c 3c', 'straight-flush', [-11]],
      ['Kc 9c 2c 5c', 'flush', [-8]],
    ] as const) expect([of(text).hand, lost(text)], text).toEqual([hand, change])
  })
})

describe('Shapeshift and Funk', () => {
  it('gives the empty Joker 4 points and no more', () => {
    expect(totals(playNow(withRituals([78, 207]), '*'), ME)).toEqual([4])
  })
})

describe('Protection and Stonewall against War', () => {
  /** What a King is still worth when The Hermit, which would double it, takes it away instead. */
  const hit = (active: Active) => {
    const state = has(hold(table(withRituals([223]), RIVAL, 'Kp'), ME, '2c', ['hermit']), RIVAL, active)
    return totals(act(state, { type: 'tarot', seat: ME, tarot: 'hermit', on: { seat: RIVAL, hand: 0 } }), RIVAL)[0]
  }
  it('keeps the card, when its rank is safe', () => {
    expect([hit({ id: 70 }), hit({ id: 80, ranks: ['K'] }), hit({ id: 80, ranks: ['Q'] })]).toEqual([13, 13, 0])
  })
  it('does not stop what is taken from the whole hand', () => {
    const state = has(hold(table(withRituals([]), RIVAL, 'Kp Kc'), ME, '2c', ['moon']), RIVAL, { id: 70 })
    const after = act(state, { type: 'tarot', seat: ME, tarot: 'moon', on: { seat: RIVAL, hand: 0 } })
    expect(totals(after, RIVAL)[0]).toBe(totals(state, RIVAL)[0] - 4)
  })
})

describe('Eternatome with every Tome, and Permapotion with every Potion', () => {
  const tomes = RITUAL_IDS.filter((id) => RITUALS[48].attaches!(id))
  const potions = RITUAL_IDS.filter((id) => RITUALS[49].attaches!(id))
  /** Answers with the first things offered. */
  const answered = (state: TarokerState): TarokerState => {
    while (state.pending?.type === 'pick') state = choose(state, ...state.pending.options.slice(0, state.pending.min))
    return state
  }
  it('knows all of them', () => expect([tomes.length, potions.length]).toEqual([18, 20]))
  it.each([...tomes, ...potions])('%i stays for three rounds, and nothing gets lost', (id) => {
    const sigil: RitualId = typeOf(id) === 'tome' ? 48 : 49
    const rival = (state: TarokerState) => has(state, RIVAL, { id: 208 })
    let state = throughAltar(answered(playRituals({ ...altarWith([sigil, id]), ...(id === 81 && { players: rival(altarWith([sigil, id])).players }) }, [sigil, id])))
    for (let round = 0; round < 3; round++) {
      expect(mine(state).active).toMatchObject([{ id: sigil, with: { id } }])
      if (id !== 81) expect(missing(state)).toBeNull()
      state = answered(act(state, discardAction(ME, mine(state).hand.slice(0, 3))))
      state = backToMe(state)
      state = answered(act(state, playAction(ME, mine(state).hand.slice(0, 1))))
      state = newRound(state)
      state = answered(act(state, { type: 'begin', seat: ME }))
      state = throughAltar(state)
    }
  })
  it('counts the same Potion once on its own and once attached', () => {
    const one = totals(playNow(withRituals([85]), 'Kp'), ME)[0]
    expect(totals(playNow(has(withRituals([]), ME, { id: 49, with: { id: 85 } }, { id: 81, copies: 85 }), 'Kp'), ME)[0]).toBe(one + 3)
  })
})

describe('what a card in your hand shows', () => {
  it('has the Potions in it', () => {
    expect(changeInHand({ rank: 'K', suit: 'pentagrams' }, 'canis-major', [{ id: 85 }, { id: 89 }])).toBe(6)
    expect(changeInHand({ joker: 1 }, 'canis-major', [{ id: 207 }])).toBe(4)
    expect(changeInHand({ rank: '3', suit: 'cups' }, 'aries', [{ id: 70 }])).toBe(0)
  })
})

describe('every legal hand', () => {
  it('is found with up to 13 cards, quickly enough', () => {
    const works = [{ id: 64 }, { id: 218 }, { id: 219 }]
    const cards = hold(withRituals([]), ME, 'Kp Kc Qs Qw Jp 10c 9s 8w 7p Ac 2c * *').players[ME].hand
    const began = performance.now()
    const all = legalHands(cards, 'canis-major', { works })
    expect(all.length).toBeGreaterThan(100)
    expect(all.some(({ cards }) => cards.length === 6)).toBe(true)
    expect(performance.now() - began).toBeLessThan(4000)
  })
})

describe('what others can see', () => {
  it('is the same, whatever you hold, keep in your decks or have on the altar', () => {
    for (const id of WORKING) {
      const state = has(withRituals([]), ME, { id, ranks: ['3'], suits: ['cups', 'swords'] })
      const other = withPlayer(state, ME, ({ hand, draw, rituals, ritualDeck, tarots, tarotDeck }) => ({
        hand: draw.slice(0, hand.length),
        draw: [...hand, ...draw.slice(hand.length)].reverse(),
        rituals: ritualDeck.slice(0, rituals.length),
        ritualDeck: [...rituals, ...ritualDeck.slice(rituals.length)].reverse(),
        tarots: tarotDeck.slice(0, tarots.length),
        tarotDeck: [...tarotDeck.slice(tarots.length), ...(tarots as typeof tarotDeck)].reverse(),
      }))
      expect(view(other, RIVAL), String(id)).toEqual(view(state, RIVAL))
    }
  })
  it('never holds the name of a card that was drawn, eaten, kept or dug up', () => {
    // Each of these writes down something only its player may know.
    const secrets: TarokerState[] = [
      act(withRituals([244, 75]), discardAction(ME, mine(withRituals([244, 75])).hand)),
      act(withRituals([238], { hand: 'Ap 10c Js' }), discardAction(ME, hold(withRituals([]), ME, 'Ap 10c Js').players[ME].hand)),
      playNow(withRituals([211, 212, 240]), '7p'),
    ]
    for (const state of secrets) {
      const seen = JSON.stringify(view(state, RIVAL).log.filter((entry) => entry.type !== 'play'))
      for (const card of mine(state).hand) if (!isJoker(card)) expect(seen).not.toContain(`"rank":"${card.rank}"`)
      expect(seen).not.toContain('own')
    }
  })
})
