import { describe, expect, it } from 'vitest'
import { playBotGame } from './bots'
import { offers, ranksFor, slotsOf, suitOf } from './picks'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { KNOWN_PERKS, KNOWN_TAROTS, NORMAL, perksIn, STANDARD, tarotsIn } from './settings'
import { TAROT_IDS, type OwnedTarot, type Perk, type TarotId, type WarotState } from './state'
import { act, attack, perk, refuse, seen, table } from './testing'

/** Between rounds: you have these Tarots with these perks on them, and these spare perks. */
function arranging(tarots: [TarotId, ...(string | null)[]][], spare: string[]): WarotState {
  const over = act(seen(act(table({ lanes: ['KS'] }, { lanes: ['3C'] }), attack(0, 0))), { type: 'nextRound' })
  const owned = tarots.map(([id, ...perks]): OwnedTarot => ({ id, perks: slotsOf(id).map((_, i) => (perks[i] ? perk(perks[i]) : null)) }))
  const players = over.players.map((player, seat) =>
    seat === 0 ? { ...player, tarots: owned, spare: spare.map(perk), todo: [{ type: 'arrange' as const, options: null, attaching: null }] } : { ...player, todo: [{ type: 'arrange' as const, options: null, attaching: null }, { type: 'first' as const }] },
  )
  return { ...over, players }
}
const attach = (key: string, tarot: TarotId, slot = 0): WarotAction => ({ type: 'attach', seat: 0, perk: key, tarot, slot })
const keep = (which: 'old' | 'new'): WarotAction => ({ type: 'keep', seat: 0, perk: which })
/** What is on each Tarot, as "strong 4 5". */
const on = (state: WarotState) => state.players[0].tarots.map(({ perks }) => perks.map((it) => it && [it.id, ...it.ranks].join(' ')))
const spare = (state: WarotState) => state.players[0].spare.map(({ key }) => key)

describe('the first Tarot', () => {
  it('is 1 of 3 different ones for each player, and the other never sees yours', () => {
    const state = createGame(['You', 'Ash'], 7, { ...NORMAL, field: 0 })
    expect(warot.waitingFor(state)).toEqual([0, 1])
    const { step } = warot.viewFor(state, 0)
    const ids = step?.type === 'pick' ? step.options.map((offer) => 'tarot' in offer && offer.tarot) : []
    expect(new Set(ids).size).toBe(3)
    expect(JSON.stringify(warot.viewFor(state, 0).players[1])).not.toContain('options')
    const one = act(state, { type: 'pick', seat: 0, option: 1 })
    expect(one.players[0].tarots).toMatchObject([{ id: ids[1] }])
    expect(one.phase).toBe('between')
    expect(warot.viewFor(one, 0)).toMatchObject({ step: null, busy: [1] })
    expect(act(one, { type: 'pick', seat: 1, option: 0 })).toMatchObject({ phase: 'placing', round: 1 })
    expect(refuse(state, { type: 'pick', seat: 0, option: 3 })).toBe('Pick one of the cards.')
  })
})

describe('the cards after a round', () => {
  it('are 3 for the winner and 5 for the loser, and both pick at once', () => {
    const state = act(seen(act(table({ lanes: ['KS'] }, { lanes: ['3C'] }), attack(0, 0))), { type: 'nextRound' })
    expect(warot.waitingFor(state)).toEqual([0, 1])
    expect([0, 1].map((seat) => legalActions(state, seat).length)).toEqual([3, 5])
  })

  const many = (tarots: [TarotId, ...(string | null)[]][], round: number, count = 5) =>
    Array.from({ length: 600 }, (_, seed) => offers({ ...arranging(tarots, []), seed: seed * 101, round }, 0, count)[0])
  const perksIn = (list: ReturnType<typeof many>) => list.flatMap((cards) => cards.flatMap((offer) => ('perk' in offer ? [offer.perk] : [])))

  it('are perks, now and then one Tarot you do not have, and never the same perk twice', () => {
    const all = many([['sun', null, null]], 1)
    const tarots = all.map((cards) => cards.flatMap((offer) => ('tarot' in offer ? [offer.tarot] : [])))
    expect(Math.max(...tarots.map(({ length }) => length))).toBe(1)
    expect(tarots.flat()).not.toContain('sun')
    expect(new Set(tarots.flat()).size).toBeGreaterThan(15)
    // 8% for each of the 4 cards that are not made to fit a slot.
    expect(tarots.flat().length / all.length).toBeGreaterThan(0.2)
    expect(tarots.flat().length / all.length).toBeLessThan(0.37)
    for (const cards of all) {
      const ids = cards.flatMap((offer) => ('perk' in offer ? [offer.perk.id] : []))
      expect(new Set(ids).size).toBe(ids.length)
    }
    // Every one there is, except Shrug Off: there are no spells in this game.
    expect(new Set(perksIn(all).map(({ id }) => id)).size).toBe(KNOWN_PERKS.length - 1)
  })
  it('always have one that fits a free slot, if there is one', () => {
    for (const cards of many([['high-priestess', null], ['justice', 'strong 9']], 1, 3)) {
      expect(cards.some((offer) => 'perk' in offer && suitOf(offer.perk.id) === 'wands')).toBe(true)
    }
  })
  it('have perks for 4 to 10, with more numbers as the game goes on, and perks for one other card', () => {
    const shares = [1, 2, 3, 4, 9].map((round) => {
      const all = perksIn(many([['fool', null, null, null]], round))
      for (const { id, ranks } of all) for (const rank of ranks) expect(ranksFor(id)).toContain(rank)
      const perks = all.filter(({ id }) => ranksFor(id).length > 1)
      for (const { ranks } of all.filter((one) => !perks.includes(one))) expect(ranks).toHaveLength(1)
      return [2, 3].map((count) => Math.round((perks.filter(({ ranks }) => ranks.length === count).length / perks.length) * 100))
    })
    const expected = [[10, 0], [25, 3], [35, 8], [42, 15], [42, 15]]
    shares.forEach((share, i) => share.forEach((value, j) => expect(Math.abs(value - expected[i][j])).toBeLessThan(4)))
  })
  it('leave out what does nothing in a game without spells', () => {
    const all = many([['fool', null, null, null]], 1).flat()
    const tarots = all.map((offer) => 'tarot' in offer && offer.tarot)
    expect(tarots).not.toContain('hierophant')
    expect(tarots).toContain('wheel-of-fortune')
    expect(perksIn([all]).map(({ id }) => id)).not.toContain('shrug-off')
  })
})

describe('putting a perk on a Tarot', () => {
  it('needs a slot of its suit, or one for any suit', () => {
    const state = arranging([['sun', null, null], ['fool', null, null, null]], ['strong 9'])
    expect(on(act(state, attach('strong 9', 'sun', 0)))[0]).toEqual(['strong 9', null])
    expect(refuse(state, attach('strong 9', 'sun', 1))).toBe('That perk does not fit there.')
    expect(on(act(state, attach('strong 9', 'fool', 2)))[1]).toEqual([null, null, 'strong 9'])
    expect(refuse(state, attach('strong 9', 'fool', 3))).toBe('You do not have that.')
    expect(refuse(state, attach('strong 8', 'sun', 0))).toBe('You do not have that.')
  })
  it('in a slot that is taken destroys the perk there, once you agree', () => {
    const state = arranging([['justice', 'strong 9']], ['mine 5'])
    const asking = act(state, attach('mine 5', 'justice'))
    expect(warot.viewFor(asking, 0).step).toMatchObject({ attaching: { ask: null, destroys: { id: 'strong' } } })
    expect(on(asking)).toEqual([['strong 9']])
    expect(on(act(asking, { type: 'confirm', seat: 0 }))).toEqual([['mine 5']])
    expect(act(asking, { type: 'cancel', seat: 0 })).toEqual(state)
  })
  it('is optional: perks can stay spare, and are still there after the round', () => {
    const state = act(arranging([['justice', null]], ['strong 9']), { type: 'ready', seat: 0 }, { type: 'ready', seat: 1 }, { type: 'first', seat: 1, first: 0 })
    expect([state.phase, spare(state)]).toEqual(['placing', ['strong 9']])
  })
  it('is not possible during a round', () => {
    const state = act(arranging([['justice', null]], ['strong 9']), { type: 'ready', seat: 0 }, { type: 'ready', seat: 1 }, { type: 'first', seat: 1, first: 0 })
    expect(refuse(state, attach('strong 9', 'justice'))).not.toBe('allowed')
  })
})

describe('taking a card and placing perks, in one step', () => {
  /** You can still take one of these, and the other player one of theirs. */
  const choosing = (tarots: [TarotId, ...(string | null)[]][], spare: string[], ...offers: string[]): WarotState => {
    const state = arranging(tarots, spare)
    const offer = (name: string) => ((TAROT_IDS as readonly string[]).includes(name) ? { tarot: name as TarotId } : { perk: perk(name) })
    return { ...state, players: state.players.map((player, seat) => ({ ...player, todo: player.todo.map((step) => (step.type === 'arrange' ? { ...step, options: (seat === 0 ? offers : ['strong 4']).map(offer) } : step)) })) }
  }
  const pick = (option: number, seat = 0): WarotAction => ({ type: 'pick', seat, option })
  const ready = (seat = 0): WarotAction => ({ type: 'ready', seat })
  const options = (state: WarotState) => {
    const step = state.players[0].todo[0]
    return step.type === 'arrange' ? step.options : 'done'
  }

  it('puts one of the choices straight into a slot, which takes it', () => {
    const state = act(choosing([['justice', null]], ['mine 5'], 'strong 9', 'manic 8'), attach('strong 9', 'justice'))
    expect([on(state), spare(state), options(state)]).toEqual([[['strong 9']], ['mine 5'], null])
    expect(state.log.slice(-2)).toMatchObject([{ type: 'took', seat: 0 }, { type: 'attached', seat: 0 }])
    expect(refuse(state, pick(0))).toBe('You have taken a card already.')
    expect(refuse(state, attach('manic 8', 'justice'))).toBe('You do not have that.')
  })
  it('takes a card for good', () => {
    const state = act(choosing([['justice', null]], [], 'strong 9', 'manic 8'), pick(1))
    expect([spare(state), options(state)]).toEqual([['manic 8'], null])
    for (const action of [pick(0), pick(1), { type: 'cancel', seat: 0 } as const]) expect(refuse(state, action)).not.toBe('allowed')
    expect(spare(act(state, { type: 'deletePerk', seat: 0, perk: 'manic 8' }))).toEqual([])
  })
  it('takes nothing when the question about two perks is cancelled', () => {
    const state = choosing([['sun', 'strong 7', null], ['justice', 'strong 5']], [], 'mine 7 8', 'manic 9')
    const asking = act(state, attach('mine 7 8', 'justice'))
    expect(warot.viewFor(asking, 0).step).toMatchObject({ attaching: { perk: { id: 'mine' }, ask: { rank: '7', old: { id: 'strong' } } } })
    expect(act(asking, { type: 'cancel', seat: 0 })).toEqual(state)
    // And when the perk in the slot is not to be destroyed after all.
    const destroying = act(asking, keep('new'))
    expect(warot.viewFor(destroying, 0).step).toMatchObject({ attaching: { ask: null, destroys: { ranks: ['5'] } } })
    expect(act(destroying, { type: 'cancel', seat: 0 })).toEqual(state)
    expect(on(act(destroying, { type: 'confirm', seat: 0 }))).toEqual([[null, null], ['mine 7 8']])
  })
  it('lets you attach and delete before you take one, but not be ready', () => {
    const state = choosing([['justice', null]], ['strong 9', 'mine 5'], 'manic 8')
    expect(refuse(state, ready())).toBe('Take a card first.')
    expect(legalActions(state, 0).some(({ type }) => type === 'ready')).toBe(false)
    const after = act(state, attach('strong 9', 'justice'), { type: 'deletePerk', seat: 0, perk: 'mine 5' })
    expect([on(after), spare(after), options(after)]).toEqual([[['strong 9']], [], [{ perk: perk('manic 8') }]])
    // What is only offered cannot be deleted.
    expect(refuse(after, { type: 'deletePerk', seat: 0, perk: 'manic 8' })).toBe('You do not have that perk.')
  })
  it('makes you ready by itself after a Tarot, unless something is left to do', () => {
    const done = (state: WarotState) => state.players[0].todo.length === 0
    expect(done(act(choosing([['justice', null]], [], 'sun'), pick(0)))).toBe(true)
    expect(done(act(choosing([['justice', null]], ['strong 9'], 'sun'), pick(0)))).toBe(false)
    expect(done(act(choosing([['justice', null]], [], 'strong 9'), pick(0)))).toBe(false)
    const four = act(choosing([['justice', null], ['moon'], ['star']], [], 'sun'), pick(0))
    expect(refuse(four, ready())).toBe('You can only keep 3 Tarots.')
  })
  it('never holds up the other player, and it does not matter who is ready first', () => {
    const state = choosing([['justice', null]], [], 'strong 9')
    const [mine, theirs] = [[pick(0), ready()], [pick(0, 1), ready(1), { type: 'first', seat: 1, first: 1 } as const]]
    // Each goes through all of theirs while the other has not begun.
    expect(warot.waitingFor(act(state, ...mine))).toEqual([1])
    expect(warot.waitingFor(act(state, ...theirs))).toEqual([0])
    const [one, two] = [act(state, ...mine, ...theirs), act(state, ...theirs, ...mine)]
    expect(one).toMatchObject({ phase: 'placing', round: 2, turn: 1 })
    expect({ ...two, log: [] }).toEqual({ ...one, log: [] })
    const taken = act(state, pick(0), pick(0, 1), ready(1), theirs[2])
    expect(act(taken, ready())).toEqual(act(state, pick(0), pick(0, 1), ready(), ready(1), theirs[2]))
  })
  it('never shows the other player what you can take', () => {
    const state = choosing([['justice', null]], [], 'strong 9')
    expect(JSON.stringify(warot.viewFor(state, 1))).not.toContain('strong 9')
  })
})

describe('what the other one chooses', () => {
  const theirs = (state: WarotState, seat = 1) => {
    const { players, log, busy } = warot.viewFor(state, seat)
    return { tarots: players[0].tarots.map(({ id }) => id), spare: players[0].spare.length, told: log.flatMap((entry) => ('seat' in entry && entry.seat === 0 ? [entry.type] : [])), busy }
  }
  it('is not told before the first round, only that they are done', () => {
    const start = createGame(['One', 'Two'], 3, { ...NORMAL, field: 0 })
    const picked = act(start, { type: 'pick', seat: 0, option: 0 })
    const [{ id }] = picked.players[0].tarots
    expect(theirs(start)).toEqual({ tarots: [], spare: 0, told: [], busy: [0, 1] })
    expect(theirs(picked)).toEqual({ tarots: [], spare: 0, told: [], busy: [1] })
    // They see it themselves.
    expect(theirs(picked, 0)).toMatchObject({ tarots: [id], told: ['took'] })
    const begun = act(picked, { type: 'pick', seat: 1, option: 0 })
    expect(begun.phase).toBe('placing')
    expect('before' in begun).toBe(false)
    expect(theirs(begun)).toMatchObject({ tarots: [id], told: expect.arrayContaining(['took']) })
  })
  it('is not told after a round either: not what they took, attached or deleted, until the next one begins', () => {
    const [seen, chosen] = [new Set<string>(), new Set<string>()]
    for (let seed = 1; seed <= 12; seed++) {
      let was: string | null = null
      let now: WarotState | null = null
      playBotGame(seed, (state) => {
        const isChoosing = state.phase === 'between' && state.round > 0
        const text = JSON.stringify([theirs(state).tarots, theirs(state).spare, theirs(state).told])
        if (isChoosing) {
          was ??= text
          // Something that was taken back or discarded can be seen, because it is a card that everybody saw.
          expect(JSON.parse(text).slice(0, 2)).toEqual(JSON.parse(was).slice(0, 2))
          for (const what of JSON.parse(text)[2].slice(JSON.parse(was)[2].length)) seen.add(what)
        } else if (now) {
          for (const { type, ...entry } of state.log.slice(state.log.findLastIndex((each) => each.type === 'roundEnd'))) if ('seat' in entry && entry.seat === 0) chosen.add(type)
        }
        if (!isChoosing) was = null
        now = isChoosing ? state : null
      })
    }
    expect([...chosen]).toEqual(expect.arrayContaining(['took', 'attached']))
    for (const what of ['took', 'attached', 'deleted']) expect(seen).not.toContain(what)
    // Twelve whole games. They take longer while the computer is busy.
  }, 30_000)
})

describe('The Lovers', () => {
  const lovers = (...perks: (string | null)[]) => arranging([['lovers', ...perks], ['fool', null, null, null]], ['inspiring Q', 'knight Q', 'strong 9'])
  it('hold any perk for Queens in any slot, but nothing else that is not Cups', () => {
    const state = act(lovers(), attach('inspiring Q', 'lovers', 0), attach('knight Q', 'lovers', 2))
    expect(on(state)[0]).toEqual(['inspiring Q', null, 'knight Q'])
    expect(refuse(state, attach('strong 9', 'lovers', 1))).toBe('That perk does not fit there.')
  })
  it('only let them work together there: anywhere else, one has to go', () => {
    const elsewhere = act(lovers('beloved Q'), attach('knight Q', 'fool', 0))
    expect(warot.viewFor(elsewhere, 0).step).toMatchObject({ attaching: { ask: { rank: 'Q', old: { id: 'beloved' }, oldIsLast: true, newIsLast: true } } })
    const onFool = act(arranging([['lovers'], ['fool', 'beloved Q', null, null]], ['knight Q']), attach('knight Q', 'lovers', 0))
    expect(on(act(onFool, keep('new')))).toEqual([['knight Q', null, null], [null, null, null]])
  })
  it('still destroy the one in the slot', () => {
    const state = act(lovers('beloved Q'), attach('knight Q', 'lovers', 0))
    expect(warot.viewFor(state, 0).step).toMatchObject({ attaching: { ask: null, destroys: { id: 'beloved' } } })
  })
})

describe('two perks that want the same number', () => {
  const state = arranging([['sun', 'strong 8 9', null], ['justice', null]], ['mine 8 9'])
  const asking = act(state, attach('mine 8 9', 'justice'))
  it('asks which perk keeps it, one number at a time', () => {
    expect(warot.viewFor(asking, 0).step).toMatchObject({ attaching: { ask: { rank: '8', old: { id: 'strong' }, oldIsLast: false, newIsLast: false } } })
    const second = act(asking, keep('old'))
    expect(warot.viewFor(second, 0).step).toMatchObject({ attaching: { ask: { rank: '9', oldIsLast: false, newIsLast: true } } })
    expect(refuse(asking, { type: 'confirm', seat: 0 })).toBe('Decide about this perk first.')
    expect(refuse(asking, { type: 'ready', seat: 0 })).toBe('Decide about this perk first.')
  })
  it('one each', () => expect(on(act(asking, keep('old'), keep('new')))).toEqual([['strong 8', null], ['mine 9']]))
  it('the new one keeps both, and the old one is destroyed', () => expect(on(act(asking, keep('new'), keep('new')))).toEqual([[null, null], ['mine 8 9']]))
  it('the old one keeps both, and the new one is destroyed', () => {
    const after = act(asking, keep('old'), keep('old'))
    expect([on(after), spare(after)]).toEqual([[['strong 8 9', null], [null]], []])
    expect(after.log.at(-1)).toMatchObject({ type: 'deleted', perk: { id: 'mine' } })
  })
  it('cancelling changes nothing, even halfway', () => {
    expect(act(asking, keep('new'), { type: 'cancel', seat: 0 })).toEqual(state)
  })
  it('does not ask about the perk in the slot it goes to, which is destroyed anyway', () => {
    const swap = act(arranging([['justice', 'strong 8']], ['mine 8']), attach('mine 8', 'justice'))
    expect(warot.viewFor(swap, 0).step).toMatchObject({ attaching: { ask: null, destroys: { id: 'strong' } } })
  })
  it('leaves the perk in the slot alone when the new one has no numbers left', () => {
    const both = arranging([['justice', 'strong 9'], ['sun', 'sturdy 8', null]], ['mine 8'])
    expect(on(act(both, attach('mine 8', 'justice'), keep('old')))).toEqual([['strong 9'], ['sturdy 8', null]])
    expect(on(act(both, attach('mine 8', 'justice'), keep('new'), { type: 'confirm', seat: 0 }))).toEqual([['mine 8'], [null, null]])
  })
  it('can take numbers from two different perks', () => {
    const three = arranging([['sun', 'strong 8', 'manic 9'], ['justice', null]], ['mine 8 9'])
    expect(on(act(three, attach('mine 8 9', 'justice'), keep('new'), keep('new')))).toEqual([[null, null], ['mine 8 9']])
  })
  it('never leaves a card with two perks, whatever is picked', () => {
    for (const answers of [['old', 'old'], ['old', 'new'], ['new', 'old'], ['new', 'new']] as const) {
      const ranks = act(asking, ...answers.map(keep)).players[0].tarots.flatMap(({ perks }) => perks.flatMap((it: Perk | null) => it?.ranks ?? []))
      expect(ranks.sort()).toEqual(['8', '9'])
    }
  })
})

describe('deleting', () => {
  it('a Tarot deletes its perks too', () => {
    const state = act(arranging([['sun', 'strong 8', null], ['justice', null]], ['mine 9']), { type: 'deleteTarot', seat: 0, tarot: 'sun' })
    expect([on(state), spare(state)]).toEqual([[[null]], ['mine 9']])
  })
  it('a perk works on a Tarot and among the spare ones', () => {
    const state = arranging([['sun', 'strong 8', null]], ['mine 9'])
    expect(on(act(state, { type: 'deletePerk', seat: 0, perk: 'strong 8' }))).toEqual([[null, null]])
    expect(spare(act(state, { type: 'deletePerk', seat: 0, perk: 'mine 9' }))).toEqual([])
  })
  it('one is needed before going on with a fourth Tarot', () => {
    const state = arranging([['sun'], ['justice'], ['moon'], ['star']], [])
    expect(refuse(state, { type: 'ready', seat: 0 })).toBe('You can only keep 3 Tarots.')
    expect(legalActions(state, 0).some(({ type }) => type === 'ready')).toBe(false)
    expect(refuse(act(state, { type: 'deleteTarot', seat: 0, tarot: 'moon' }), { type: 'ready', seat: 0 })).toBe('allowed')
  })
})

describe('The Wheel of Fortune', () => {
  const after = (tarots: [TarotId, ...null[]][]) => {
    const state = act(seen(act(table({ lanes: ['KS'] }, { lanes: ['3C'] }), attack(0, 0))))
    const owned = tarots.map(([id]): OwnedTarot => ({ id, perks: slotsOf(id).map(() => null) }))
    return act({ ...state, players: state.players.map((player) => ({ ...player, tarots: owned })) }, { type: 'nextRound' })
  }
  it('gives one more card to choose from, whether you won or lost: 1 of 4 and 1 of 6', () => {
    const count = (state: WarotState) => [0, 1].map((seat) => legalActions(state, seat).filter(({ type }) => type === 'pick').length)
    expect([count(after([['wheel-of-fortune']])), count(after([['sun']]))]).toEqual([[4, 6], [3, 5]])
  })
  it('is always in the game. The Hierophant and Shrug Off only join when there are spells', () => {
    for (const ids of [KNOWN_TAROTS, tarotsIn(STANDARD)]) expect(ids).toEqual(expect.arrayContaining(['hierophant', 'wheel-of-fortune']))
    for (const ids of [KNOWN_PERKS, perksIn(STANDARD)]) expect(ids).toContain('shrug-off')
    expect(tarotsIn({ ...STANDARD, spell: 0 })).toContain('wheel-of-fortune')
    expect(tarotsIn({ ...STANDARD, spell: 0 })).not.toContain('hierophant')
    expect(perksIn({ ...STANDARD, spell: 0 })).not.toContain('shrug-off')
  })
})
