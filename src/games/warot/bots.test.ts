import { describe, expect, it } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { chooseMove, newMemory, watch, type Memory } from './bots'
import { warot } from './rules'
import type { WarotState } from './state'
import { act, attack, table, type Side } from './testing'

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
  it('remembers what a fight showed, and forgets sometimes', () => {
    const fought = act(state, attack(1, 0))
    const view = warot.viewFor(fought, 0)
    expect(watch(remembering(state, {}), view).known).toEqual({ 0: king })

    const later = { ...view, pending: null, log: [...view.log, { type: 'draw' as const, seat: 0, cards: [null] }] }
    const kept = (recall: number) =>
      Array.from({ length: 400 }, (_, seed) => watch({ seed, known: { 0: king }, read: view.log.length }, later, recall)).filter(({ known }) => known[0]).length
    expect([kept(1), kept(0)]).toEqual([400, 0])
    expect(kept(0.85)).toBeGreaterThan(300)
    expect(kept(0.85)).toBeLessThan(380)
  })
  it('forgets a card that was used or shuffled, because it is something else now', () => {
    const view = warot.viewFor(state, 0)
    const after = (entry: (typeof view.log)[number]) => watch(remembering(state, { 0: king }), { ...view, log: [...view.log, entry] }).known
    expect(after({ type: 'ability', seat: 1, lane: 0, ability: 'two', card: king, became: null })).toEqual({})
    expect(after({ type: 'shuffled', seat: 1 })).toEqual({})
    expect(after({ type: 'swap', seat: 1, lane: 0, out: { card: king }, in: { card: { suit: 'cups', rank: '3' } } })).toEqual({ 0: { suit: 'cups', rank: '3' } })
  })
  it('is only ever given its own view', () => {
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('"K"')
  })

  it('goes for a card it can see and would beat', () => {
    const glowing = table({ lanes: ['QC', '4C'] }, { lanes: ['KW', '5W'], marks: [{}, { glowing: true }], tarots: ['sun'] })
    expect(share(choices(glowing), (action) => action.type === 'attack' && action.lane === 0 && action.target === 1)).toBeGreaterThan(0.9)
    // Its 5 + 3 defense beats an 8 only by colour, and a bot knows.
    const weak = table({ lanes: ['7C', null] }, { lanes: ['KW', '5W'], marks: [{}, { glowing: true }], tarots: ['sun'] })
    expect(share(choices(weak), (action) => action.type === 'attack' && action.target === 1)).toBe(0)
  })
  it('puts a strong card in its Tower lane', () => {
    const side: Side = { hand: ['KS', '3S', '4S', '5C', '9C'], tarots: ['tower'], tower: 1 }
    const placing: WarotState = { ...table(side, {}), phase: 'placing', opening: [3, 3] }
    const inTower = choices(placing).filter((action) => action.type === 'play' && action.lane === 1)
    expect(inTower.length).toBeGreaterThan(15)
    expect(share(inTower, (action) => ['0-0', '0-4'].includes(action.card))).toBeGreaterThan(0.95)
  })
  it('goes for the other player’s Tower lane a little more often', () => {
    const against = (tower: number) => share(choices(table({ lanes: ['QC', null, null], deck: [] }, { lanes: ['KW', '5W', '6W'], tarots: ['tower'], tower })), (action) => action.target === tower)
    expect((against(0) + against(1) + against(2)) / 3).toBeGreaterThan(0.34)
  })
  it('arms a Mine when it can pay for it', () => {
    const mine = table({ lanes: ['7S', '9S'], perks: ['mine 7'], mana: { red: 2 } }, { lanes: ['KC', '3C'] })
    expect(share(choices(mine), (action) => action.type === 'useAbility' && action.ability === 'mine')).toBeGreaterThan(0.9)
  })
  it('puts a perk on a Tarot where it fits, then goes on', () => {
    const between: WarotState = { ...table({ tarots: ['justice'] }, {}), phase: 'between' }
    between.players[0] = { ...between.players[0], spare: [{ key: 'x', id: 'strong', ranks: ['9'] }], todo: [{ type: 'arrange', attaching: null }] }
    expect(choices(between)[0]).toMatchObject({ type: 'attach', perk: 'x', tarot: 'justice' })
    between.players[0] = { ...between.players[0], spare: [] }
    expect(choices(between)[0]).toMatchObject({ type: 'ready' })
  })
})
