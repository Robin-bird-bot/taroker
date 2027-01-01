import { STAND_IN, type Brain } from '../../../engine/brains'
import { isJoker, sameCard, type PlayingCard } from '../../../engine/cards'
import { random, shuffle, type Seed } from '../../../engine/random'
import { isFace } from '../cards'
import { spellText } from '../goods'
import type { LogEntry } from '../log'
import { other, type Lane } from '../state'
import type { WarotView } from '../view'
import { mindOf, type Mind } from './mind'
import { notice, NO_HABITS, type Habits, type Placed } from './reading'
import type { Traits } from './style'

/**
 * What a bot keeps in its head. It is not part of the game state, because that is what other players' views
 * are made from. It is plain data, so it can be saved next to the game. Everything with a question mark is missing in
 * games saved before there were spells.
 */
export interface Memory {
  seed: Seed
  /** How well it thinks, and how it likes to play. */
  brain?: Brain
  /** Traits of its own instead of those of its archetype. */
  traits?: Traits
  /** Stays the same for the whole game: what a creature of habit always does. */
  habit?: number
  /** The other player's cards in play that it still remembers, by lane. */
  known: Record<Lane, PlayingCard>
  /** The top of their discard pile, which a Necromancer can bring back face down. */
  top: PlayingCard | null
  /** How much of the log it has read. */
  read: number
  /** The keys of its own cards in play that the other one has seen. */
  shown?: string[]
  /** Lanes of the other one with a card that no spell can touch: one has been tried. */
  immune?: Lane[]
  /** Whether the first turn of the round has begun. */
  isPlaying?: boolean
  /** What spells did to the numbers of the other one's face-down cards, for how many more of their turns. */
  changed?: Record<Lane, { attack: number; defense: number; turns: number | null }[]>
  /** Cards it knows that were sent back to the other one's hand. */
  returned?: PlayingCard[]
  /** How each of the other one's cards in play came to lie there. */
  placed?: Record<Lane, Placed>
  /** Cards it knows that changed places since: each of them is in one of these lanes. */
  among?: { cards: PlayingCard[]; lanes: Lane[] }
  /** What the other one usually does, as far as it has shown in this game. */
  habits?: Habits
}

export const newMemory = (seed: Seed, brain: Brain = STAND_IN): Memory => ({ seed, brain, habit: seed, known: {}, top: null, read: 0, shown: [], immune: [], changed: {}, returned: [] })

/** Perks that only do something to the card in a lane. After any other one, a different card is there. */
const KEEPS_CARD: (string | undefined)[] = ['bodyguard', 'shield-pack', 'taunt', 'time-bomb']

/** Takes in what just happened. Call it for every new view, so the bot sees each card that is shown. */
export function watch(memory: Memory, view: WarotView, { recall, mixed, notices }: Pick<Mind, 'recall' | 'mixed' | 'notices'> = mindOf(memory)): Memory {
  const { you } = view
  const them = other(you)
  let known = { ...memory.known }
  let shown = [...(memory.shown ?? [])]
  let immune = [...(memory.immune ?? [])]
  let changed = { ...memory.changed }
  let returned = [...(memory.returned ?? [])]
  let placed = { ...memory.placed }
  let isPlaying = memory.isPlaying ?? false
  let among = { cards: [...(memory.among?.cards ?? [])], lanes: [...(memory.among?.lanes ?? [])] }
  let { seed } = memory

  /** Another card lies there now, or the same one is not what it was. */
  const forget = (lane: Lane) => {
    delete known[lane]
    delete changed[lane]
    delete placed[lane]
    immune = immune.filter((at) => at !== lane)
    among.lanes = among.lanes.filter((at) => at !== lane)
  }
  const forgetAll = () => {
    ;[known, changed, immune, placed, among] = [{}, {}, [], {}, { cards: [], lanes: [] }]
  }
  /** Cards that a spell or the weather changed, or put in the place of others. */
  const takeIn = (entry: Extract<LogEntry, { type: 'cast' | 'weather' }>) => {
    for (const { seat, lane, to } of entry.changed ?? []) {
      if (lane === null) continue
      if (seat === you) shown = shown.filter((key) => key !== view.laneKeys[lane])
      else {
        const was = known[lane]
        forget(lane)
        if (to) known[lane] = to
        // One that was swapped is in their hand now. One that was turned into another is not.
        if (was) returned.push(was)
      }
    }
  }
  /** Whether the other one knows about a face card of this player. */
  const hasShownFace = () => view.players[you].lanes.some((held, lane) => held?.card && !isJoker(held.card) && isFace(held.card.rank) && (held.open || shown.includes(view.laneKeys[lane]!)))
  /** Their cards change places. Those that lie open are seen anyway. */
  const mixUp = () => {
    const cards = [...Object.values(known), ...among.cards]
    forgetAll()
    const lanes = (view.players[them]?.lanes ?? []).flatMap((held, lane) => (held ? [lane] : []))
    if (mixed === 'among') among = { cards, lanes }
    if (mixed === 'confused') for (const [i, lane] of shuffle(lanes, Math.floor(chance() * 2 ** 31))[0].entries()) if (cards[i]) known[lane] = cards[i]
  }
  const chance = () => {
    let value: number
    ;[value, seed] = random(seed)
    return value
  }

  for (const entry of view.log.slice(memory.read)) {
    switch (entry.type) {
      case 'round':
        forgetAll()
        ;[shown, returned, isPlaying] = [[], [], false]
        break
      case 'shuffled':
        if (entry.seat === them) mixUp()
        else shown = []
        break
      // Whatever the other player used is not what it was, or is gone.
      case 'ability':
        if (entry.seat === them) forget(entry.lane)
        break
      case 'perk':
      case 'turnedBack':
        if (entry.seat === them && entry.lane !== null && !KEEPS_CARD.includes(entry.type === 'perk' ? entry.perk?.id : undefined)) forget(entry.lane)
        break
      case 'swap':
        if (entry.seat !== them) break
        forget(entry.lane)
        if (memory.top) known[entry.lane] = memory.top
        break
      case 'play':
        if (entry.seat !== them) break
        forget(entry.lane)
        placed[entry.lane] = { isLate: isPlaying, isHunting: hasShownFace(), waited: 0 }
        break
      case 'weather':
        takeIn(entry)
        break
      case 'cast': {
        takeIn(entry)
        for (const { seat, lane } of entry.shrugged ?? []) if (seat === them && !immune.includes(lane)) immune.push(lane)
        const { attack, strength = 0, turns = null } = spellText(entry.spell)
        if (!attack && !strength) break
        for (const { seat, lane } of entry.hits) if (seat === them) changed[lane] = [...(changed[lane] ?? []), { attack: attack ?? strength, defense: strength, turns }]
        break
      }
      case 'turn': {
        isPlaying = true
        if (entry.seat === you) {
          for (const lane of Object.keys(changed).map(Number)) changed[lane] = changed[lane].flatMap((one) => (one.turns === null ? [one] : one.turns > 1 ? [{ ...one, turns: one.turns - 1 }] : []))
          break
        }
        // Their turn begins, so one of its own is over.
        placed = Object.fromEntries(Object.entries(placed).map(([lane, one]) => [lane, { ...one, waited: one.waited + 1 }]))
        for (const lane of Object.keys(known)) if (chance() >= recall) delete known[+lane]
        if (returned.length > 0) returned = returned.filter(() => chance() < recall)
        break
      }
    }
  }
  if (view.pending && 'shown' in view.pending) {
    for (const { seat, lane, card, lost } of view.pending.shown) {
      if (typeof lane !== 'number' || !card || lost) continue
      if (seat === them) known[lane] = card
      else if (view.laneKeys[lane] && view.pending.type !== 'choice' && !shown.includes(view.laneKeys[lane])) shown.push(view.laneKeys[lane])
    }
  }
  view.players[them]?.lanes.forEach((held, lane) => {
    if (!held) forget(lane)
    else if (held.card) known[lane] = held.card
  })
  shown = shown.filter((key) => view.laneKeys.includes(key))
  // Whatever has turned up again, or is dead, is not somewhere among them any more.
  const isSeen = (card: PlayingCard) => [...Object.values(known), ...(view.players[them]?.lost ?? [])].some((one) => one && sameCard(one, card))
  among.cards = among.cards.filter((card) => !isSeen(card)).slice(0, among.lanes.filter((lane) => !known[lane]).length)
  const habits = notices ? notice(memory.habits ?? NO_HABITS, memory.known, known, placed) : undefined
  return { ...memory, seed, known, top: view.players[them]?.lost.at(-1) ?? null, read: view.log.length, shown, immune, changed, returned, placed, isPlaying, among, ...(habits && { habits }) }
}
