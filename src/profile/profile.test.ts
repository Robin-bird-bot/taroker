import { describe, expect, it } from 'vitest'
import { GAMES, VERSION } from '../data'
import texts from '../data/bounties.json'
import { random } from '../engine/random'
import { answered, newAccount, readLetter, reported, upToDate, type Account } from './account'
import { bountiesOf, counted, isDone, newBoard, ruleFor, type DayBounty } from './bounties'
import { NAME_COLORS, nameColorOf, tasksCounted, tasksOf } from './colors'
import { endAgainst, type Played, type PlayedRound, type Rival } from './played'
import { asked, copiesOf, newProfile, readAsk, type Around, type Ask, type Profile } from './profile'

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
  it('sells nothing that is sold out or not there', () => {
    const profile = rich(9999)
    for (const pack of ['look', 'nothing']) expect(asked(profile, buy(pack), around())).toEqual([profile, { no: 'unknown' }])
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
    expect(after.looks).toEqual({ own: ['golden:tarot:sun'], worn: {} })
    const [worn] = asked(after, { do: 'wear', card: 'tarot:sun', look: 'golden' }, around())
    expect(worn.looks.worn).toEqual({ 'tarot:sun': 'golden' })
    expect(asked(worn, { do: 'wear', card: 'tarot:tower', look: 'golden' }, around())[1].no).toBe('unknown')
    expect(asked(worn, { do: 'wear', card: 'tarot:sun', look: null }, around())[0].looks.worn).toEqual({})
  })
})

describe('special name colors', () => {
  const played = (rounds: PlayedRound[], of: 'taroker' | 'warot' = 'taroker') => tasksCounted({}, { game: of, rounds })
  it('count Tarots of a Burden in rounds that were won, but not against easy computer players', () => {
    const did = { 'theme:fiery': 3 }
    expect(played([round({ won: true, vs: 'normal', did })])).toEqual({ 'fiery.0': 3, 'fiery.1': 1 })
    expect(played([round({ won: true, vs: 'people', did })])).toEqual({ 'fiery.0': 3, 'fiery.1': 1 })
    expect(played([round({ won: true, vs: 'easy', did }), round({ won: false, vs: 'hard', did })])).toEqual({})
  })
  it('count cards that died by a suit, against anybody and also in rounds that were lost', () => {
    expect(played([round({ did: { 'killed:cups': 4, beaten: 9 } }), round({ won: true, did: { 'killed:cups': 2, 'killed:wands': 1 } })], 'warot')).toEqual({ 'cups.0': 6, 'wands.0': 1 })
  })
  it('the Champion only counts rounds won against hard computer players, and games for two on their own', () => {
    const rounds = [round({ won: true, vs: 'hard', was: ['duel'] }), round({ won: true, vs: 'hard' }), round({ won: false, vs: 'hard', was: ['duel'] }), round({ won: true, vs: 'normal', was: ['duel'] }), round({ won: true, vs: 'people', was: ['duel'] })]
    expect(played(rounds, 'warot')).toEqual({ 'champion.0': 2, 'champion.1': 1 })
    expect(played(rounds, 'taroker')).toEqual({})
  })
  it('are sold once the tasks are done, for their price, and only once', () => {
    const done = { 'fiery.0': 20, 'fiery.1': 10 }
    const unlock: Ask = { do: 'unlock', color: 'fiery' }
    expect(asked(rich(5000, { tasks: { ...done, 'fiery.1': 9 } }), unlock, around())[1].no).toBe('early')
    expect(asked(rich(2999, { tasks: done }), unlock, around())[1].no).toBe('poor')
    const [after] = asked(rich(3000, { tasks: done }), unlock, around())
    expect([after.tickets, after.colors]).toEqual([0, ['fiery']])
    expect(asked({ ...after, tickets: 9999 }, unlock, around())[1].no).toBe('unknown')
    expect(asked(after, { do: 'color', color: 'fiery' }, around())[0].color).toBe('fiery')
    expect(asked(after, { do: 'color', color: 'gold' }, around())[1].no).toBe('unknown')
  })
  it('Gold counts everything that was earned, and Prismatic the eleven others', () => {
    const gold = nameColorOf('gold')!
    expect(tasksOf(gold, rich(99_999, { earned: 9999 }))[0].done).toBe(9999)
    const eleven = NAME_COLORS.filter(({ id, price }) => price !== null && id !== 'prism').map(({ id }) => id)
    expect(eleven).toHaveLength(11)
    const [task] = tasksOf(nameColorOf('prism')!, rich(0, { colors: eleven.slice(1) }))
    expect([task.done, task.times]).toEqual([10, 11])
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
})
