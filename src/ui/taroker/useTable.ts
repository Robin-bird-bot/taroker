import { useEffect, useState } from 'react'
import { cardId } from '../../engine/cards'
import { discardAction, playAction, type TarokerAction, type TarokerView } from '../../games/taroker/rules'
import { act } from './store'
import { tableData, type TableActions, type TableData } from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: TarokerView,
  panels: Pick<TableActions, 'openMenu' | 'openPlayer'>,
): { data: TableData; actions: TableActions } {
  const [picked, setPicked] = useState<string[]>([])
  const [sortedBy, setSortedBy] = useState<'rank' | 'suit'>('rank')

  // Cards picked at the end of a round must not still be picked if they turn up in the next one.
  useEffect(() => setPicked([]), [view.round, view.tiebreak])

  const chosen = view.hand.filter((card) => picked.includes(cardId(card)))
  const move = (action: TarokerAction) => {
    if (act(action)) setPicked([])
  }
  return {
    data: tableData(view, picked, sortedBy),
    actions: {
      ...panels,
      pick: (id) => setPicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id])),
      play: () => move(playAction(view.you, chosen)),
      discard: () => move(discardAction(view.you, chosen)),
      sort: () => setSortedBy((by) => (by === 'rank' ? 'suit' : 'rank')),
    },
  }
}
