import { useState } from 'react'
import type { Target } from '../../games/warot/abilities'
import type { WarotAction } from '../../games/warot/rules'
import type { TarotId } from '../../games/warot/state'
import { sound } from '../feel/sound'
import { act, arrangeHand } from './store'
import {
  aimAction, nextLane, nextTargets, NOTHING, tableData, usesLeft, type Selection, type Side, type Spot, type TableActions, type TableData, type WarotScene,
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
  const { you, actions } = view
  /** Picks one more thing for the ability being used, and uses it once nothing is left to pick. */
  const aim = (selected: Selection, target: Target | null) => {
    const using = { ...selected.using!, targets: [...selected.using!.targets, ...(target ? [target] : [])] }
    const next = { ...selected, using }
    const ways = usesLeft(view, next)
    if (ways.length === 0) return
    const done = ways.find(({ targets }) => targets.length === using.targets.length)
    if (done) move(done)
    else setSelection(next)
  }
  const place = (card: string, lane: number) => move({ type: 'play', seat: you, card, lane })
  const isAiming = view.pending?.type === 'aim'

  return {
    data: tableData(view, selection, order, busy),
    actions: {
      ...others,
      arrange: arrangeHand,
      pick: (id) => {
        if (busy) return
        if (isAiming) return void move(aimAction(view, { card: id }))
        if (selection.using) {
          const target = nextTargets(view, selection).find((each) => each.kind === 'hand' && each.key === id)
          return target ? aim(selection, target) : undefined
        }
        if (view.phase !== 'placing') return pickOnly({ hand: selection.hand === id ? null : id })
        const lane = nextLane(view, selection)
        if (lane !== null) place(id, lane)
      },
      quickPlace: (id) => {
        const lane = view.players[you].lanes.indexOf(null)
        return lane >= 0 && move(actions.find((action) => action.type === 'play' && action.card === id && action.lane === lane))
      },
      hold: (id) => id !== selection.held && setSelection({ ...NOTHING, held: id }),
      lift: (lane) => pickOnly({ lane }),
      tapLane: (side: Side, lane: Spot) => {
        if (busy || lane === 'lost') return
        if (isAiming) return void move(aimAction(view, { side, lane }))
        if (selection.using) {
          const kinds = side === 'them' ? ['theirs'] : ['mine', 'emptyLane']
          const target = nextTargets(view, selection).find((each) => kinds.includes(each.kind) && 'lane' in each && each.lane === lane)
          return target ? aim(selection, target) : pickOnly({})
        }
        if (side === 'them') {
          if (selection.lane !== null) move({ type: 'attack', seat: you, lane: selection.lane, target: lane })
        } else if (view.players[you].lanes[lane] === null) {
          if (selection.hand) place(selection.hand, lane)
          else if (view.phase === 'placing' && nextLane(view, selection) !== null) pickOnly({ next: lane })
        } else if (view.phase === 'playing' && view.turn === you && !view.pending) pickOnly({ lane: selection.lane === lane ? null : lane })
      },
      place,
      attack: (lane, target) => move({ type: 'attack', seat: you, lane, target }),
      use: (ability) => aim({ ...selection, using: { ability, targets: [] } }, null),
      useTarot: (id) => {
        sound.pick(2)
        move({ type: 'useTarot', seat: you, tarot: id as TarotId })
      },
      draw: () => move({ type: 'draw', seat: you }),
      answer: (id) => {
        sound.pick(1)
        if (id === 'seen') move({ type: 'seen', seat: you })
        else if (id === 'cancel') move({ type: 'cancel', seat: you })
        else if (id === 'stay' || id === 'die') move({ type: 'tie', seat: you, choice: id })
        else if (id === 'shuffle' || id === 'keep') move({ type: 'shuffle', seat: you, yes: id === 'shuffle' })
        else if (id === 'you' || id === 'them') move({ type: 'first', seat: you, first: id === 'you' ? you : 1 - you })
      },
    },
  }
}
