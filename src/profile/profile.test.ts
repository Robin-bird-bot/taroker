import { describe, expect, it } from 'vitest'
import { GAMES, VERSION } from '../data'
import texts from '../data/bounties.json'
import type { Brain } from '../engine/brains'
import { random } from '../engine/random'
import { answered, newAccount, readLetter, reported, upToDate, type Account } from './account'
import { bountiesOf, counted, isDone, newBoard, newWeek, ruleFor, sundayOf, weekliesOf, type DayBounty } from './bounties'
import { CARDS, COPIES, isThemed, kindIn } from './cards'
import { NAME_COLORS, nameColorOf, tasksCounted, tasksOf } from './colors'
import { endAgainst, type Played, type PlayedRound, type Rival } from './played'
import { singlesOf } from './packs'
import { asked, completed, copiesOf, gamesIn, newProfile, readAsk, type Around, type Ask, type Profile } from './profile'

const NOW = Date.UTC(2027, 0, 5, 12)
const DAY = Math.floor(NOW / 864e5)
/** Luck that can be told apart from any other, for tests. */
export function luck(seed: number) {
  let now = seed
  return () => {
    const [value, next] = random(now)
    now = next
    return value
  }
}
const around = (more: Partial<Around> = {}): Around => ({ now: NOW, chance: luck(7), from: 'device', ...more })
const round = (more: Partial<PlayedRound> = {}): PlayedRound => ({ vs: 'easy', won: false, used: {}, did: {}, was: [], ...more })
const ended = (won: boolean, vs: Rival = 'easy', more: Partial<NonNullable<Played['end']>> = {}): NonNullable<Played['end']> => ({ won, vs, bots: [], was: [], ...more })
const game = (more: Partial<Played> = {}): Ask => ({ do: 'played', played: { game: 'taroker', rounds: [], day: DAY, end: ended(false), ...more } })
const rich = (tickets: number, more: Partial<Profile> = {}): Profile => ({ ...newProfile(NOW - 864e5, DAY), tickets, ...more })

describe('what a game brings', () => {
  const pays = (end: Played['end']) => asked(newProfile(NOW, DAY), game({ end }), around())[1].tickets
  it('10 for finishing it, 20 more for winning it, and the strongest opponent once', () => {
    expect(pays(ended(false, 'easy'))).toEqual({ finish: 10 })
    expect(pays(ended(true, 'easy'))).toEqual({ finish: 10, win: 20 })
    expect(pays(ended(false, 'normal'))).toEqual({ finish: 10, rival: 5 })
    expect(pays(ended(true, 'hard'))).toEqual({ finish: 10, win: 20, rival: 15 })
    expect(pays(ended(true, 'people'))).toEqual({ finish: 10, win: 20, rival: 15 })
  })
  it('Warot for two brings one and a half times as much, and a tournament of Warot does not', () => {
    const warot = (end: Played['end']) => asked(newProfile(NOW, DAY), game({ game: 'warot', end }), around())
    expect(warot(ended(false, 'easy'))[1].tickets).toEqual({ finish: 15 })
    expect(warot(ended(false, 'normal'))[1].tickets).toEqual({ finish: 15, rival: 8 })
    expect(warot(ended(true, 'people'))[1].tickets).toEqual({ finish: 15, win: 30, rival: 23 })
    expect(warot(ended(true, 'people'))[0].tickets).toBe(168)
    expect(warot(ended(true, 'hard', { isTournament: true }))[1].tickets).toEqual({ finish: 10, win: 20, rival: 15 })
  })
  it('a game without a Ritual is only one where there were Rituals to use', () => {
    const without = (...was: string[][]) => endAgainst(true, [1], () => 'person', was.map((each) => round({ was: each }))).was
    expect(without(['first', 'noRitual'], ['noRitual'])).toEqual(['noRitual'])
    expect(without(['noRitual'], ['ritual'])).toEqual([])
    expect(without(['noRitual', 'ritualsOff'], ['noRitual', 'ritualsOff'])).toEqual([])
  })
  it('nothing for a game that somebody left early, but its rounds are counted', () => {
    const [profile, answer] = asked(newProfile(NOW, DAY), game({ end: undefined, rounds: [round({ won: true })] }), around())
    expect([profile.tickets, profile.earned, answer.tickets]).toEqual([100, 0, undefined])
    expect(profile.stats.taroker.bots.rounds).toEqual([1, 1])
  })
  it('the strongest of several counts, also somebody who has left', () => {
    const who = (seat: number) => (['person', { level: 'easy', archetype: 'steady' }, { level: 'hard', archetype: 'gambler' }] as const)[seat]
    expect(endAgainst(true, [1, 2], who, [])).toMatchObject({ vs: 'hard', bots: [{ level: 'easy' }, { level: 'hard' }] })
    expect(endAgainst(true, [1], who, [round({ vs: 'people' })]).vs).toBe('people')
  })
  it('one game a minute at most if it was played alone, and as many as there was time for', () => {
    let profile = newProfile(NOW, DAY)
    const play = (now: number, from: Around['from'] = 'device') => {
      const [next, answer] = asked(profile, game(), around({ now, from }))
      profile = next
      return answer.no ?? answer.tickets!.finish
    }
    // A few at once are fine, and then it is one a minute.
    const first = Array.from({ length: 10 }, () => play(NOW))
    expect(first.slice(0, 4)).toEqual([10, 10, 10, 10])
    expect(first.slice(4)).toEqual(Array(6).fill('early'))
    expect([play(NOW + 60_000), play(NOW + 60_000)]).toEqual([10, 'early'])
    // Nine hours without a connection, and then all of them at once.
    expect(Array.from({ length: 30 }, () => play(NOW + 9 * 36e5)).every((each) => each === 10)).toBe(true)
    // A room has seen it itself.
    expect(Array.from({ length: 30 }, () => play(NOW + 9 * 36e5, 'room')).every((each) => each === 10)).toBe(true)
    expect(profile.tickets).toBe(100 + profile.earned)
  })
})

describe('the bounty board', () => {
  it('has six every day, one of each kind for both games, and they come from the date', () => {
    const seen = new Set<string>()
    for (let day = DAY; day < DAY + 400; day++) {
      const six = bountiesOf(day)
      expect(six.map(({ id }) => id)).toEqual(['taroker-easy', 'warot-easy', 'taroker-medium', 'warot-medium', 'taroker-hard', 'warot-hard'])
      expect(six.map(({ pay }) => pay)).toEqual([20, 20, 45, 45, 90, 90])
      expect(bountiesOf(day)).toEqual(six)
      for (const { text, game: of, written } of six) {
        expect(text).not.toMatch(/[{}]/)
        seen.add(`${of} ${written}`)
      }
    }
    const all = GAMES.flatMap((of) => (['easy', 'medium', 'hard'] as const).flatMap((level) => texts[of][level].map(({ text }) => `${of} ${text}`)))
    expect([...seen].sort()).toEqual([...new Set(all)].sort())
  })
  it('has a rule for every text', () => {
    for (const of of GAMES) for (const level of ['easy', 'medium', 'hard'] as const) for (const { text } of texts[of][level]) expect(ruleFor(of, text), text).toBeDefined()
  })

  /** A day on which this is on the board. */
  const dayWith = (of: string, text: string): [number, DayBounty] => {
    for (let day = DAY; ; day++) {
      const bounty = bountiesOf(day).find(({ game: each, written }) => each === of && written === text)
      if (bounty) return [day, bounty]
    }
  }
  const win = (did: PlayedRound['did'] = {}, was: string[] = []) => round({ won: true, did, was })
  const lost = (did: PlayedRound['did'] = {}, was: string[] = []) => round({ did, was })
  type Case = [game: 'taroker' | 'warot', text: string, yes: Partial<Played>, no: Partial<Played>]
  const bots = (level: string, archetype = 'tactical') => [{ level, archetype }]
  const CASES: Case[] = [
    ['taroker', 'Play a Flush', { rounds: [lost({ 'hand:flush': 1 })] }, { rounds: [win({ 'hand:straight-flush': 1, 'hand:straight': 2 })] }],
    ['taroker', 'Play 3 pairs', { rounds: [lost({ 'hand:pair': 2 }), lost({ 'hand:pair': 1 })] }, { rounds: [win({ 'hand:pair': 2, 'hand:two-pair': 3 })] }],
    ['taroker', 'Win a round', { rounds: [win()] }, { rounds: [lost()], end: ended(false) }],
    ['taroker', 'Use 3 Rituals', { rounds: [lost({ rituals: 1 }), lost({ rituals: 2 })] }, { rounds: [win({ rituals: 2, tarots: 5 })] }],
    ['taroker', 'Play 4 Tarots', { rounds: [lost({ tarots: 4 })] }, { rounds: [win({ tarots: 3, rituals: 5 })] }],
    ['taroker', 'Finish a game', { end: ended(false) }, { rounds: [win(), win()] }],
    ['taroker', 'Score 40 with one hand', { rounds: [lost({ hand: 40 })] }, { rounds: [win({ hand: 39, points: 90 })] }],
    ['taroker', 'Score 90 in one round', { rounds: [lost({ points: 90 })] }, { rounds: [win({ points: 89 }), win({ points: 89 })] }],
    ['taroker', 'Win a round without discarding', { rounds: [win({ points: 10 })] }, { rounds: [win({ discards: 1 }), lost()] }],
    ['taroker', 'Play a Full House', { rounds: [lost({ 'hand:full-house': 1 })] }, { rounds: [win({ 'hand:three-of-a-kind': 1, 'hand:pair': 1 })] }],
    ['taroker', 'Beat a Normal bot', { end: ended(true, 'normal', { bots: bots('normal') }) }, { end: ended(false, 'normal', { bots: bots('normal') }), rounds: [win()] }],
    ['taroker', 'Play 2 hands in one turn', { rounds: [lost({ inTurn: 2 })] }, { rounds: [win({ inTurn: 1, 'hand:pair': 2 })] }],
    ['taroker', 'Win 3 rounds', { rounds: [win(), lost(), win(), win()] }, { rounds: [win(), win(), lost()] }],
    ['taroker', 'Win a round with a Burden', { rounds: [win({}, ['burden'])] }, { rounds: [lost({}, ['burden']), win()] }],
    ['taroker', 'Score 140 in one round', { rounds: [lost({ points: 200 })] }, { rounds: [win({ points: 139 })] }],
    ['taroker', 'Play a Straight Flush', { rounds: [lost({ 'hand:straight-flush': 1 })] }, { rounds: [win({ 'hand:straight': 1, 'hand:flush': 1, 'hand:royal-flush': 1 })] }],
    ['taroker', 'Win 3 rounds in a row', { rounds: [lost(), win(), win(), win()] }, { rounds: [win(), win(), lost(), win(), win()] }],
    ['taroker', 'Win a game without a Ritual', { end: ended(true, 'easy', { was: ['noRitual'] }) }, { end: ended(true), rounds: [win({}, ['noRitual'])] }],
    ['taroker', 'Score 75 with one hand', { rounds: [lost({ hand: 75 })] }, { rounds: [win({ hand: 74, points: 200 })] }],
    ['warot', 'Beat 10 cards', { rounds: [lost({ beaten: 4 }), lost({ beaten: 6 })] }, { rounds: [win({ beaten: 9, 'killed:cups': 12 })] }],
    ['warot', 'Use a Joker', { rounds: [lost({ jokers: 1 })] }, { rounds: [win({ spells: 3 })] }],
    ['warot', 'Win a round', { rounds: [win()] }, { rounds: [lost()] }],
    ['warot', 'Cast 3 spells', { rounds: [lost({ spells: 3 })] }, { rounds: [win({ spells: 2, items: 2 })] }],
    ['warot', 'Play a War item', { rounds: [lost({ items: 1 })] }, { rounds: [win({ spells: 1 })] }],
    ['warot', 'Finish a game', { end: ended(false) }, { rounds: [win()] }],
    ['warot', 'Win a bid in the auction', { rounds: [lost({ bids: 1 })] }, { rounds: [win({ spells: 1 })] }],
    ['warot', 'Win a round by turn 8', { rounds: [win({ turns: 8 })] }, { rounds: [win({ turns: 9 }), lost({ turns: 5 })] }],
    ['warot', 'Beat a King with an Ace', { rounds: [lost({ ace: 1 })] }, { rounds: [win({ kings: 2 })] }],
    ['warot', 'Win 3 rounds', { rounds: [win(), win(), lost(), win()] }, { rounds: [win(), win()] }],
    ['warot', 'Beat a Normal bot', { end: ended(true, 'normal', { bots: bots('normal') }) }, { end: ended(true, 'hard', { bots: bots('hard') }) }],
    ['warot', 'Win a round without drawing', { rounds: [win({ turns: 9 })] }, { rounds: [win({ draws: 1 }), lost()] }],
    ['warot', 'Win 2 bids in one auction', { rounds: [lost({ bids: 2 })] }, { rounds: [win({ bids: 1 }), win({ bids: 1 })] }],
    ['warot', 'Beat 3 cards with the same card', { rounds: [lost({ streak: 3 })] }, { rounds: [win({ streak: 2, beaten: 6 }), win({ streak: 2 })] }],
    ['warot', 'Win a round without losing a card', { rounds: [win({ turns: 3 })] }, { rounds: [win({ lost: 1 }), lost()] }],
    ['warot', 'Win a tournament', { end: ended(true, 'hard', { isTournament: true }) }, { end: ended(true, 'hard') }],
    ['warot', 'Win 3 rounds in a row', { rounds: [win(), win(), win()] }, { rounds: [win(), win(), lost(), win()] }],
    ['warot', 'Win with 5 cards or fewer left', { end: ended(true, 'easy', { left: 5 }) }, { end: ended(true, 'easy', { left: 6 }), rounds: [win({ left: 4 })] }],
    ['warot', 'Beat 2 Kings in one round', { rounds: [lost({ kings: 2 })] }, { rounds: [win({ kings: 1 }), win({ kings: 1 })] }],
  ]
  it.each(CASES)('%s: %s is counted as it is written', (of, text, yes, no) => {
    const [day, bounty] = dayWith(of, text)
    const play = (what: Partial<Played>, as: 'taroker' | 'warot' = of) => counted(newBoard(day), { game: as, rounds: [], ...what })
    expect(isDone(play(yes), bounty)).toBe(true)
    expect(isDone(play(no), bounty)).toBe(false)
    // The same in the other game is something else.
    expect(isDone(play(yes, of === 'taroker' ? 'warot' : 'taroker'), bounty)).toBe(false)
  })
  it.each(GAMES)('%s: a hard computer player has to be the one of the day', (of) => {
    const [day, bounty] = dayWith(of, 'Beat a Hard {a} bot')
    const beat = (level: string, archetype: string) => isDone(counted(newBoard(day), { game: of, rounds: [], end: ended(true, 'hard', { bots: bots(level, archetype) }) }), bounty)
    expect(beat('hard', bounty.archetype!)).toBe(true)
    expect(beat('normal', bounty.archetype!)).toBe(false)
    expect(beat('hard', 'somebody else')).toBe(false)
    expect(isDone(counted(newBoard(day), { game: of, rounds: [], end: ended(false, 'hard', { bots: bots('hard', bounty.archetype) }) }), bounty)).toBe(false)
  })
  it('a row goes on in the next game, and an extra hand that settles a tie does not break it', () => {
    const [day, bounty] = dayWith('taroker', 'Win 3 rounds in a row')
    const first = counted(newBoard(day), { game: 'taroker', rounds: [win(), win()] })
    expect(first.counts[bounty.id]).toBe(2)
    expect(isDone(counted(first, { game: 'taroker', rounds: [round({ won: null }), win()] }), bounty)).toBe(true)
    expect(counted(first, { game: 'taroker', rounds: [lost()] }).counts[bounty.id]).toBeUndefined()
  })
  it('every case of the list is tested', () => {
    const all = GAMES.flatMap((of) => (['easy', 'medium', 'hard'] as const).flatMap((level) => texts[of][level].map(({ text }) => `${of} ${text}`)))
    const tested = [...CASES.map(([of, text]) => `${of} ${text}`), ...GAMES.map((of) => `${of} Beat a Hard {a} bot`)]
    expect([...new Set(all)].filter((each) => !tested.includes(each))).toEqual([])
  })

  const [easyDay, easy] = dayWith('taroker', 'Win a round')
  const noon = (day: number) => day * 864e5 + 432e5
  const withOneDone = () => asked(newProfile(noon(easyDay), easyDay), { do: 'played', played: { game: 'taroker', rounds: [win()], day: easyDay } }, around({ now: noon(easyDay) }))
  it('says what was finished just now, and pays once when it is collected', () => {
    const [profile, answer] = withOneDone()
    expect(answer.done).toContain(easy.id)
    const collect: Ask = { do: 'collect', bounty: easy.id, day: easyDay }
    const [paid, got] = asked(profile, collect, around({ now: noon(easyDay) }))
    expect([paid.tickets - profile.tickets, got.tickets]).toEqual([20, { bounties: 20 }])
    expect(asked(paid, collect, around({ now: noon(easyDay) }))).toEqual([paid, { no: 'unknown' }])
    const other = bountiesOf(easyDay).find((each) => !isDone(paid.board, each))!
    expect(asked(paid, { ...collect, bounty: other.id }, around())[1].no).toBe('unknown')
  })
  it('pays by itself at the next day what was finished and not collected, and then begins anew', () => {
    const [profile, { done = [] }] = withOneDone()
    const pay = bountiesOf(easyDay).filter(({ id }) => done.includes(id)).reduce((sum, each) => sum + each.pay, 0)
    const [next, answer] = asked(profile, { do: 'hello', day: easyDay + 1 }, around({ now: noon(easyDay + 1) }))
    expect([next.tickets - profile.tickets, answer.tickets]).toEqual([pay, { bounties: pay }])
    expect(next.board).toEqual(newBoard(easyDay + 1))
    // Going back a day, or saying it again, changes nothing.
    for (const day of [easyDay, easyDay + 1]) expect(asked(next, { do: 'hello', day }, around({ now: noon(easyDay + 1) }))).toEqual([next, {}])
  })
  it('does not open the board of a day that has not begun anywhere on Earth', () => {
    const profile = newProfile(noon(easyDay), easyDay)
    expect(asked(profile, { do: 'hello', day: easyDay + 9 }, around({ now: noon(easyDay) }))[0].board.day).toBe(easyDay + 1)
  })
})

describe('the bounties of the week', () => {
  const SUNDAY = sundayOf(DAY)
  it('are two, one for each game, and the same from Sunday to Saturday', () => {
    expect(new Date(SUNDAY * 864e5).getUTCDay()).toBe(0)
    for (let day = SUNDAY; day < SUNDAY + 7; day++) expect(weekliesOf(day)).toEqual(weekliesOf(SUNDAY))
    expect(weekliesOf(SUNDAY + 7)).not.toEqual(weekliesOf(SUNDAY))
    expect(weekliesOf(DAY).map(({ id, pay }) => [id, pay])).toEqual([['taroker-weekly', 400], ['warot-weekly', 400]])
  })
  it('none comes again before all six of its game were there', () => {
    for (const [g, of] of GAMES.entries()) {
      const six = Array.from({ length: 6 }, (_, week) => weekliesOf(SUNDAY + week * 7)[g].written)
      expect([...six].sort()).toEqual(texts.weekly[of].map(({ text }) => text).sort())
    }
  })

  const won = (more: Partial<PlayedRound> = {}) => round({ won: true, ...more })
  const rounds = (count: number, each: PlayedRound) => Array.from({ length: count }, () => each)
  const bots = (...levels: string[]) => levels.map((level) => ({ level, archetype: 'tactical' })) as Brain[]
  const beaten = (count: number, ...levels: string[]): Partial<Played>[] => rounds(count, round()).map(() => ({ end: ended(true, 'hard', { bots: bots(...levels) }) }))
  const cups = (count: number): Partial<Played>[] => rounds(count, round()).map(() => ({ end: ended(true, 'hard', { isTournament: true }) }))
  const WEEKLIES: [game: 'taroker' | 'warot', text: string, yes: Partial<Played>[], nearly: Partial<Played>[]][] = [
    ['taroker', 'Score 2,000 in all', [{ rounds: rounds(20, round({ did: { points: 100 } })) }], [{ rounds: rounds(19, round({ did: { points: 105 } })) }]],
    ['taroker', 'Win 15 rounds', [{ rounds: rounds(15, won()) }], [{ rounds: [...rounds(14, won()), round(), round({ won: null })] }]],
    ['taroker', 'Play 12 hands of Full House or better', [{ rounds: rounds(3, round({ did: { 'hand:full-house': 2, 'hand:four-of-a-kind': 1, 'hand:straight-flush': 1 } })) }], [{ rounds: [...rounds(11, round({ did: { 'hand:full-house': 1 } })), ...rounds(5, round({ did: { 'hand:flush': 2, 'hand:straight': 1 } }))] }]],
    ['taroker', 'Play 50 Tarots', [{ rounds: rounds(10, round({ did: { tarots: 5 } })) }], [{ rounds: rounds(7, round({ did: { tarots: 7, rituals: 3 } })) }]],
    ['taroker', 'Play 30 Rituals', [{ rounds: rounds(15, round({ did: { rituals: 2 } })) }], [{ rounds: [...rounds(29, round({ did: { rituals: 1, tarots: 4 } }))] }]],
    ['taroker', 'Win 4 games against Hard bots', beaten(4, 'hard', 'easy'), [...beaten(3, 'hard', 'hard'), ...beaten(5, 'normal', 'normal'), { end: ended(false, 'hard', { bots: bots('hard') }) }]],
    ['warot', 'Kill 200 cards', [{ rounds: rounds(20, round({ did: { kills: 10 } })) }], [{ rounds: rounds(19, round({ did: { kills: 10, beaten: 12 } })) }]],
    ['warot', 'Win 20 rounds', [{ rounds: rounds(20, won()) }], [{ rounds: [...rounds(19, won()), round()] }]],
    ['warot', 'Win 12 bids in the auction', [{ rounds: rounds(6, round({ did: { bids: 2 } })) }], [{ rounds: rounds(11, round({ did: { bids: 1, items: 2 } })) }]],
    ['warot', 'Cast 50 spells', [{ rounds: rounds(25, round({ did: { spells: 2 } })) }], [{ rounds: rounds(7, round({ did: { spells: 7, items: 7 } })) }]],
    ['warot', 'Win 3 tournaments', cups(3), [...cups(2), ...beaten(4, 'hard'), { end: ended(false, 'hard', { isTournament: true }) }]],
    ['warot', 'Kill 25 Kings and Queens', [{ rounds: rounds(5, round({ did: { royals: 5 } })) }], [{ rounds: rounds(8, round({ did: { royals: 3, kings: 2, kills: 9 } })) }]],
  ]
  it.each(WEEKLIES)('%s: %s is counted as it is written, over several games', (of, text, yes, nearly) => {
    const week = Array.from({ length: 6 }, (_, at) => SUNDAY + at * 7).find((day) => weekliesOf(day).some((each) => each.game === of && each.written === text))!
    const bounty = weekliesOf(week).find((each) => each.game === of)!
    const play = (games: Partial<Played>[], as: 'taroker' | 'warot' = of) => games.reduce((board, each) => counted(board, { game: as, rounds: [], ...each }), newWeek(week))
    expect(isDone(play(yes), bounty)).toBe(true)
    expect(isDone(play(nearly), bounty)).toBe(false)
    expect(isDone(play(yes, of === 'taroker' ? 'warot' : 'taroker'), bounty)).toBe(false)
  })
  it('every one of the list is tested', () => expect(WEEKLIES.map(([of, text]) => `${of} ${text}`).sort()).toEqual(GAMES.flatMap((of) => texts.weekly[of].map(({ text }) => `${of} ${text}`)).sort()))

  const at = (day: number) => around({ now: day * 864e5 + 432e5 })
  /** Somebody who has finished the one of Taroker, whatever it is about. */
  const finished = (day: number): Profile => {
    const fresh = newProfile(day * 864e5, day)
    return { ...fresh, weekly: { ...fresh.weekly, counts: { 'taroker-weekly': weekliesOf(day)[0].times } } }
  }
  it('stay when a day ends, and are collected once with the Sunday they hang there since', () => {
    const [next] = asked(finished(SUNDAY + 2), { do: 'hello', day: SUNDAY + 3 }, at(SUNDAY + 3))
    expect(next.weekly.counts).not.toEqual({})
    const collect: Ask = { do: 'collect', bounty: 'taroker-weekly', day: SUNDAY }
    const [paid, answer] = asked(next, collect, at(SUNDAY + 3))
    expect([paid.tickets - next.tickets, answer]).toEqual([400, { tickets: { bounties: 400 } }])
    expect(asked(paid, collect, at(SUNDAY + 3))).toEqual([paid, { no: 'unknown' }])
    expect(asked(next, { ...collect, day: SUNDAY - 7 }, at(SUNDAY + 3))[1].no).toBe('unknown')
  })
  it('are paid by themselves on Sunday, and begin anew, also for somebody who was away for weeks', () => {
    for (const day of [SUNDAY + 7, SUNDAY + 40]) {
      const before = finished(SUNDAY + 6)
      const [next, answer] = asked(before, { do: 'hello', day }, at(day))
      expect([next.tickets - before.tickets, answer.tickets]).toEqual([400, { bounties: 400 }])
      expect(next.weekly).toEqual(newWeek(day))
    }
  })
  it('say what was finished together with those of the day', () => {
    const [profile, { done }] = asked({ ...newProfile(NOW, DAY), weekly: { ...newWeek(DAY), counts: { 'taroker-weekly': weekliesOf(DAY)[0].times - 1 } } }, game({ rounds: rounds(6, won({ did: { points: 400, tarots: 9, rituals: 9, 'hand:full-house': 2 } })), end: ended(true, 'hard', { bots: bots('hard') }) }), around())
    expect(done).toContain('taroker-weekly')
    expect(isDone(profile.weekly, weekliesOf(DAY)[0])).toBe(true)
  })
})

describe('the Daily page', () => {
  it('has four cards for each game, the same for everybody, one of each kind and never a golden one', () => {
    const seen = new Set<string>()
    for (let day = DAY; day < DAY + 900; day++) {
      const [taroker, warot] = GAMES.map((of) => singlesOf(of, day))
      expect(singlesOf('taroker', day)).toEqual(taroker)
      expect(taroker.map(({ card, price }) => [kindIn(card), isThemed(card), price])).toEqual([['tarot', false, 60], ['ritual', false, 40], ['tarot', true, 80], ['card', false, 15]])
      expect(warot.map(({ card, price }) => [kindIn(card), price])).toEqual([['wtarot', 60], ['perk', 30], ['spell', 50], ['item', 50]])
      for (const { card } of [...taroker, ...warot]) seen.add(card)
    }
    expect(seen.has('card:joker')).toBe(false)
    // Over time everything is sold there.
    expect(Object.values(CARDS).flat().filter((card) => card !== 'card:joker' && !seen.has(card))).toEqual([])
  })
  const [first] = singlesOf('taroker', DAY)
  const buyOne: Ask = { do: 'card', card: first.card, day: DAY }
  it('sells one for its price, and never a fifth', () => {
    let profile = rich(1000)
    const has = copiesOf(profile, first.card)
    for (let i = has + 1; i <= COPIES; i++) {
      const [next, answer] = asked(profile, buyOne, around())
      expect([answer, copiesOf(next, first.card), profile.tickets - next.tickets]).toEqual([{ drawn: [{ card: first.card }] }, i, first.price])
      profile = next
    }
    expect(asked(profile, buyOne, around())).toEqual([profile, { no: 'nothing' }])
  })
  it('sells nothing that is not there today, and nothing to somebody who cannot pay', () => {
    const poor = rich(first.price - 1)
    expect(asked(poor, buyOne, around())).toEqual([poor, { no: 'poor' }])
    const other = CARDS.tarot.find((card) => !GAMES.some((of) => singlesOf(of, DAY).some((each) => each.card === card)))!
    expect(asked(rich(1000), { ...buyOne, card: other }, around())[1].no).toBe('unknown')
    // The page was still open from yesterday.
    const tomorrow = around({ now: NOW + 864e5 })
    const [turned] = asked(rich(1000), { do: 'hello', day: DAY + 1 }, tomorrow)
    if (!singlesOf('taroker', DAY + 1).some(({ card }) => card === first.card)) expect(asked(turned, buyOne, tomorrow)).toEqual([turned, { no: 'unknown' }])
    expect(readAsk({ do: 'card', card: 'tarot:nobody', day: DAY })).toBeNull()
  })
  it('sells three packs of the day on one day, and the next day three more', () => {
    const buy: Ask = { do: 'buy', pack: 'bday', day: DAY }
    let profile = rich(5000)
    const open = (ask: Ask, when: Around) => {
      const [next, answer] = asked(profile, ask, when)
      profile = next.open ? asked(next, { do: 'choose', keep: [0] }, when)[0] : next
      return answer
    }
    for (let i = 0; i < 3; i++) expect(open(buy, around()).drawn).toBeDefined()
    const [tickets, cards] = [profile.tickets, profile.cards]
    expect(open(buy, around())).toEqual({ no: 'soldOut' })
    expect([profile.tickets, profile.cards]).toEqual([tickets, cards])
    // All other packs are still there.
    expect(open({ do: 'buy', pack: 'ritual', day: DAY }, around()).drawn).toHaveLength(5)
    expect(open({ ...buy, day: DAY + 1 }, around({ now: NOW + 864e5 })).drawn).toBeDefined()
    expect(profile.dayPacks).toBe(1)
  })
})

describe('spending', () => {
  const buy = (pack: string): Ask => ({ do: 'buy', pack, day: DAY })
  it('takes the price and gives the cards, both at once', () => {
    const before = rich(100)
    const [after, { drawn }] = asked(before, buy('ritual'), around())
    expect(after.tickets).toBe(20)
    expect(drawn).toHaveLength(5)
    expect(Object.values(after.cards).reduce<number>((sum, each) => sum + each!, 0)).toBe(5)
    expect(after.earned).toBe(before.earned)
  })
  it('never goes below zero', () => {
    const poor = rich(79)
    expect(asked(poor, buy('ritual'), around())).toEqual([poor, { no: 'poor' }])
  })
  it('sells nothing that is not there', () => {
    const profile = rich(9999)
    for (const pack of ['look', 'mystery', 'nothing']) expect(asked(profile, buy(pack), around())).toEqual([profile, { no: 'unknown' }])
  })
  it('lets somebody choose, and waits for it as long as it takes', () => {
    const [waiting, { drawn, keep }] = asked(rich(500), buy('ritual2'), around())
    expect([drawn!.length, keep, waiting.tickets]).toEqual([8, 5, 370])
    expect(waiting.open).toEqual({ pack: 'ritual2', drawn, keep: 5 })
    expect(waiting.cards).toEqual({})
    // Nothing else can be opened meanwhile, and only as many as the pack says can be kept.
    expect(asked(waiting, buy('ritual'), around())).toEqual([waiting, { no: 'waiting' }])
    for (const wrong of [[0, 1, 2, 3], [0, 1, 2, 3, 3], [0, 1, 2, 3, 8], [0, 1, 2, 3, 4, 5]]) expect(asked(waiting, { do: 'choose', keep: wrong }, around())).toEqual([waiting, { no: 'unknown' }])
    const [after] = asked(waiting, { do: 'choose', keep: [7, 0, 2, 4, 5] }, around())
    expect(after.open).toBeNull()
    const kept = [0, 2, 4, 5, 7].map((at) => drawn![at].card)
    for (const card of kept) expect(copiesOf(after, card)).toBe(1 + kept.filter((each) => each === card).length)
    expect(asked(after, { do: 'choose', keep: [0, 1, 2, 3, 4] }, around())[1].no).toBe('unknown')
  })
  it('a golden one is yours only if you keep it, and can then be worn by this card', () => {
    const open: Profile['open'] = { pack: 'tarot2', keep: 3, drawn: [{ card: 'tarot:sun', golden: true }, { card: 'tarot:moon' }, { card: 'tarot:fool' }, { card: 'tarot:star' }, { card: 'tarot:tower', golden: true }] }
    const [after] = asked(rich(0, { open }), { do: 'choose', keep: [0, 1, 2] }, around())
    expect(after.looks).toEqual({ own: ['golden:tarot:sun'], worn: {}, fresh: ['golden:tarot:sun'] })
    const [worn] = asked(after, { do: 'wear', card: 'tarot:sun', look: 'golden' }, around())
    expect(worn.looks).toEqual({ own: ['golden:tarot:sun'], worn: { 'tarot:sun': 'golden' }, fresh: [] })
    expect(asked(worn, { do: 'wear', card: 'tarot:tower', look: 'golden' }, around())[1].no).toBe('unknown')
    // Taken off again, it is not new a second time.
    expect(asked(worn, { do: 'wear', card: 'tarot:sun', look: null }, around())[0].looks).toEqual({ own: ['golden:tarot:sun'], worn: {}, fresh: [] })
  })
})

describe('special name colors', () => {
  const played = (rounds: PlayedRound[], of: 'taroker' | 'warot' = 'taroker') => tasksCounted({}, { game: of, rounds })
  const bot = (level: 'easy' | 'normal' | 'hard', archetype = 'tactical') => ({ level, archetype }) as Brain
  /** A round against hard computer players only, which is the one that counts. */
  const hard = (more: Partial<PlayedRound> = {}) => round({ vs: 'hard', bots: [bot('hard')], won: true, ...more })
  it('only count rounds in which everybody else was a Hard bot', () => {
    const did = { 'theme:fiery': 3 }
    expect(played([hard({ did, bots: [bot('hard'), bot('hard', 'builder'), bot('hard')] })])).toEqual({ 'fiery.0': 3, 'fiery.1': 1 })
    expect(played([hard({ did, bots: [bot('hard'), bot('normal')] })])).toEqual({})
    for (const vs of ['easy', 'normal', 'people'] as const) expect(played([round({ won: true, vs, did, bots: vs === 'people' ? [] : [bot(vs)] })]), vs).toEqual({})
    // With a person at the table it does not count either, however good the computer players are.
    expect(played([round({ won: true, vs: 'people', did, bots: [bot('hard')] })])).toEqual({})
  })
  it('a report from before they were named counts in Warot, where there is only one, and not in Taroker', () => {
    expect(tasksCounted({}, { game: 'warot', rounds: [round({ vs: 'hard', did: { 'killed:cups': 2 } })] })).toEqual({ 'cups.0': 2 })
    expect(played([round({ vs: 'hard', won: true, did: { 'theme:fiery': 3 } })])).toEqual({})
  })
  it('a Burden: its Tarots in rounds that were won, rounds won with one of them, and rounds won with its Burden on them', () => {
    expect(played([hard({ did: { 'theme:fiery': 3 } })])).toEqual({ 'fiery.0': 3, 'fiery.1': 1 })
    expect(played([hard({ did: { 'theme:hexed': 1, 'burden:plagued': 1 } })])).toEqual({ 'hexed.0': 1, 'hexed.1': 1, 'plagued.2': 1 })
    expect(played([hard({ won: false, did: { 'theme:fiery': 3, 'burden:fiery': 1 } })])).toEqual({})
  })
  it('a suit: cards it has killed and perks put on, also in rounds that were lost, and rounds won with one of it alive', () => {
    const did = { 'killed:cups': 4, 'put:cups': 2, 'alive:wands': 1, beaten: 9 }
    expect(played([hard({ won: false, did })], 'warot')).toEqual({ 'cups.0': 4, 'cups.1': 2 })
    expect(played([hard({ did, bots: [bot('hard', 'offensive')] })], 'warot')).toEqual({ 'cups.0': 4, 'cups.1': 2, 'wands.2': 1 })
  })
  it('the Champion: rounds against Hard Tactical bots, for two, and in tournaments of four or more', () => {
    expect(played([hard({ was: ['duel'] })], 'warot')).toEqual({ 'champion.0': 1, 'champion.1': 1 })
    expect(played([hard({ was: ['tournament4'] })], 'warot')).toEqual({ 'champion.0': 1, 'champion.2': 1 })
    expect(played([hard({ was: ['tournament4'], bots: [bot('hard', 'offensive')] })], 'warot')).toEqual({ 'champion.2': 1 })
    // A tournament of three is neither.
    expect(played([hard({ bots: [bot('hard', 'offensive')] })], 'warot')).toEqual({})
    expect(played([hard({ won: false, was: ['duel'] }), hard({ won: null, was: ['duel'] })], 'warot')).toEqual({})
    expect(played([hard({ was: ['duel', 'tournament4'] })], 'taroker')).toEqual({})
  })
  it('keep what was done before they got harder', () => {
    expect(tasksCounted({ 'fiery.0': 17, 'champion.1': 4 }, { game: 'taroker', rounds: [hard({ did: { 'theme:fiery': 2 } })] })).toEqual({ 'fiery.0': 19, 'fiery.1': 1, 'champion.1': 4 })
  })
  it('there are three things to do for each of the ten', () => {
    for (const { id, earnedIn, tasks } of NAME_COLORS) expect(tasks, id).toHaveLength(earnedIn === 'both' ? 1 : earnedIn === 'ranked' ? 0 : 3)
  })
  it('are sold once the tasks are done, for their price, and only once', () => {
    const done = { 'fiery.0': 50, 'fiery.1': 20, 'fiery.2': 30 }
    const unlock: Ask = { do: 'unlock', color: 'fiery' }
    expect(asked(rich(5000, { tasks: { ...done, 'fiery.2': 29 } }), unlock, around())[1].no).toBe('early')
    expect(asked(rich(2999, { tasks: done }), unlock, around())[1].no).toBe('poor')
    const [after] = asked(rich(3000, { tasks: done }), unlock, around())
    expect([after.tickets, after.colors]).toEqual([0, ['fiery']])
    expect(asked({ ...after, tickets: 9999 }, unlock, around())[1].no).toBe('unknown')
    expect(asked(after, { do: 'color', color: 'fiery' }, around())[0].color).toBe('fiery')
    expect(asked(after, { do: 'color', color: 'gold' }, around())[1].no).toBe('unknown')
  })
  it('Gold counts everything that was earned', () => expect(tasksOf(nameColorOf('gold')!, rich(99_999, { earned: 9999 }))[0].done).toBe(9999))
  it('Prismatic needs all five of one game, and some of each are not enough', () => {
    const prism = nameColorOf('prism')!
    const of = (game: 'taroker' | 'warot') => NAME_COLORS.filter(({ earnedIn }) => earnedIn === game).map(({ id }) => id)
    const unlock: Ask = { do: 'unlock', color: 'prism' }
    for (const game of GAMES) {
      const five = of(game)
      expect(five).toHaveLength(5)
      const other = of(game === 'taroker' ? 'warot' : 'taroker')
      const nearly = rich(20_000, { colors: [...five.slice(1), ...other.slice(1), 'gold'] })
      expect(tasksOf(prism, nearly)[0]).toMatchObject({ done: 4, times: 5 })
      expect(asked(nearly, unlock, around())[1].no).toBe('early')
      expect(asked(rich(20_000, { colors: five }), unlock, around())[0].colors).toContain('prism')
      // In each shop it says how far they are with the colors of that game.
      expect(GAMES.map((at) => tasksOf(prism, rich(0, { colors: five }), at)[0].done)).toEqual(GAMES.map((at) => (at === game ? 5 : 0)))
    }
  })
  it('the three Diamonds are not for sale', () => {
    for (const color of ['diamond', 'pinkd', 'blued']) expect(asked(rich(99_999), { do: 'unlock', color }, around())[1].no).toBe('unknown')
  })
})

describe('what a device sends', () => {
  const account = (): Account => newAccount('lock', NOW, DAY)
  const send = (to: Account, asks: [number, Ask][], device = 'aaaaaaaa', now = NOW, seed = 1) => answered(to, { device, asks }, now, luck(seed))
  it('the same request again does nothing, and is answered the same, whatever luck there would be now', () => {
    const buy: [number, Ask][] = [[1, { do: 'buy', pack: 'ritual', day: DAY }]]
    const [once, first] = send(account(), buy)
    const [twice, second] = send(once, buy, undefined, NOW + 5000, 99)
    expect(twice).toBe(once)
    expect(second).toEqual(first)
    expect(twice.profile.tickets).toBe(20)
  })
  it('a letter that was lost on the way comes again together with new ones', () => {
    const [once] = send(account(), [[1, game()], [2, game()]])
    const [after, { answers }] = send(once, [[1, game()], [2, game()], [3, game()]])
    expect(after.profile.earned).toBe(30)
    expect(answers.map(([n, { tickets }]) => [n, tickets!.finish])).toEqual([[1, 10], [2, 10], [3, 10]])
  })
  it('two devices each have their own numbers, and the order on the server counts', () => {
    const [one] = send(account(), [[1, { do: 'buy', pack: 'ritual', day: DAY }]], 'aaaaaaaa')
    const [two, { answers }] = send(one, [[1, { do: 'buy', pack: 'ritual', day: DAY }]], 'bbbbbbbb')
    expect(answers[0][1]).toEqual({ no: 'poor' })
    expect(two.profile.tickets).toBe(20)
  })
  it('a report from a room counts once', () => {
    const [once, { tickets }] = reported(account(), 'room.1.0', game({ end: ended(true, 'people') }), NOW)
    expect(tickets).toEqual({ finish: 10, win: 20, rival: 15 })
    expect(reported(once, 'room.1.0', game({ end: ended(true, 'people') }), NOW)[0]).toBe(once)
  })
  it('what makes no sense is refused, and holds up nothing that comes after it', () => {
    const letter = { id: 'a'.repeat(32), secret: 'b'.repeat(32), device: 'aaaaaaaa', asks: [[1, { do: 'steal' }], [2, { do: 'hello', day: DAY }], ['x', 1]] }
    const read = readLetter(letter)!
    expect(read.asks).toEqual([[1, null], [2, { do: 'hello', day: DAY }]])
    const [, { answers }] = answered(account(), read, NOW, luck(1))
    expect(answers).toEqual([[1, { no: 'unknown' }], [2, {}]])
    for (const wrong of [null, 7, {}, { ...letter, id: 'short' }, { ...letter, secret: undefined }, { ...letter, asks: Array(99).fill([1, {}]) }]) expect(readLetter(wrong)).toBeNull()
  })
  it('a game from a device is read strictly', () => {
    const read = readAsk({ do: 'played', played: { game: 'taroker', day: DAY, rounds: [{ vs: 'easy', won: true, used: { tarot: ['sun', 7] }, did: { points: 12, x: -4, y: 1e12 }, was: ['first'] }, { vs: 'nobody' }], end: { won: 'yes', vs: 'hard', bots: [{ level: 'hard', archetype: 'nobody' }] } } })
    expect(read).toEqual({ do: 'played', played: { game: 'taroker', day: DAY, rounds: [{ vs: 'easy', won: true, used: { tarot: ['sun'] }, did: { points: 12 }, was: ['first'] }], end: { won: false, vs: 'hard', bots: [], was: [] } } })
    expect(readAsk({ do: 'played', played: { game: 'chess', day: DAY, rounds: [] } })).toBeNull()
  })
  it('everything survives being stored', () => {
    const [after] = send(account(), [[1, { do: 'buy', pack: 'tarot2', day: DAY }], [2, game({ rounds: [round({ won: true, lanes: [[0, 1, 2]] })] })]])
    expect(JSON.parse(JSON.stringify(after))).toEqual(after)
  })
})

describe('what is new', () => {
  it('is not pointed out to somebody who has just begun, but to everybody from before, until they have looked', () => {
    expect(newProfile(NOW, DAY).seen).toBe(VERSION)
    const { seen: _, ...before } = newProfile(NOW, DAY)
    const account = upToDate({ ...newAccount('lock', NOW, DAY), profile: { ...before, tickets: 321 } as Profile })
    expect([account.profile.seen, account.profile.tickets]).toEqual(['', 321])
    const ask = readAsk({ do: 'seen', version: VERSION })!
    expect(asked(account.profile, ask, around())[0]).toEqual({ ...account.profile, seen: VERSION })
    expect(readAsk({ do: 'seen', version: 7 })).toBeNull()
    // A device whose copy is from before is told as well.
    expect((before as Profile).seen).not.toBe(VERSION)
  })
  it('the red mark: bounties nobody has looked at, and games since the last visit to the shop', () => {
    const before = { ...newProfile(NOW, DAY), stats: asked(newProfile(NOW - 864e5, DAY), game({ end: ended(true) }), around())[0].stats }
    expect([before.looked.bounties < before.board.day, gamesIn(before) - before.looked.shop]).toEqual([true, 1])
    const [board] = asked(before, readAsk({ do: 'looked', at: 'bounties', day: DAY })!, around())
    const [both] = asked(board, readAsk({ do: 'looked', at: 'shop', day: DAY })!, around())
    expect(both.looked).toEqual({ bounties: DAY, shop: 1 })
    expect(asked(both, { do: 'looked', at: 'shop', day: DAY }, around())[0]).toBe(both)
    const [next] = asked(both, { do: 'hello', day: DAY + 1 }, around({ now: NOW + 864e5 }))
    expect(next.looked.bounties < next.board.day).toBe(true)
    expect(readAsk({ do: 'looked', at: 'the moon', day: DAY })).toBeNull()
  })
})

describe('a profile from before all this', () => {
  it('keeps everything it has, and gets what is new', () => {
    const full = rich(777, {
      earned: 4321, cards: { 'tarot:sun': 2, 'perk:lamb': 3 }, colors: ['fiery'], color: 'fiery', tasks: { 'fiery.0': 20, 'cups.0': 99 },
      looks: { own: ['golden:tarot:sun', 'golden:wtarot:sun'], worn: { 'tarot:sun': 'golden' }, fresh: [] },
      board: { ...newBoard(DAY), counts: { 'taroker-easy': 1 }, paid: ['taroker-easy'] },
    })
    const { weekly: _w, dayPacks: _d, looked: _l, looks: { fresh: _f, ...looks }, ...rest } = full
    const old = { ...rest, looks } as unknown as Profile
    const now = completed(JSON.parse(JSON.stringify(old)))
    expect(now).toMatchObject(JSON.parse(JSON.stringify(old)))
    expect(now).toMatchObject({ weekly: newWeek(DAY), dayPacks: 0, looked: { bounties: 0, shop: 0 } })
    // Only the one that was never put on gets the mark.
    expect(now.looks.fresh).toEqual(['golden:wtarot:sun'])
    expect(completed(now)).toEqual(now)
    expect(asked(now, { do: 'color', color: 'fiery' }, around())[0].color).toBe('fiery')
  })
})
