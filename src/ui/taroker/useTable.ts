import { useEffect, useRef, useState } from 'react'
import { keyOf } from '../../games/taroker/cards'
import type { HandId } from '../../games/taroker/hands'
import { discardAction, playAction, type TarokerAction } from '../../games/taroker/rules'
import { tarotOf } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import { kick } from '../feel/moves'
import { sound } from '../feel/sound'
import { find } from '../feel/stage'
import { isTarot, NOTHING, pickedCards, pickNext, planFor, possibleHands, toBurn, type Selection } from './picks'
import { tierOf } from './scoring'
import { act, arrangeHand } from './store'
import { tableData, type TableActions, type TableData, type TarokerScene } from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: TarokerScene,
  busy: boolean,
  order: string[],
  others: Pick<TableActions, 'next' | 'openPanel' | 'openHand'>,
): { data: TableData; actions: TableActions } {
  const [selection, setSelection] = useState(NOTHING)
  // Several cards can be put back in one go, before the screen is redrawn. So the newest selection is also kept here.
  const newest = useRef(selection)
  const select = (next: Selection) => {
    newest.current = next
    setSelection(next)
  }

  // Cards picked at the end of a round must not still be picked if they turn up in the next one.
  useEffect(() => select(NOTHING), [view.round, view.tiebreak])

  const move = (action: TarokerAction) => {
    if (!busy && act(action)) select(NOTHING)
  }
  const pick = (id: string) => {
    if (busy || view.phase !== 'playing') return
    const now = newest.current
    const picked = pickNext(view, now, id)
    if (!picked) return sound.drop()
    // Changing the cards goes back to the best hand they make. Adding a Tarot does not change the cards.
    const next = { picked, chosen: isTarot(id) ? now.chosen : null }
    select(next)
    if (picked.includes(id)) sound.pick(picked.length)
    else sound.drop()
    // A small cheer when the cards turn into something good.
    const [before, after] = [now, next].map((each) => possibleHands(view, each).playing?.hand)
    if (after && after !== before && tierOf(after) > 0) {
      sound.ready(tierOf(after))
      requestAnimationFrame(() => kick(find('.choices > :is(span, [aria-pressed="true"])'), 1.12, 220))
    }
  }
  const play = () => {
    const { alone, along } = planFor(view, selection)
    if (alone) move({ type: 'tarot', seat: view.you, tarot: alone })
    else move(playAction(view.you, pickedCards(view, selection), possibleHands(view, selection).playing?.hand, along))
  }
  const aim = (target: string, dragged?: string) => {
    const tarot = dragged ?? planFor(view, newest.current).aimed?.tarot
    if (busy || !tarot || !isTarot(tarot)) return
    const [seat, hand] = target.replace('seat-', '').split('-').map(Number)
    const cards = toBurn(view, tarot, newest.current)
    const picked = newest.current.picked.filter((id) => id !== tarot && !cards.includes(id))
    const done = act({
      type: 'tarot',
      seat: view.you,
      tarot,
      ...(TAROTS[tarotOf(tarot)].play === 'player' ? { at: seat } : { on: { seat, hand } }),
      ...(cards.length > 0 && { cards }),
    })
    // Anything else you had picked is still yours to play.
    if (done) select({ picked, chosen: null })
    else sound.drop()
  }
  return {
    data: tableData(view, selection, order, busy),
    actions: {
      ...others,
      pick,
      choose: (id) => {
        sound.pick(2)
        select({ ...newest.current, chosen: id as HandId })
      },
      play,
      discard: () => move(discardAction(view.you, pickedCards(view, selection))),
      aim,
      hold: (id) => {
        const held = id && isTarot(id) ? id : null
        if (held !== (newest.current.held ?? null)) select({ ...newest.current, held })
      },
      answer: (keys) => {
        const { pending } = view
        if (pending?.type === 'cards') act({ type: 'choose', seat: view.you, cards: keys })
        else if (pending?.type === 'pick') act({ type: 'choose', seat: view.you, picks: keys })
        else if (pending) {
          const card = view.hand.find((held) => 'rank' in held && keys[0] === keyOf(held))
          if (card && 'rank' in card) act({ type: 'choose', seat: view.you, rank: card.rank })
        }
      },
      arrange: arrangeHand,
    },
  }
}
