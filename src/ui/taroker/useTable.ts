import { useEffect, useState } from 'react'
import { cardId } from '../../engine/cards'
import type { HandId } from '../../games/taroker/hands'
import { discardAction, playAction, type TarokerAction } from '../../games/taroker/rules'
import { kick } from '../feel/moves'
import { sound } from '../feel/sound'
import { find } from '../feel/stage'
import { tierOf } from './scoring'
import { act, arrangeHand } from './store'
import { possibleHands, tableData, type Selection, type TableActions, type TableData, type TarokerScene } from './tableData'

const NOTHING: Selection = { picked: [], chosen: null }

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: TarokerScene,
  busy: boolean,
  order: string[],
  others: Pick<TableActions, 'next' | 'openPanel' | 'openHand'>,
): { data: TableData; actions: TableActions } {
  const [selection, setSelection] = useState(NOTHING)
  const clear = () => setSelection(NOTHING)

  // Cards picked at the end of a round must not still be picked if they turn up in the next one.
  useEffect(clear, [view.round, view.tiebreak])

  const cards = view.hand.filter((card) => selection.picked.includes(cardId(card)))
  const move = (action: TarokerAction) => {
    if (!busy && act(action)) clear()
  }
  const pick = (id: string) => {
    if (busy || view.phase !== 'playing') return
    const isOut = selection.picked.includes(id)
    // Changing the cards goes back to the best hand they make.
    const next = { chosen: null, picked: isOut ? selection.picked.filter((other) => other !== id) : [...selection.picked, id] }
    setSelection(next)
    if (isOut) sound.drop()
    else sound.pick(next.picked.length)
    // A small cheer when the cards turn into something good.
    const [before, after] = [selection, next].map((each) => possibleHands(view, each).playing?.hand)
    if (after && after !== before && tierOf(after) > 0) {
      sound.ready(tierOf(after))
      requestAnimationFrame(() => kick(find('.choices > :is(span, [aria-pressed="true"])'), 1.12, 220))
    }
  }
  return {
    data: tableData(view, selection, order, busy),
    actions: {
      ...others,
      pick,
      choose: (id) => {
        sound.pick(2)
        setSelection((now) => ({ ...now, chosen: id as HandId }))
      },
      play: () => move(playAction(view.you, cards, possibleHands(view, selection).playing?.hand)),
      discard: () => move(discardAction(view.you, cards)),
      arrange: arrangeHand,
    },
  }
}
