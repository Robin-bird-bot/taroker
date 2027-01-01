import { shuffle } from '../../../engine/random'
import { itemText } from '../goods'
import { warot, type WarotAction } from '../rules'
import { other, type ItemChoice, type WarotState } from '../state'
import type { WarotView } from '../view'
import type { Guess } from './imagine'
import type { Memory } from './memory'
import { worthOf } from './position'
import { appealOf, placed, worthAfter } from './rollout'
import { guessesOf, settled } from './trying'
import { itemStrength, tarotInARound } from './strength'

/*
 * What is decided before the first turn of a round: which War items to use, and which cards to put down. Both are tried in
 * some guesses of the other hand. What turns out best there is taken.
 */

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const ok = (state: WarotState, action: WarotAction): WarotState | null => {
  const result = warot.applyAction(state, action)
  return result.ok ? result.state : null
}

/** Every way to take so many of these. */
const setsOf = <T>(list: T[], count: number): T[][] =>
  count === 0 ? [[]] : list.flatMap((one, i) => setsOf(list.slice(i + 1), count - 1).map((rest) => [one, ...rest]))

/** With more cards than this in the hand, only the best of them are thought about. */
const LOOKED_AT = 6
/** Different ways to lay the same cards. */
const ORDERS = 8

/** The next opening card, and where it goes. */
export function openingCard(view: WarotView, memory: Memory, count: number, isCreature = false): { action: WarotAction; memory: Memory } {
  const seat = view.you
  const missing = view.opening[seat] - view.players[seat].lanes.filter(Boolean).length
  // The other one puts theirs down first. Nobody sees which they are.
  const guesses = guessesOf(view, memory, count).map((guess): Guess => {
    let { state } = guess
    while (warot.waitingFor(state).includes(other(seat))) {
      const { hand, lanes } = state.players[other(seat)]
      const [best] = hand.toSorted((a, b) => appealOf(state, other(seat), b) - appealOf(state, other(seat), a))
      const next = best && ok(state, { type: 'play', seat: other(seat), card: best.key, lane: lanes.indexOf(null) })
      if (!next) break
      state = next
    }
    return { ...guess, state }
  })
  const free = view.players[seat].lanes.flatMap((held, lane) => (held ? [] : [lane]))
  const [{ state }] = guesses
  const cards = state.players[seat].hand.toSorted((a, b) => appealOf(state, seat, b) - appealOf(state, seat, a)).slice(0, LOOKED_AT).map(({ key }) => key)
  const worth = (set: string[], lanes: number[]) =>
    mean(guesses.map((guess) => {
      let now: WarotState | null = guess.state
      for (const [i, card] of set.entries()) now = now && ok(now, { type: 'play', seat, card, lane: lanes[i] })
      if (!now) return 0
      const after = settled(now, guess.known, 1)
      return worthOf(after.state, seat, after.known)
    }))
  const best = <T>(list: T[], value: (one: T) => number): T => list.map((one) => ({ one, value: value(one) })).reduce((a, b) => (b.value > a.value ? b : a)).one

  const set = best(setsOf(cards, Math.min(missing, cards.length)), (one) => worth(one, free))
  let { seed } = memory
  const orders = Array.from({ length: ORDERS }, () => {
    let lanes: number[]
    ;[lanes, seed] = shuffle(free, seed)
    return lanes
  })
  let lanes = missing > 0 && free.length > 1 ? best(orders, (one) => worth(set, one)) : free
  if (isCreature && free.length > 1) {
    // The strong one always in the same lane. It goes first.
    const row = view.players[seat].lanes.length
    const favourite = Math.abs(memory.habit ?? 0) % row
    lanes = free.toSorted((a, b) => ((a - favourite + row) % row) - ((b - favourite + row) % row))
    set.sort((a, b) => cards.indexOf(a) - cards.indexOf(b))
  }
  return { action: { type: 'play', seat, card: set[0], lane: lanes[0] }, memory: { ...memory, seed } }
}

/** So many turns are played on, to see what a Battlefield does. */
const TURNS = 6
/** How many of the possible choices are looked at a second time. */
const CLOSER = 4
/** How much what usually comes of an item counts next to what it looks like now: as much as so many guesses. */
const EXPERIENCE = 6

/**
 * Which War items to use. One that looks better now than it usually is gets used, and the others are kept. What they usually
 * are worth comes from the balance test, and that test can also force a bot to use what it has.
 */
export function chosenItems(view: WarotView, memory: Memory, count: number, isForced = false): { action: WarotAction; memory: Memory } {
  const { you: seat, arming } = view
  const { most, choices } = arming!
  const all = guessesOf(view, memory, count * 2)
  const after = ({ state, known }: Guess, items: ItemChoice[], turns: number): number | null => {
    const armed = ok(state, { type: 'arm', seat, items })
    const down = armed && placed(armed)
    return down && worthAfter(settled(down, known, 1), seat, turns)
  }
  const plain = new Map<Guess, Record<number, number | null>>()
  const without = (guess: Guess, turns: number) => {
    const known = plain.get(guess) ?? {}
    plain.set(guess, known)
    return (known[turns] ??= after(guess, [], turns))
  }
  /** How much better things are with it, on average. */
  const gain = (choice: ItemChoice, guesses: Guess[]) => {
    const turns = itemText(choice.item).kind === 'battlefield' ? TURNS : 0
    const values = guesses.flatMap((guess) => {
      const [now, then] = [without(guess, turns), after(guess, [choice], turns)]
      return now === null || then === null ? [] : [then - now]
    })
    return values.length > 0 ? mean(values) : 0
  }
  // What a Tarot is good for hardly shows before the first turn. So what it usually does in a round counts as well.
  const first = choices.map((choice) => ({ choice, gain: gain(choice, all.slice(0, count)) + (choice.tarot ? tarotInARound(choice.tarot) : 0) })).sort((a, b) => b.gain - a.gain)
  // The best way to use each of them.
  const ways = first.filter(({ choice }, i) => first.findIndex((one) => one.choice.item === choice.item) === i)
  const close = ways.map((way, i) => (i < CLOSER ? { ...way, gain: (way.gain + gain(way.choice, all.slice(count)) + (way.choice.tarot ? tarotInARound(way.choice.tarot) : 0)) / 2 } : way))
  const isLate = Math.min(...view.players.map(({ cardsInDeck }) => cardsInDeck)) < view.settings.hand
  const picked: ItemChoice[] = []
  const good = close
    .map(({ choice, gain }) => {
      const usual = itemStrength(choice.item)
      return { choice, usual, gain: (gain * count * 2 + usual * EXPERIENCE) / (count * 2 + EXPERIENCE) }
    })
    .filter(({ gain, usual }) => isForced || gain > Math.max(0.002, isLate ? 0 : usual * 0.6))
    .sort((a, b) => b.gain - a.gain)
  for (const { choice } of good) {
    const isField = itemText(choice.item).kind === 'battlefield'
    if (picked.length < most && !(isField && picked.some(({ item }) => itemText(item).kind === 'battlefield'))) picked.push(choice)
  }
  return { action: { type: 'arm', seat, items: picked }, memory: { ...memory, seed: memory.seed + 1 } }
}
