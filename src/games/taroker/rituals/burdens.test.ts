import { describe, expect, it } from 'vitest'
import { cure, owe, receive } from '../burdens/stacks'
import { isBlind, type TableCard } from '../cards'
import { taroker } from '../rules'
import { withPlayer, type Burden, type HeldTarot, type RitualId, type TarokerState } from '../state'
import { act, altarWith, burden, cards, give, hold, lay, marked, missing, newRound, playNow, playRituals, table, throughAltar, totals, useTarot, withRituals } from '../testing'
import { THEMES, type Theme } from '../themes'

/* The 8 Rituals that deal with Burdens. */

const [HEALING, PURITY, SWIFTMEND, CHANCE, TOME_OF_RITUALS, FORTUNE] = [102, 245, 47, 59, 236, 66]
const GUARDS: [RitualId, Theme][] = [[39, 'fiery'], [40, 'celestial'], [41, 'corrupted'], [42, 'plagued'], [43, 'hexed']]
/** The first Tarot of each theme that needs nothing but a hand of your own to lie on. */
const PLAIN: Record<Theme, HeldTarot> = { fiery: 'fiery-justice', celestial: 'celestial-justice', corrupted: 'corrupted-justice', plagued: 'plagued-justice', hexed: 'hexed-justice' }
const ALL: Burden[] = THEMES.map((id) => ({ id, stacks: 3, ...(id === 'corrupted' && { suit: 'cups' as const }) }))
const burdens = (state: TarokerState, seat = 0) => state.players[seat].burdens.map(({ id, stacks }) => `${id} ${stacks}`)
const said = (state: TarokerState) => state.log.flatMap((entry) => (entry.type === 'burden' && entry.did !== 'faded' ? [`${entry.seat} ${entry.burden} ${entry.did}${entry.stacks ? ` ${entry.stacks}` : ''}${entry.by ? ` by ${entry.by}` : ''}`] : []))
const tarotsOf = (state: TarokerState, seat = 0) => state.players[seat].tarots.length
/** Player 0 lays these, with Burdens from before. */
const burdened = (laid: RitualId[], had: Burden[] = ALL, options: Parameters<typeof altarWith>[1] = {}) => playRituals(burden(altarWith(laid, options), 0, ...had), ...laid)

describe('the Sigils that guard', () => {
  it.each(GUARDS)('%i takes away its own Burden and no other', (ritual, theme) => {
    const state = burdened([ritual])
    expect(burdens(state)).toEqual(ALL.filter(({ id }) => id !== theme).map(({ id }) => `${id} 3`))
    expect(said(state)).toEqual([`0 ${theme} cured 3 by ${ritual}`])
  })
  it.each(GUARDS)('%i keeps that Burden away for as long as it stays', (ritual, theme) => {
    let state = owe(owe(withRituals([ritual], { seats: 2 }), 0, theme, 2), 1, theme, 2)
    for (let round = 0; round < 3; round++) {
      state = owe(newRound(state), 0, theme, 1)
      expect(burdens(state)).toEqual([])
      state = throughAltar(state)
    }
    expect(said(state)).toEqual([`0 ${theme} blocked by ${ritual}`, `1 ${theme} got 2`, `0 ${theme} blocked by ${ritual}`, `1 ${theme} ended 1`, `0 ${theme} blocked by ${ritual}`])
    // Once it is thrown away, there is nothing in the way any more.
    state = act(newRound(state), { type: 'throwAway', seat: 0, ritual })
    expect(burdens(receive(state, 0, theme, 1))).toEqual([`${theme} 1`])
  })
  it.each(GUARDS)('%i lets every other Burden through', (ritual, theme) => {
    const state = withRituals([ritual])
    for (const other of THEMES.filter((id) => id !== theme)) expect(burdens(receive(state, 0, other, 1))).toEqual([`${other} 1`])
  })
  it('do nothing before everyone has chosen, and nobody can tell', () => {
    const state = lay(burden(altarWith([39]), 0, ...ALL), 0, 39)
    const begun = act(state, { type: 'begin', seat: 0 })
    expect(burdens(begun)).toHaveLength(5)
    expect(taroker.viewFor(begun, 1)).toEqual(taroker.viewFor(act(burden(altarWith([39]), 0, ...ALL), { type: 'begin', seat: 0 }), 1))
  })
  it('Blindguard lets you see at once', () => {
    const dark = burden(give(altarWith([40]), 0, marked('Ks 9c 4p', { Ks: { blind: 9 }, '4p': { blind: 10 } })), 0, { id: 'celestial', stacks: 2 })
    expect(playRituals(dark, 40).players[0].hand.some(isBlind)).toBe(false)
  })
  it('do nothing for someone without that Burden', () => {
    const state = burden(give(withRituals([42]), 0, marked('Ks 9c', { Ks: { infected: 2 } })), 0)
    expect(cure(state, 0, 42, ['plagued'])).toEqual(state)
  })
  it('keep Plagued Chariot from infecting, and its owner keeps the Tarot', () => {
    const state = useTarot(table(withRituals([42], { tarots: ['plagued-chariot'] }), 0, 'Ks'), 'plagued-chariot', 0)
    expect(burdens(state)).toEqual([])
    expect(state.players[0].played[0].tarots[0].stays).toBe(true)
  })
})

describe('a cure in the middle of a round', () => {
  /** A 3 of Wands that was the King of Swords before a curse. */
  const cursed: TableCard = { suit: 'wands', rank: '3', was: 'swords-K', marks: { cursed: 2 } }
  const sick = (hand: TableCard[], had: Burden[] = ALL) => burden(give(withRituals([42]), 0, hand), 0, ...had)
  const handAfter = (hand: TableCard[], which?: Theme[]) => cure(sick(hand), 0, PURITY, which).players[0].hand

  it('gives a hand back everything that was taken from it, and puts out fires', () => {
    const hand = marked('Ks 9c 4p 7w 8s', { Ks: { infected: 2 }, '9c': { burnt: true }, '4p': { bled: 3, fed: 1 }, '7w': { fire: true }, '8s': { fed: 2 } })
    expect(handAfter(hand).map(({ marks }) => marks)).toEqual([undefined, undefined, { fed: 1 }, undefined, { fed: 2 }])
  })
  it('turns a cursed card in the hand back into what it was', () => {
    expect(handAfter([cursed])).toEqual(cards('Ks'))
    expect(missing(cure(sick([cursed, ...cards('9c')]), 0, PURITY))).toBeNull()
  })
  it('lets every card be seen that was blind', () => {
    expect(handAfter(marked('Ks 9c', { Ks: { blind: 9 }, '9c': { blind: 10, infected: 1 } }))).toEqual(cards('Ks 9c'))
  })
  it('heals only what that Burden did', () => {
    expect(handAfter(marked('Ks', { Ks: { infected: 2, bled: 1 } }), ['plagued'])[0].marks).toEqual({ bled: 1 })
  })
  it('reaches the piles as well', () => {
    const state = withPlayer(sick([]), 0, ({ draw }) => ({ discards: marked('Ks', { Ks: { burnt: true } }), draw: draw.map((card, i) => (i === 0 ? { ...card, marks: { infected: 1 } } : card)) }))
    const { discards, draw } = cure(state, 0, PURITY).players[0]
    expect([...discards, ...draw].some(({ marks }) => marks)).toBe(false)
  })
  it('counts hands on the table again, and never breaks a hand up', () => {
    // A pair of 3s made with the cursed card: 1 is infected 2, and the other lost 2 to the curse.
    const three = marked('3c', { '3c': { infected: 2 } })
    const laid = table(burden(withRituals([42]), 0, ...ALL.filter(({ id }) => id !== 'corrupted')), 0, '3c 3w')
    const state = withPlayer(laid, 0, ({ played }) => ({ played: played.map((hand) => ({ ...hand, cards: hand.cards.map((scored, i) => ({ ...scored, card: [three[0], cursed][i] })) })) }))
    const clean = totals(laid, 0)[0]
    const free = cure(state, 0, PURITY)
    expect([totals(state, 0)[0], totals(free, 0)[0]]).toEqual([clean - 4, clean])
    expect(free.players[0].played[0].cards.map(({ card }) => 'rank' in card && card.rank)).toEqual(['3', '3'])
    // What was played on fire keeps its +2.
    const lit = withPlayer(laid, 0, ({ played }) => ({ played: played.map((hand) => ({ ...hand, cards: hand.cards.map((scored) => ({ ...scored, card: { ...scored.card, marks: { fire: true as const } } })) })) }))
    expect(totals(cure(lit, 0, PURITY), 0)).toEqual(totals(lit, 0))
  })
  it('leaves the cards of everyone else as they are', () => {
    const state = give(sick(cards('Ks')), 1, marked('9c', { '9c': { infected: 2 } }))
    expect(cure(state, 0, PURITY).players[1]).toEqual(state.players[1])
  })
})

describe('245 Relic of Purity', () => {
  it('cures everything at once, and blocks nothing', () => {
    const state = burdened([PURITY])
    expect(burdens(state)).toEqual([])
    expect(said(state)).toEqual(THEMES.map((id) => `0 ${id} cured 3 by ${PURITY}`))
    expect(burdens(newRound(owe(state, 0, 'fiery', 2)))).toEqual(['fiery 2'])
  })
  it('cures nobody else', () => {
    expect(burdens(playRituals(burden(burden(altarWith([PURITY]), 0, ALL[0]), 1, ...ALL), PURITY), 1)).toHaveLength(5)
  })
  it('stays in the hand when Relic of Chance finds it and there is nothing to cure', () => {
    const open = (...had: Burden[]) => {
      const before = altarWith([CHANCE])
      const ready = withPlayer(before, 0, ({ ritualDeck }) => ({ ritualDeck: [PURITY, 77, ...ritualDeck.filter((id) => id !== PURITY && id !== 77)] }))
      return playRituals(burden(ready, 0, ...had), CHANCE).players[0]
    }
    expect([open().rituals, open().active.map(({ id }) => id)]).toEqual([[PURITY], [77]])
    expect([open(ALL[0]).rituals, open(ALL[0]).burdens]).toEqual([[], []])
  })
  it('is only offered by Tome of Rituals to someone with a Burden', () => {
    const offers = (...had: Burden[]) => {
      const before = withRituals([TOME_OF_RITUALS], { seats: 2, hand: 'Ks 9c' })
      const top = withPlayer(before, 0, ({ ritualDeck }) => ({ ritualDeck: [PURITY, 50, 51], usedRituals: ritualDeck.filter((id) => ![PURITY, 50, 51].includes(id)) }))
      return playNow(burden(top, 0, ...had), 'Ks').pending
    }
    expect(offers()).toMatchObject({ ritual: TOME_OF_RITUALS })
    expect(JSON.stringify(offers())).not.toContain(`"${PURITY}"`)
    expect(JSON.stringify(offers(ALL[0]))).toContain(`"${PURITY}"`)
  })
})

describe('47 Sigil of Swiftmend', () => {
  it.each(THEMES)('gives the %s Burden the moment the Tarot is played, and takes it away after the round', (theme) => {
    const state = playNow(withRituals([SWIFTMEND], { seats: 2 }), 'Kp Kc', undefined, [PLAIN[theme]])
    expect(state.players[0].owed).toEqual([])
    expect(burdens(state)).toHaveLength(1)
    const [got] = said(state)
    expect(got).toMatch(new RegExp(`^0 ${theme} got \\d by ${SWIFTMEND}$`))
    expect(state.log.findIndex(({ type }) => type === 'burden')).toBeLessThan(state.log.findIndex(({ type }) => type === 'play'))
    const next = newRound(state)
    expect([burdens(next), said(next).at(-1)]).toEqual([[], `0 ${theme} cured ${got.split(' ')[3]} by ${SWIFTMEND}`])
  })
  it('gives the Burden before the Tarot works: Corrupted Temperance counts its own', () => {
    const add = (state: TarokerState) => {
      const [plain, with_] = [playNow(state, 'Kp Kc'), playNow(state, 'Kp Kc', undefined, ['corrupted-temperance'])]
      return totals(with_, 0)[0] - totals(plain, 0)[0]
    }
    expect(add(withRituals([SWIFTMEND]))).toBeGreaterThan(add(withRituals([])))
  })
  it('so Plagued Chariot finds its player infected already', () => {
    const state = useTarot(table(withRituals([SWIFTMEND], { tarots: ['plagued-chariot'] }), 0, 'Ks'), 'plagued-chariot', 0)
    expect(said(state)).toHaveLength(1)
    expect(state.players[0].played[0].tarots[0].stays).toBeUndefined()
  })
  it('also takes away what was there before, however many stacks', () => {
    const state = newRound(burden(withRituals([SWIFTMEND]), 0, ...ALL.map((each) => ({ ...each, stacks: 7 }))))
    expect(burdens(state)).toEqual([])
  })
  it('is only for its own player', () => {
    const state = newRound(owe(burden(burden(withRituals([SWIFTMEND]), 0, ALL[0]), 1, ALL[0]), 1, 'hexed', 1))
    expect([burdens(state), burdens(state, 1)]).toEqual([[], ['fiery 2', 'hexed 1']])
  })
  it.each(GUARDS)('with %i nothing comes at all', (ritual, theme) => {
    const state = playNow(withRituals([SWIFTMEND, ritual], { seats: 2 }), 'Kp Kc', undefined, [PLAIN[theme]])
    expect([burdens(state), state.players[0].owed, said(state)]).toEqual([[], [], [`0 ${theme} blocked by ${ritual}`]])
  })
})

describe('102 Bounty of Healing', () => {
  /** Player 0 has it in play. */
  const healing = (seats = 3) => withRituals([HEALING], { seats, hand: 'Ks 9c 4p' })
  const paid = (state: TarokerState) => state.log.flatMap((entry) => (entry.type === 'ritual' && entry.ritual === HEALING && entry.did === 'gave' ? [`${entry.seat} ${entry.tarots}`] : []))
  it('pays for each Burden of any player that runs out, and not for one that only fades', () => {
    const state = burden(burden(healing(), 1, { id: 'fiery', stacks: 1 }, { id: 'hexed', stacks: 2 }), 2, { id: 'plagued', stacks: 1 })
    const next = newRound(state)
    expect(paid(next)).toEqual(['0 2'])
    // Two for those, and the ones everyone draws.
    expect(tarotsOf(next) - tarotsOf(newRound(healing()))).toBe(2)
    expect(missing(next)).toBeNull()
  })
  it('pays when a Sigil or Purity cures one, for its own player too', () => {
    const both = (ritual: RitualId) => burdened([HEALING, ritual])
    expect(paid(both(39))).toEqual(['0 1'])
    expect(paid(both(PURITY))).toEqual(['0 5'])
  })
  it('pays whoever has it, also when somebody else is cured before its own Rituals start to work', () => {
    let state = burden(altarWith([PURITY], { seats: 2 }), 0, ALL[0])
    state = withPlayer(state, 1, ({ ritualDeck, rituals }) => ({ rituals: [...rituals.filter((id) => id !== HEALING), HEALING], ritualDeck: ritualDeck.filter((id) => id !== HEALING) }))
    state = throughAltar(lay(lay(state, 0, PURITY), 1, HEALING))
    expect(paid(state)).toEqual(['1 1'])
  })
  it('pays for Swiftmend and for Corrupted Temperance', () => {
    expect(paid(newRound(playNow(withRituals([HEALING, SWIFTMEND], { seats: 2 }), 'Kp Kc', undefined, ['hexed-justice'])))).toEqual(['0 1'])
    const tempered = table(burden(healing(), 1, ALL[0], ALL[1]), 1, 'Kc', ['corrupted-temperance'])
    expect(paid(newRound(tempered))).toEqual(['0 2'])
  })
  it('pays nothing when a Sigil blocks one, for that never came', () => {
    expect(paid(newRound(owe(withRituals([HEALING, 39]), 0, 'fiery', 2)))).toEqual([])
  })
  it('pays nothing in a round that ends the game, like Relic of Fortune, and a new game starts without Burdens', () => {
    const before = burden(withRituals([HEALING, FORTUNE], { seats: 2 }), 0, { id: 'fiery', stacks: 1 })
    const last = { ...before, players: before.players.map((player, seat) => ({ ...player, wins: seat === 0 ? 2 : 0, constellations: seat === 0 ? before.constellationDeck.slice(0, 2) : [], handsLeft: seat === 0 ? 1 : 0 })) }
    const over = act(hold(last, 0, 'Kp Kc'), { type: 'play', seat: 0, cards: cards('Kp Kc').map((card) => ('suit' in card ? `${card.suit}-${card.rank}` : '')) })
    expect(over.phase).toBe('gameOver')
    expect(over.log.some((entry) => entry.type === 'burden' || (entry.type === 'ritual' && entry.did === 'gave'))).toBe(false)
    expect(altarWith([]).players.every((player) => player.burdens.length === 0)).toBe(true)
  })
})
