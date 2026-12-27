import { useEffect, useState } from 'react'
import { cardId } from '../../engine/cards'
import type { HandId } from '../../games/taroker/hands'
import { discardAction, playAction, type TarokerAction, type TarokerView } from '../../games/taroker/rules'
import { act } from './store'
import { possibleHands, tableData, type Selection, type TableActions, type TableData } from './tableData'

const NOTHING: Selection = { picked: [], chosen: null, sortedBy: 'rank' }

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: TarokerView,
  showEnd: boolean,
  others: Pick<TableActions, 'next' | 'leave' | 'openMenu' | 'openHand'>,
): { data: TableData; actions: TableActions } {
  const [selection, setSelection] = useState(NOTHING)
  const clear = () => setSelection(({ sortedBy }) => ({ ...NOTHING, sortedBy }))

  // Cards picked at the end of a round must not still be picked if they turn up in the next one.
  useEffect(clear, [view.round, view.tiebreak])

  const cards = view.hand.filter((card) => selection.picked.includes(cardId(card)))
  const move = (action: TarokerAction) => {
    if (act(action)) clear()
  }
  return {
    data: tableData(view, selection, showEnd),
    actions: {
      ...others,
      // Changing the cards goes back to the best hand they make.
      pick: (id) =>
        setSelection((now) => ({
          ...now,
          chosen: null,
          picked: now.picked.includes(id) ? now.picked.filter((other) => other !== id) : [...now.picked, id],
        })),
      choose: (id) => setSelection((now) => ({ ...now, chosen: id as HandId })),
      play: () => move(playAction(view.you, cards, possibleHands(view, selection).playing?.hand)),
      discard: () => move(discardAction(view.you, cards)),
      sort: () => setSelection((now) => ({ ...now, sortedBy: now.sortedBy === 'rank' ? 'suit' : 'rank' })),
    },
  }
}
