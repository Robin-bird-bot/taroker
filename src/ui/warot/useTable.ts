import { useState } from 'react'
import type { WarotAction } from '../../games/warot/rules'
import type { TarotId } from '../../games/warot/state'
import { sound } from '../feel/sound'
import { act, arrangeHand } from './store'
import {
  aimAction, chooseAction, handAction, nextLane, NOTHING, tableData, type Selection, type Side, type Spot, type TableActions, type TableData, type WarotScene,
} from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: WarotScene,
  busy: boolean,
  order: string[],
  others: Pick<TableActions, 'openPanel' | 'openTarots' | 'next'>,
): { data: TableData; actions: TableActions } {
  const turn = [view.round, view.phase, view.turns, view.pending?.type].join()
  const [chosen, choose] = useState({ turn, selection: NOTHING })
  const setSelection = (next: Selection) => choose({ turn, selection: next })
  // Whatever was picked is put back when the turn ends. The other player's opening cards change nothing.
  const isHeld = (key: string | null) => key === null || view.hand.some((held) => held.key === key)
  const { selection: last } = chosen
  const selection = chosen.turn === turn && !busy && isHeld(last.hand) && isHeld(last.held) ? last : NOTHING
  const pickOnly = (change: Partial<Selection>) => {
    const isPicked = Object.values(change).some((value) => value !== null)
    if (isPicked) sound.pick(change.lane === undefined ? 2 : 3)
    else if (selection !== NOTHING) sound.drop()
    setSelection({ ...NOTHING, ...change })
  }

  const move = (action: WarotAction | undefined) => {
    if (busy || !action) return false
    setSelection(NOTHING)
    return act(action)
  }
  const { you } = view
  const { asksDraw } = view.players[you]
  const place = (card: string, side: Side, lane: number) => move(handAction(view, card, side, lane))
  /** Answers a Tarot or a perk that asks for a lane or a card. Anything else that is clicked meanwhile does nothing. */
  const answers = view.pending?.type === 'aim' ? aimAction : view.pending?.type === 'choice' ? chooseAction : null
  const answer = (action: WarotAction | undefined) => {
    if (action) sound.pick(4)
    else sound.drop()
    move(action)
  }

  return {
    data: tableData(view, selection, order, busy),
    actions: {
      ...others,
      arrange: arrangeHand,
      pick: (id) => {
        if (busy) return
        if (answers) return answer(answers(view, { card: id }))
        if (view.phase !== 'placing') return pickOnly({ hand: selection.hand === id ? null : id })
        const lane = nextLane(view, selection)
        if (lane !== null) place(id, 'you', lane)
      },
      quickPlace: (id) => {
        const lane = view.players[you].lanes.indexOf(null)
        return lane >= 0 && place(id, 'you', lane)
      },
      hold: (id) => id !== selection.held && setSelection({ ...NOTHING, held: id }),
      lift: (lane) => pickOnly({ lane }),
      tapLane: (side: Side, lane: Spot) => {
        if (busy || typeof lane !== 'number') return
        if (answers) return answer(answers(view, { side, lane }))
        if (selection.hand && place(selection.hand, side, lane)) return
        if (side === 'them') {
          if (selection.lane !== null) move({ type: 'attack', seat: you, lane: selection.lane, target: lane })
        } else if (view.players[you].lanes[lane] === null) {
          if (view.phase === 'placing' && nextLane(view, selection) !== null) pickOnly({ next: lane })
        } else if (view.phase === 'playing' && view.turn === you && !view.pending) pickOnly({ lane: selection.lane === lane ? null : lane })
      },
      place,
      attack: (lane, target) => move({ type: 'attack', seat: you, lane, target }),
      use: (ability) => selection.lane !== null && move({ type: 'useAbility', seat: you, lane: selection.lane, ability }),
      useTarot: (id) => {
        sound.pick(2)
        move({ type: 'useTarot', seat: you, tarot: id as TarotId })
      },
      draw: () => move({ type: 'draw', seat: you }),
      askDraw: () => {
        sound.pick(asksDraw ? 1 : 3)
        move({ type: 'askDraw', seat: you, on: !asksDraw })
      },
      answer: (id) => {
        sound.pick(1)
        if (id === 'seen') move({ type: 'seen', seat: you })
        else if (id === 'cancel') move({ type: 'cancel', seat: you })
        else if (id === 'skip') move({ type: 'choose', seat: you, at: null })
        else if (id === 'stay' || id === 'die') move({ type: 'tie', seat: you, choice: id })
        else if (id === 'shuffle' || id === 'keep') move({ type: 'shuffle', seat: you, yes: id === 'shuffle' })
        else if (id === 'you' || id === 'them') move({ type: 'first', seat: you, first: id === 'you' ? you : 1 - you })
      },
    },
  }
}
