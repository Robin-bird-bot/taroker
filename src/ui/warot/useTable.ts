import { useLayoutEffect, useRef, useState } from 'react'
import type { WarotAction } from '../../games/warot/rules'
import type { TarotId } from '../../games/warot/state'
import { sound } from '../feel/sound'
import { thumb } from '../table/thumb'
import type { WarotSource } from './source'
import {
  aimAction, chooseAction, handAction, nextLane, NOTHING, tableData, type Selection, type Side, type Spot, type TableActions, type TableData, type WarotScene,
} from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: WarotScene,
  busy: boolean,
  { order, act, arrange }: Pick<WarotSource, 'order' | 'act' | 'arrange'>,
  others: Pick<TableActions, 'openPanel' | 'openTarots' | 'next' | 'leave'>,
): { data: TableData; actions: TableActions } {
  const turn = [view.round, view.phase, view.turns, view.pending?.type].join()
  const [chosen, choose] = useState({ turn, selection: NOTHING })
  // A drop puts a card down and then lets go of it, before the screen is drawn again. So the newest one is also kept here.
  const newest = useRef(NOTHING)
  const setSelection = (next: Selection) => {
    newest.current = next
    choose({ turn, selection: next })
  }
  // Whatever was picked is put back when the turn ends. The other player's opening cards change nothing.
  const isHeld = (key: string | null) => key === null || view.hand.some((held) => held.key === key)
  const { selection: last } = chosen
  const isWaiting = last.wait === null || (isHeld(last.wait.card) && handAction(view, last.wait.card, last.wait.side, last.wait.lane) !== undefined)
  const selection = chosen.turn === turn && !busy && isHeld(last.hand) && isHeld(last.held) && isWaiting ? last : NOTHING
  useLayoutEffect(() => void (newest.current = selection), [selection])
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
  /** With a finger the card first waits in its lane. */
  const place = (card: string, side: Side, lane: number) => {
    const action = handAction(view, card, side, lane)
    if (!thumb()) return move(action)
    if (busy || !action) return false
    sound.flick()
    setSelection({ ...NOTHING, wait: { card, side, lane } })
    return true
  }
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
      arrange,
      timeUp: () => move({ type: 'placeRest', seat: you }),
      pick: (id) => {
        if (busy) return
        if (answers) return answer(answers(view, { card: id }))
        // Put back with a finger, a card is still in focus.
        if (view.phase !== 'placing') return pickOnly(selection.hand !== id ? { hand: id } : thumb() ? { held: id } : {})
        const lane = nextLane(view, selection)
        if (lane !== null) place(id, 'you', lane)
      },
      quickPlace: (id) => {
        const lane = view.players[you].lanes.indexOf(null)
        return lane >= 0 && place(id, 'you', lane)
      },
      hold: (id) => {
        const { held, next, wait } = newest.current
        if (id !== held) setSelection({ ...NOTHING, held: id, next, wait })
      },
      lift: (lane) => pickOnly({ lane }),
      tapLane: (side: Side, lane: Spot, focus = null) => {
        if (busy || typeof lane !== 'number') return
        if (answers) return answer(answers(view, { side, lane }))
        const { wait } = selection
        if (wait?.side === side && wait.lane === lane) return pickOnly({})
        const card = selection.hand ?? focus ?? wait?.card
        if (card && place(card, side, lane)) return
        if (side === 'them') {
          if (selection.lane !== null) move({ type: 'attack', seat: you, lane: selection.lane, target: lane })
        } else if (view.players[you].lanes[lane] === null) {
          if (view.phase === 'placing' && nextLane(view, selection) !== null) pickOnly({ next: lane })
        } else if (view.phase === 'playing' && view.turn === you && !view.pending) pickOnly({ lane: selection.lane === lane ? null : lane })
      },
      place,
      confirm: () => selection.wait && move(handAction(view, selection.wait.card, selection.wait.side, selection.wait.lane)),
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
