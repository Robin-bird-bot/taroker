import { canPlayAlone, playAlone } from '../altar'
import { cure } from '../burdens/stacks'
import { keyOf } from '../cards'
import type { ConstellationId } from '../constellations'
import { drawCards, drawRituals, dropCards, payTarots, refill, takeIn } from '../drawing'
import { placesIn } from '../settings'
import { lookAhead, putBack } from '../skies'
import { noteRitual, withPlayer } from '../state'
import { soon, type Task } from '../tasks'
import { changeSky } from '../underSky'
import { ask } from './asking'
import type { Copy, RitualEffect } from './effect'

export const relics = (of: Copy): Record<number, RitualEffect> => ({
  /* Chance */ [of(59)]: {
    notOffered: true,
    enters(state, seat) {
      let next = withPlayer(state, seat, ({ active, usedRituals }) => ({ active: active.filter(({ id }) => id !== of(59)), usedRituals: [...usedRituals, of(59)] }))
      next = noteRitual(next, seat, of(59), 'opened')
      const before = next.players[seat].rituals.length
      next = drawRituals(next, seat, 2)
      const drawn = next.players[seat].rituals.slice(before)
      let free = placesIn(next) - next.players[seat].active.length
      const tasks: Task[] = []
      for (const id of drawn) {
        // What cannot be played on its own, or has no place left, stays in the hand.
        if (free <= 0 || !canPlayAlone(next, seat, id)) continue
        free--
        next = playAlone(next, seat, id, of(59))
        tasks.push({ do: 'enter', seat, ritual: id, isAgain: false })
      }
      return soon(next, ...tasks)
    },
  },
  /* Undeath */ [of(60)]: {
    once: true,
    offersDiscards: true,
    chosen(state, { seat }, [picked]) {
      const [task, ...todo] = state.todo
      if (task?.do !== 'drawRest') return state
      if (picked === 'draw') return { ...state, todo: [{ ...task, fromPile: true }, ...todo] }
      const at = state.soFar.discards - 1
      const card = state.players[seat].discards[at]
      const next = withPlayer(state, seat, ({ discards }) => ({ discards: discards.filter((_, i) => i !== at) }))
      return takeIn(
        noteRitual({ ...next, soFar: { ...state.soFar, discards: at }, todo: [{ ...task, left: task.left - 1 }, ...todo] }, seat, of(60), 'gave', { cards: 1, own: { cards: [card] } }),
        seat,
        [card],
      )
    },
  },
  /* Foresight */ [of(61)]: {
    enters: (state, seat) => {
      const cards = state.players[seat].hand.map(keyOf)
      return ask(state, seat, of(61), 'hand', cards, [0, cards.length])
    },
    chosen: (state, { seat }, picks) => drawCards(noteRitual(dropCards(state, seat, picks), seat, of(61), 'chose', { cards: picks.length }), seat, picks.length),
  },
  /* Time */ [of(62)]: {
    enters(state, seat) {
      const { draw } = state.players[seat]
      const each = Math.min(4, Math.floor(draw.length / 2))
      const cards = each > 0 ? [...draw.slice(0, each), ...draw.slice(-each)].map(keyOf) : []
      return ask(state, seat, of(62), 'deck', cards, [cards.length, cards.length])
    },
    chosen(state, { seat }, picks) {
      const each = picks.length / 2
      const next = withPlayer(state, seat, ({ draw }) => {
        const inOrder = picks.map((key) => draw.find((card) => keyOf(card) === key)!)
        return { draw: [...inOrder.slice(0, each), ...draw.slice(each, -each), ...inOrder.slice(each)] }
      })
      return noteRitual(next, seat, of(62), 'chose')
    },
  },
  /* Swiftness */ [of(63)]: {
    once: true,
    handsPerTurn: 2,
    // With only one play there is no turn to give up, so nothing changes.
    enters: (state, seat) =>
      withPlayer(state, seat, ({ handsLeft, discardsLeft }) => (handsLeft > 1 ? { handsLeft: handsLeft * 2 - 2, discardsLeft: discardsLeft + 1 } : {})),
  },
  /* Restriction */ [of(64)]: { once: true, reading: { four: true } },
  /* Shadows */ [of(65)]: { once: true, faceDown: true },
  /* Fortune */ [of(66)]: { roundEnds: (state, seat) => payTarots(state, seat, of(66), 2) },
  /* Choice */ [of(67)]: {
    once: true,
    drawsSpare: true,
    chosen: (state, { seat }, picks) => noteRitual(dropCards(state, seat, picks), seat, of(67), 'chose', { cards: 1 }),
  },
  /* Expansion */ [of(68)]: { holds: 2, enters: refill },
  /* Stars */ [of(69)]: {
    enters(state, seat) {
      const [skies, next] = lookAhead(state, 3)
      return ask(next, seat, of(69), 'constellations', skies)
    },
    chosen(state, { seat, options }, [picked]) {
      const sky = picked as ConstellationId
      const others = options.filter((id) => id !== picked) as ConstellationId[]
      const skies = { ...others.reduce(putBack, state.skies), last: sky }
      return changeSky(noteRitual({ ...state, skies }, seat, of(69), 'chose', { constellation: sky }), sky)
    },
  },
  /* Protection */ [of(70)]: { once: true, protects: () => true },
  /* Purity */ [of(245)]: {
    aboutBurdens: true,
    isIdle: ({ players }, seat) => players[seat].burdens.length === 0,
    enters: (state, seat, isAgain) => (isAgain ? state : cure(state, seat, of(245))),
  },
})
