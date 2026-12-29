import { describe, expect, it } from 'vitest'
import { newSkies } from '../skies'
import { keyOf, type TableCard } from '../cards'
import { constellation, CONSTELLATION_IDS, type ConstellationId } from '../constellations'
import { discardAction, playAction, taroker } from '../rules'
import { withPlayer, type RitualId, type TarokerState } from '../state'
import { act, altarWith, backToMe, cards, choose, hold, holdRituals, missing, newRound, playNow, playRituals, refusal, stack, table, throughAltar, totals, withRituals } from '../testing'
import { typeOf } from '.'

const ME = 0
const RIVAL = 1
const mine = (state: TarokerState) => state.players[ME]
const view = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const keys = (list: TableCard[]) => list.map(keyOf)
const turns = (state: TarokerState) => [mine(state).handsLeft, mine(state).discardsLeft]

describe('59 Relic of Chance', () => {
  const chance = (next: RitualId[], with_: RitualId[] = []) => playRituals(holdRituals(altarWith([]), ME, [59, ...with_], next), 59, ...with_)
  it('is used up, and plays the next two Rituals at once', () => {
    const state = chance([85, 68])
    expect(mine(state).active.map(({ id }) => id)).toEqual([85, 68])
    expect([mine(state).usedRituals, mine(state).hand.length, mine(state).rituals]).toEqual([[59], 9, []])
    expect(missing(state)).toBeNull()
  })
  it('lets what it plays ask its own questions, one after the other', () => {
    let state = chance([79, 58])
    expect(state.pending).toMatchObject({ ritual: 79 })
    state = choose(state, '2', '3', '4', '5')
    expect(state.pending).toMatchObject({ ritual: 58 })
    state = choose(state, '6', '7', '8')
    expect([state.pending, state.phase]).toEqual([null, 'playing'])
  })
  it('leaves in your hand what cannot be played alone, or has no room', () => {
    const state = chance([48, 71])
    expect([mine(state).active, mine(state).rituals]).toEqual([[], [48, 71]])
    const full = chance([85, 86], [87, 88])
    expect(mine(full).active.map(({ id }) => id)).toEqual([87, 88, 85])
    expect(mine(full).rituals).toEqual([86])
    expect(missing(full)).toBeNull()
  })
  it('asks what to find when it draws a Relic Map, and can draw itself no second time', () => {
    const asked = chance([73, 85])
    expect(asked.pending).toMatchObject({ ritual: 73, of: 'rituals' })
    const { options } = asked.pending as { options: string[] }
    expect(options.every((id) => ['relic', 'tome'].includes(typeOf(Number(id))))).toBe(true)
    const state = choose(asked, '68')
    expect(mine(state).active.map(({ id }) => id)).toEqual([85, 68])
    expect(mine(state).usedRituals.sort()).toEqual([59, 73])
    expect(missing(state)).toBeNull()
  })
})

describe('60 Relic of Undeath', () => {
  const thrown = () => act(withRituals([60], { hand: 'Ap Ac Ks 2p 3c 4s 5w' }), discardAction(ME, cards('Ap Ac Ks')))
  it('gives nothing back in the turn you threw it away', () => {
    expect([thrown().pending, mine(thrown()).hand.length]).toEqual([null, 7])
  })
  it('asks card by card, while drawing back up, as long as you keep taking them', () => {
    let state = playNow(backToMe(thrown()), '2p 3p 4p 5p 6p')
    expect(state.pending).toMatchObject({ ritual: 60, of: 'pile', options: ['discards', 'draw'] })
    expect(view(state).pending).toMatchObject({ cards: cards('Ks') })
    expect(view(state, RIVAL).pending).toMatchObject({ cards: [], options: [] })
    state = choose(state, 'discards')
    expect(view(state).pending).toMatchObject({ cards: cards('Ac') })
    state = choose(state, 'discards')
    state = choose(state, 'draw')
    expect(state.pending).toBeNull()
    expect(keys(mine(state).hand).slice(0, 2)).toEqual(['swords-K', 'cups-A'])
    expect([mine(state).hand.length, keys(mine(state).discards)]).toEqual([7, ['pentagrams-A']])
    expect(missing(state)).toBeNull()
  })
  it('stops asking when the pile is empty', () => {
    let state = playNow(backToMe(thrown()), '2p 3p 4p 5p 6p')
    for (let i = 0; i < 3; i++) state = choose(state, 'discards')
    expect([state.pending, mine(state).hand.length, mine(state).discards]).toEqual([null, 7, []])
  })
})

describe('61 Relic of Foresight', () => {
  it('discards any of your first cards and draws as many new ones', () => {
    const start = stack(altarWith([61, 211], { hand: '2p 3c 4s Kp Qp Jp 9p' }), ME, 'Ap Ac')
    const asked = playRituals(start, 61, 211)
    expect(asked.pending).toMatchObject({ of: 'hand', min: 0, max: 7 })
    const state = choose(asked, 'pentagrams-2', 'cups-3')
    expect(mine(state).hand).toEqual(cards('4s Kp Qp Jp 9p Ap Ac'))
    // It is no turn, and pays no Potion of the Phoenix.
    expect([turns(state), mine(state).gains, mine(state).discards.length]).toEqual([[3, 2], [], 2])
    expect(mine(choose(asked)).hand).toHaveLength(7)
  })
})

describe('62 Relic of Time', () => {
  it('shows the top and bottom four and puts them back in any order', () => {
    const start = altarWith([62])
    const { draw } = mine(start)
    const asked = playRituals(start, 62)
    const shown = keys([...draw.slice(0, 4), ...draw.slice(-4)])
    expect(asked.pending).toMatchObject({ of: 'deck', options: shown, min: 8, max: 8 })
    expect(view(asked).pending).toMatchObject({ cards: [...draw.slice(0, 4), ...draw.slice(-4)] })
    const state = choose(asked, ...[...shown].reverse())
    expect(keys(mine(state).draw).slice(0, 4)).toEqual([...shown].reverse().slice(0, 4))
    expect(keys(mine(state).draw).slice(-4)).toEqual([...shown].reverse().slice(4))
    expect(keys(mine(state).draw).slice(4, -4)).toEqual(keys(draw).slice(4, -4))
    expect(JSON.stringify(view(state, RIVAL).log)).not.toContain(shown[0])
  })
})

describe('63 Relic of Swiftness', () => {
  it('makes 3 plays into 2 turns of 2 hands, with 1 more discard', () => {
    expect(turns(withRituals([63]))).toEqual([4, 3])
  })
  it('lets you play two hands before you draw, or let the second go', () => {
    let state = act(withRituals([63], { hand: 'Kp Kc 9s 9w 2p' }), playAction(ME, cards('Kp Kc')))
    expect([state.turn, mine(state).hand.length]).toEqual([ME, 3])
    expect(refusal(state, discardAction(ME, cards('2p')))).toMatch(/done/)
    const both = act(state, playAction(ME, cards('9s 9w')))
    expect([both.turn, turns(both), mine(both).hand.length]).toEqual([1, [2, 3], 7])
    state = act(state, { type: 'done', seat: ME })
    expect([state.turn, turns(state), mine(state).hand.length, mine(state).played.length]).toEqual([1, [2, 3], 7, 1])
    expect(refusal(withRituals([63]), { type: 'done', seat: ME })).toMatch(/nothing to let go/)
  })
  it('lets the second hand go by itself when there are no cards for it', () => {
    const state = playNow(withRituals([63]), 'Kp')
    expect([state.turn, turns(state)]).toEqual([1, [2, 3]])
  })
  it('gives two hands for the King of Pentagrams with Tome of Martyrs', () => {
    const state = act(withRituals([63, 84], { hand: 'Kp Kc' }), { type: 'power', seat: ME, ritual: 84, cards: ['pentagrams-K'] })
    expect(turns(state)).toEqual([6, 3])
  })
  it('changes nothing with only one play', () => {
    const state = withPlayer(altarWith([63]), ME, () => ({ handsLeft: 1, discardsLeft: 0 }))
    expect(turns(playRituals(state, 63))).toEqual([1, 0])
  })
})

describe('64 Relic of Restriction', () => {
  const four = (text: string, ...rituals: RitualId[]) => view(playNow(withRituals([64, ...rituals]), text)).players[ME].played[0]
  it('makes straights and flushes of four cards, for 3 and 8 less', () => {
    const lost = (text: string) => four(text).steps.flatMap((step) => (step.type === 'effect' && step.by.kind === 'ritual' ? [step.hand] : []))
    expect([four('5c 6p 7c 8c').hand, lost('5c 6p 7c 8c')]).toEqual(['straight', [-3]])
    expect([four('Kc Jc 8c 5c').hand, lost('Kc Jc 8c 5c')]).toEqual(['flush', [-8]])
    expect([four('5c 6c 7c 8c').hand, lost('5c 6c 7c 8c')]).toEqual(['straight-flush', [-11]])
    expect(lost('5c 6p 7c 8c 9w')).toEqual([])
    expect(refusal(hold(withRituals([]), ME, '5c 6p 7c 8c'), playAction(ME, cards('5c 6p 7c 8c')))).toMatch(/not a hand/)
  })
  it('works with Size and Cycles: four to six cards, around the Ace too', () => {
    expect(four('Kc Ap 2c 3s', 218, 219).hand).toBe('straight')
    expect(four('Qc Kc Ap 2c 3s 4w', 218, 219).hand).toBe('straight')
  })
})

describe('65 Relic of Shadows', () => {
  const hidden = () => playNow(withRituals([65]), 'Kp Kc', undefined, [], true)
  it('plays a hand face down, which nobody else can read until the round ends', () => {
    const state = hidden()
    expect(view(state).players[ME].played[0]).toMatchObject({ hand: 'pair', total: 26, faceDown: true })
    const seen = view(state, RIVAL)
    expect(seen.players[ME]).toMatchObject({ score: 0, played: [{ name: 'Face down', cards: [], steps: [], total: 0, size: 2 }] })
    expect(JSON.stringify(seen)).not.toMatch(/pentagrams-K|"total":26|"pair"/)
    const over = view({ ...state, phase: 'roundEnd' }, RIVAL)
    expect(over.players[ME].played[0]).toMatchObject({ hand: 'pair', total: 26 })
    expect(over.log.find((entry) => entry.type === 'play')).toMatchObject({ hand: { hand: 'pair' } })
  })
  it('stays known after the round, in a tiebreak that has the same number too', () => {
    const tied: TarokerState = { ...hidden(), phase: 'roundEnd', winners: [0, 1], players: hidden().players.map((player, seat) => ({ ...player, wins: seat < 2 ? 3 : 0 })) }
    const next = act(tied, { type: 'nextRound' })
    expect(view(next, RIVAL).log.find((entry) => entry.type === 'play')).toMatchObject({ hand: { hand: 'pair' } })
  })
  it('takes no Tarots, and needs the Relic', () => {
    const state = hold(withRituals([65]), ME, 'Kp Kc', ['star'])
    expect(refusal(state, playAction(ME, cards('Kp Kc'), undefined, ['star'], true))).toMatch(/cannot have Tarots/)
    const rival = hold({ ...hidden(), turn: RIVAL }, RIVAL, '2c', ['moon'])
    expect(refusal(rival, { type: 'tarot', seat: RIVAL, tarot: 'moon', on: { seat: ME, hand: 0 } })).toMatch(/face down/)
    expect(refusal(hold(withRituals([]), ME, 'Kp'), playAction(ME, cards('Kp'), undefined, [], true))).toMatch(/cannot play hands face down/)
  })
})

describe('66 Relic of Fortune', () => {
  it('draws two Tarots when the round is over', () => {
    let state = withRituals([66])
    state = { ...state, players: state.players.map((player, seat) => ({ ...player, handsLeft: seat === ME ? 1 : 0 })) }
    const before = mine(state).tarots.length
    state = act(state, playAction(ME, mine(state).hand.slice(0, 1)))
    expect([state.phase, mine(state).tarots.length]).toEqual(['roundEnd', before + 2])
    expect(missing(state)).toBeNull()
  })
})

describe('67 Relic of Choice', () => {
  it('draws one more and discards one of the cards you drew', () => {
    let state = act(stack(withRituals([67], { hand: 'Kp Kc 2s 3s 4s 5s 6s' }), ME, 'Ap 7c 8c'), playAction(ME, cards('Kp Kc')))
    expect(state.pending).toMatchObject({ ritual: 67, of: 'hand', options: ['pentagrams-A', 'cups-7', 'cups-8'], min: 1, max: 1 })
    expect(refusal(state, { type: 'choose', seat: ME, picks: ['swords-2'] })).toMatch(/shown/)
    state = choose(state, 'cups-7')
    expect(keys(mine(state).hand)).toEqual(keys(cards('2s 3s 4s 5s 6s Ap 8c')))
    expect(keys(mine(state).discards)).toEqual(['cups-7'])
    expect([state.turn, missing(state)]).toEqual([1, null])
  })
  it('works together with Undeath', () => {
    let state = act(withRituals([67, 60], { hand: 'Ap Ac Ks 2p 3c 4s 5w' }), discardAction(ME, cards('Ap')))
    state = choose(state, keyOf(mine(state).hand.at(-1)!))
    state = playNow(backToMe(state), '2p 3p 4p 5p 6p')
    expect(state.pending).toMatchObject({ ritual: 60 })
    state = choose(state, 'discards')
    while (state.pending?.type === 'pick' && state.pending.ritual === 60) state = choose(state, 'draw')
    expect(state.pending).toMatchObject({ ritual: 67 })
    expect((state.pending as { options: string[] }).options).toHaveLength(8)
    state = choose(state, (state.pending as { options: string[] }).options[0])
    expect([mine(state).hand.length, missing(state)]).toEqual([7, null])
  })
})

describe('68 Relic of Expansion', () => {
  it('holds 9 cards, right away and after every turn', () => {
    const state = withRituals([68])
    expect(mine(state).hand).toHaveLength(9)
    expect(view(state).handSize).toBe(9)
    expect(mine(act(state, discardAction(ME, mine(state).hand.slice(0, 4)))).hand).toHaveLength(9)
  })
  it('adds up with Tome of Dew and Lyra', () => {
    const extra = constellation('lyra').extraCards!
    expect(mine(withRituals([68, 240], { sky: 'lyra' })).hand).toHaveLength(7 + 2 + 3 + extra)
    const later = backToMe(act(withRituals([68, 240], { sky: 'lyra' }), discardAction(ME, mine(withRituals([68, 240], { sky: 'lyra' })).hand)))
    expect(mine(later).hand).toHaveLength(7 + 2 + extra)
  })
})

describe('69 Relic of Stars', () => {
  const real = (sky: ConstellationId, ...next: ConstellationId[]): TarokerState => ({
    ...altarWith([69], { sky }),
    skies: { ...newSkies(next), bags: { basic: CONSTELLATION_IDS.filter((id) => id !== sky && !next.includes(id)) } },
  })
  it('offers the next three, and puts the other two at the bottom', () => {
    const asked = playRituals(real('aries', 'leo', 'virgo', 'libra'), 69)
    expect(asked.pending).toMatchObject({ of: 'constellations', options: ['leo', 'virgo', 'libra'] })
    const state = choose(asked, 'virgo')
    expect(state.constellation).toBe('virgo')
    expect(state.skies.bags.basic!.slice(-2)).toEqual(['leo', 'libra'])
    expect(state.skies.bags.basic).not.toContain('virgo')
  })
  it('changes what the old one gave the whole table', () => {
    const plays = constellation('centaurus').extraPlays!
    const handsAt = (state: TarokerState) => state.players.map(({ handsLeft }) => handsLeft)
    expect(handsAt(choose(playRituals(real('aries', 'centaurus', 'leo', 'virgo'), 69), 'centaurus'))).toEqual([3, 3, 3].map((count) => count + plays))
    expect(handsAt(choose(playRituals(real('centaurus', 'aries', 'leo', 'virgo'), 69), 'aries'))).toEqual([3, 3, 3])
    const lyra = choose(playRituals(real('aries', 'lyra', 'leo', 'virgo'), 69), 'lyra')
    expect(lyra.players.map(({ hand }) => hand.length)).toEqual([0, 1, 2].map(() => 7 + constellation('lyra').extraCards!))
  })
})

describe('70 Relic of Protection', () => {
  it('keeps every card from losing value, whatever does it', () => {
    const sky = 'aries'
    expect(totals(playNow(withRituals([70], { sky }), '3p 3c'), ME)[0]).toBe(6)
    const attacked = act(hold({ ...table(withRituals([70]), ME, '10p 10c'), turn: RIVAL }, RIVAL, 'Kp', ['emperor']), { type: 'tarot', seat: RIVAL, tarot: 'emperor', on: { seat: ME, hand: 0 } })
    expect(totals(attacked, ME)[0]).toBe(20)
  })
})

describe('a Relic in Linen Wraps', () => {
  it('works for one more round, and starts again', () => {
    let state = withRituals([[71, 63]])
    expect(turns(state)).toEqual([4, 3])
    state = throughAltar(newRound(state))
    expect(turns(state)).toEqual([4, 3])
    state = throughAltar(newRound(state))
    expect([turns(state), mine(state).active]).toEqual([[3, 2], []])
    expect(missing(state)).toBeNull()
  })
})
