import { describe, expect, it } from 'vitest'
import { isJoker, type PlayingCard } from '../../engine/cards'
import { chooseMove, hardness, MINDS, newMemory, watch, type Memory } from './bots'
import { guessesOf } from './bots/trying'
import { warot } from './rules'
import type { WarotState } from './state'
import { act, attack, choose, perk, seen, table, use, type Side } from './testing'

const remembering = (state: WarotState, known: Memory['known']): Memory => ({ ...newMemory(1), known, read: warot.viewFor(state, 0).log.length })
/** What the bot in seat 0 does, for 30 different moods. */
const choices = (state: WarotState, known: Memory['known'] = {}) =>
  Array.from({ length: 30 }, (_, seed) => chooseMove(warot.viewFor(state, 0), { ...remembering(state, known), seed: seed * 97 }).action)
const share = (list: unknown[], wanted: (item: any) => boolean) => list.filter(wanted).length / list.length

describe('a bot', () => {
  const state = table({ lanes: ['9C', '4C'] }, { lanes: ['KS', '8S'] })
  const king: PlayingCard = { suit: 'swords', rank: 'K' }

  it('attacks a card it remembers and can beat', () => {
    for (const action of choices(state, { 0: king, 1: { suit: 'swords', rank: '8' } })) expect(action).toMatchObject({ type: 'attack', lane: 0, target: 1 })
  })
  it('finds it easy when one move is far better, and hard when it cannot tell', () => {
    const open = { glowing: true } as const
    const sure = table({ lanes: ['AC', '3S'], deck: [] }, { lanes: ['KS'], marks: [open], hand: ['QS', 'JS'] })
    const unsure = table({ lanes: ['8C', '8S'] }, { lanes: ['9S', '6W', '8P'] })
    expect(hardness(warot.viewFor(sure, 0), remembering(sure, {}))).toBeLessThan(0.2)
    expect(hardness(warot.viewFor(unsure, 0), remembering(unsure, {}))).toBeGreaterThan(0.6)
  })
  it('remembers what a fight showed, and forgets sometimes', () => {
    const fought = act(state, attack(1, 0))
    const view = warot.viewFor(fought, 0)
    expect(watch(remembering(state, {}), view).known).toEqual({ 0: king })

    const later = { ...view, pending: null, log: [...view.log, { type: 'turn' as const, seat: 1 }] }
    const kept = (recall: number) =>
      Array.from({ length: 400 }, (_, seed) => watch({ seed, known: { 0: king }, top: null, read: view.log.length }, later, { ...MINDS.normal, recall })).filter(({ known }) => known[0]).length
    expect([kept(1), kept(0)]).toEqual([400, 0])
    expect(kept(0.85)).toBeGreaterThan(300)
    expect(kept(0.85)).toBeLessThan(380)
  })
  it('forgets a card that was used, because it is something else now', () => {
    const view = warot.viewFor(state, 0)
    const after = (entry: (typeof view.log)[number]) => watch({ ...remembering(state, { 0: king }), top: { suit: 'cups', rank: '3' } }, { ...view, log: [...view.log, entry] }).known
    expect(after({ type: 'ability', seat: 1, lane: 0, ability: 'two', card: king, became: null })).toEqual({})
    expect(after({ type: 'perk', seat: 1, perk: perk('shapeshifter 9'), lane: 0, cards: [{ card: null }, { card: null }] })).toEqual({})
    expect(after({ type: 'perk', seat: 1, perk: perk('taunt 3'), lane: 0, cards: [{ card: null }] })).toEqual({ 0: king })
    // Everyone saw what was on top of the discard pile. The view does not say that it is this card now.
    expect(after({ type: 'swap', seat: 1, lane: 0, out: { card: king }, in: { card: null } })).toEqual({ 0: { suit: 'cups', rank: '3' } })
  })
  it('after a shuffle has forgotten, is mixed up, or knows that it is one of these', () => {
    const view = warot.viewFor(state, 0)
    const after = (level: keyof typeof MINDS) =>
      Array.from({ length: 60 }, (_, seed) => watch({ ...remembering(state, { 0: king }), seed: seed * 977 }, { ...view, log: [...view.log, { type: 'shuffled', seat: 1 }] }, MINDS[level]))
    for (const { known, among } of after('easy')) expect([known, among?.cards]).toEqual([{}, []])
    // It believes that it knows where the King went, and is wrong about half the time.
    const places = after('normal').map(({ known }) => Object.entries(known))
    for (const [[lane, card], ...rest] of places) expect([['0', '1'].includes(lane), card, rest]).toEqual([true, king, []])
    expect(places.filter(([[lane]]) => lane === '0').length).toBeGreaterThan(15)
    expect(places.filter(([[lane]]) => lane === '1').length).toBeGreaterThan(15)
    for (const { known, among } of after('hard')) expect([known, among]).toEqual([{}, { cards: [king], lanes: [0, 1] }])
  })
  it('that plays Hard sees such a card in one of these lanes, and never twice', () => {
    const view = { ...warot.viewFor(state, 0) }
    const memory = watch(remembering(state, { 0: king }), { ...view, log: [...view.log, { type: 'shuffled', seat: 1 }] }, MINDS.hard)
    for (const guess of guessesOf(view, memory, 30)) {
      const lanes = guess.state.players[1].lanes.flatMap((held) => (held ? [held.card] : []))
      expect(lanes.filter((card) => !isJoker(card) && card.suit === 'swords' && card.rank === 'K')).toHaveLength(1)
    }
  })
  it('is only ever given its own view', () => {
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('"K"')
  })

  it('goes for a card it can see and would beat', () => {
    const glowing = table({ lanes: ['QC', '4C'] }, { lanes: ['KW', '5W'], marks: [{}, { glowing: true }], tarots: ['sun'] })
    expect(share(choices(glowing), (action) => action.type === 'attack' && action.lane === 0 && action.target === 1)).toBeGreaterThan(0.8)
    // Its 5 + 3 defense beats an 8 only by colour, and a bot knows.
    const weak = table({ lanes: ['7C', null] }, { lanes: ['KW', '5W'], marks: [{}, { glowing: true }], tarots: ['sun'] })
    expect(share(choices(weak), (action) => action.type === 'attack' && action.target === 1)).toBe(0)
  })
  it('puts its best card in its Tower lane if it lays it, but not every time: then everybody would know', () => {
    const side: Side = { hand: ['9S', '3S', '4S', '5C', '6C'], tarots: ['tower'], tower: 1 }
    const placing: WarotState = { ...table(side, { hand: ['8C', '4W'] }), phase: 'placing', opening: [1, 1] }
    const best = choices(placing).filter((action) => action.type === 'play' && action.card === '0-0')
    expect(share(best, (action) => action.lane === 1)).toBeGreaterThan(0.7)
    // Often it keeps that one in the hand for now.
    expect(share(choices(placing), (action) => action.card === '0-0')).toBeGreaterThan(0.25)
  })
  it('goes for the other player’s Tower lane a little more often', () => {
    const against = (tower: number) => share(choices(table({ lanes: ['QC', null, null], deck: [] }, { lanes: ['KW', '5W', '6W'], tarots: ['tower'], tower })), (action) => action.target === tower)
    expect((against(0) + against(1) + against(2)) / 3).toBeGreaterThan(0.34)
  })
  it('arms a Mine when it can pay for it', () => {
    const mine = table({ lanes: ['7S', '9S'], perks: ['mine 7'], mana: { red: 2 } }, { lanes: ['KC', '3C'] })
    expect(share(choices(mine), (action) => action.type === 'useAbility' && action.ability === 'mine')).toBeGreaterThan(0.8)
  })
  it('keeps a Lamb for a better card', () => {
    const start = (name: string) => act({ ...table({ lanes: [name, '7P'], marks: [{}, { lamb: true }], perks: ['lamb 7'] }, { lanes: ['KC'] }), turn: 1 }, attack(0, 0, 1))
    expect(share(choices(start('QS')), (action) => action.at?.lane === 1)).toBe(1)
    expect(share(choices(start('4S')), (action) => action.at === null)).toBe(1)
  })
  it('attacks from the hand with a strong Ranged card, not with a weak one', () => {
    const start = (name: string, lane = '3S') => table({ lanes: [lane, '3P', '4P'], hand: [name], perks: ['ranged 5 10'], mana: { red: 1 } }, { lanes: ['8C', '7C'], marks: [{ glowing: true }, { glowing: true }] })
    expect(share(choices(start('10S')), (action) => action.type === 'useHand')).toBeGreaterThan(0.9)
    expect(share(choices(start('5S', '10C')), (action) => action.type === 'useHand')).toBeLessThan(0.15)
  })
  it('uses Organize when at least two lanes meet and it is worth it', () => {
    const start = (them: (string | null)[]) => table({ lanes: ['KW', 'QS', '9S'], perks: ['organize K'], mana: { blue: 2 } }, { lanes: them, marks: [{ glowing: true }, { glowing: true }, { glowing: true }] })
    expect(share(choices(start(['8C', '7C', '3C'])), (action) => action.ability === 'organize')).toBeGreaterThan(0.6)
    expect(share(choices(start(['AC', 'KC', 'KP'])), (action) => action.ability === 'organize')).toBe(0)
  })
  it('uses the Devil with a face card when it needs much mana, and any Relentless kill it can get', () => {
    const devil = table({ lanes: ['9S'], hand: ['JC', '9C'], tarots: ['devil', 'justice'], deck: [] }, { lanes: ['8C'] })
    expect(choices(act(devil, { type: 'useTarot', seat: 0, tarot: 'devil' }))[0]).toMatchObject({ at: { card: '0-1' } })
    const jack = seen(act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['3C', '4C', 'KC'], marks: [{}, { glowing: true }, { glowing: true }] }), attack(0, 0)))
    expect(share(choices(jack), (action) => action.at?.lane === 1)).toBe(1)
    expect(share(choices(act(jack, choose(1)).pending ? seen(act(jack, choose(1))) : jack), (action) => action.at === null)).toBe(1)
  })
  it('answers what its own perks ask', () => {
    const shape = act(table({ lanes: ['7W', '3P'], hand: ['KS', '4C'], perks: ['shapeshifter 7'], mana: { white: 2 } }, { lanes: ['QC'] }), use(0, 'shapeshifter'))
    expect(share(choices(shape), (action) => action.at?.card === '0-2')).toBe(1)
  })
  it('asks for a draw when it is far behind, and agrees when the round goes nowhere', () => {
    const behind = table({ lanes: ['4S'], hand: [] }, { lanes: ['KC', 'QC', 'JC'], hand: ['KS', '9C'] })
    expect(share(choices(behind), (action) => action.type === 'askDraw' && action.on)).toBe(1)
    expect(share(choices(table({ lanes: ['4S', 'KS'], hand: ['5S'] }, { lanes: ['KC', 'QC'] })), (action) => action.type === 'askDraw')).toBe(0)
  })
  it('puts a perk on a Tarot where it fits, then goes on', () => {
    const between: WarotState = { ...table({ tarots: ['justice'] }, {}), phase: 'between' }
    between.players[0] = { ...between.players[0], spare: [{ key: 'x', id: 'strong', ranks: ['9'] }], todo: [{ type: 'arrange', options: null, attaching: null }] }
    expect(choices(between)[0]).toMatchObject({ type: 'attach', perk: 'x', tarot: 'justice' })
    between.players[0] = { ...between.players[0], spare: [] }
    expect(choices(between)[0]).toMatchObject({ type: 'ready' })
  })
})
