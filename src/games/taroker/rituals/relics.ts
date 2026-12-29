import { shuffle } from '../../../engine/random'
import { canPlayAlone, playAlone } from '../altar'
import { cure } from '../burdens/stacks'
import { keyOf } from '../cards'
import { constellation, CONSTELLATION_IDS, type ConstellationId } from '../constellations'
import { drawCards, drawRituals, drawTarots, dropCards, handsPerTurn, payTarots, refill, takeIn } from '../drawing'
import { placesIn } from '../settings'
import { noteRitual, withPlayer, type TarokerState } from '../state'
import { soon, type Task } from '../tasks'
import { ask } from './asking'
import type { RitualEffect } from './effect'

/** Another Constellation takes over for everyone, with everything it changes about the round. */
function changeSky(state: TarokerState, sky: ConstellationId): TarokerState {
  const old = constellation(state.constellation)
  const now = constellation(sky)
  const plays = (now.extraPlays ?? 0) - (old.extraPlays ?? 0)
  let next: TarokerState = { ...state, constellation: sky }
  for (const seat of state.inRound) {
    next = withPlayer(next, seat, (player) => ({ handsLeft: Math.max(player.handsLeft + plays * handsPerTurn(player), Math.min(player.handsLeft, 1)) }))
    if ((now.extraCards ?? 0) > (old.extraCards ?? 0)) next = refill(next, seat)
    next = drawTarots(next, seat, now.extraTarots ?? 0)
  }
  return next
}
/** Makes sure there are enough Constellations left to look at. */
function enoughSkies(state: TarokerState, count: number): TarokerState {
  if (state.constellationDeck.length >= count) return state
  const won = state.players.flatMap((player) => player.constellations)
  const [more, seed] = shuffle(CONSTELLATION_IDS.filter((id) => id !== state.constellation && !won.includes(id) && !state.constellationDeck.includes(id)), state.seed)
  return { ...state, seed, constellationDeck: [...state.constellationDeck, ...more] }
}

export const RELICS: Record<number, RitualEffect> = {
  /* Chance */ 59: {
    notOffered: true,
    enters(state, seat) {
      let next = withPlayer(state, seat, ({ active, usedRituals }) => ({ active: active.filter(({ id }) => id !== 59), usedRituals: [...usedRituals, 59] }))
      next = noteRitual(next, seat, 59, 'opened')
      const before = next.players[seat].rituals.length
      next = drawRituals(next, seat, 2)
      const drawn = next.players[seat].rituals.slice(before)
      let free = placesIn(next) - next.players[seat].active.length
      const tasks: Task[] = []
      for (const id of drawn) {
        // What cannot be played on its own, or has no place left, stays in the hand.
        if (free <= 0 || !canPlayAlone(next, seat, id)) continue
        free--
        next = playAlone(next, seat, id, 59)
        tasks.push({ do: 'enter', seat, ritual: id, isAgain: false })
      }
      return soon(next, ...tasks)
    },
  },
  /* Undeath */ 60: {
    offersDiscards: true,
    chosen(state, { seat }, [picked]) {
      const [task, ...todo] = state.todo
      if (task?.do !== 'drawRest') return state
      if (picked === 'draw') return { ...state, todo: [{ ...task, fromPile: true }, ...todo] }
      const at = state.soFar.discards - 1
      const card = state.players[seat].discards[at]
      const next = withPlayer(state, seat, ({ discards }) => ({ discards: discards.filter((_, i) => i !== at) }))
      return takeIn(
        noteRitual({ ...next, soFar: { ...state.soFar, discards: at }, todo: [{ ...task, left: task.left - 1 }, ...todo] }, seat, 60, 'gave', { cards: 1, own: { cards: [card] } }),
        seat,
        [card],
      )
    },
  },
  /* Foresight */ 61: {
    enters: (state, seat) => {
      const cards = state.players[seat].hand.map(keyOf)
      return ask(state, seat, 61, 'hand', cards, [0, cards.length])
    },
    chosen: (state, { seat }, picks) => drawCards(noteRitual(dropCards(state, seat, picks), seat, 61, 'chose', { cards: picks.length }), seat, picks.length),
  },
  /* Time */ 62: {
    enters(state, seat) {
      const { draw } = state.players[seat]
      const each = Math.min(4, Math.floor(draw.length / 2))
      const cards = each > 0 ? [...draw.slice(0, each), ...draw.slice(-each)].map(keyOf) : []
      return ask(state, seat, 62, 'deck', cards, [cards.length, cards.length])
    },
    chosen(state, { seat }, picks) {
      const each = picks.length / 2
      const next = withPlayer(state, seat, ({ draw }) => {
        const inOrder = picks.map((key) => draw.find((card) => keyOf(card) === key)!)
        return { draw: [...inOrder.slice(0, each), ...draw.slice(each, -each), ...inOrder.slice(each)] }
      })
      return noteRitual(next, seat, 62, 'chose')
    },
  },
  /* Swiftness */ 63: {
    handsPerTurn: 2,
    // With only one play there is no turn to give up, so nothing changes.
    enters: (state, seat) =>
      withPlayer(state, seat, ({ handsLeft, discardsLeft }) => (handsLeft > 1 ? { handsLeft: handsLeft * 2 - 2, discardsLeft: discardsLeft + 1 } : {})),
  },
  /* Restriction */ 64: { reading: { four: true } },
  /* Shadows */ 65: { faceDown: true },
  /* Fortune */ 66: { roundEnds: (state, seat) => payTarots(state, seat, 66, 2) },
  /* Choice */ 67: {
    drawsSpare: true,
    chosen: (state, { seat }, picks) => noteRitual(dropCards(state, seat, picks), seat, 67, 'chose', { cards: 1 }),
  },
  /* Expansion */ 68: { holds: 2, enters: refill },
  /* Stars */ 69: {
    enters(state, seat) {
      const next = enoughSkies(state, 3)
      return ask(next, seat, 69, 'constellations', next.constellationDeck.slice(0, 3))
    },
    chosen(state, { seat, options }, [picked]) {
      const sky = picked as ConstellationId
      const others = options.filter((id) => id !== picked) as ConstellationId[]
      const constellationDeck = [...state.constellationDeck.slice(options.length), ...others]
      return changeSky(noteRitual({ ...state, constellationDeck }, seat, 69, 'chose', { constellation: sky }), sky)
    },
  },
  /* Protection */ 70: { protects: () => true },
  /* Purity */ 245: {
    aboutBurdens: true,
    isIdle: ({ players }, seat) => players[seat].burdens.length === 0,
    enters: (state, seat, isAgain) => (isAgain ? state : cure(state, seat, 245)),
  },
}
