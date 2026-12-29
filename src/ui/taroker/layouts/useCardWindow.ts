import { useEffect, useEffectEvent, useState } from 'react'
import { find } from '../../feel/stage'
import { HOLD, type OnLook } from '../looking'
import type { TableData } from '../tableData'

/** Until a card has come up, in milliseconds. Its window belongs over it. Running across the cards does not open any. */
const RISEN = 190

/**
 * The window for the card in your hand that is being looked at. A mouse only has to rest on it. A finger is held on
 * one for a moment, or slides along to the next, and the window goes when it lets go.
 */
export function useCardWindow(hand: TableData['hand'], looking: { id: string } | null, onLook: OnLook) {
  const [hot, setHot] = useState<string | null>(null)
  const why = hand.find(({ id }) => id === hot)?.look?.why
  const says = why?.map(({ name, amount, text }) => name + amount + text).join()
  const show = useEffectEvent(() => {
    const element = hot && find(`.fan-area [data-card="${hot}"]`)
    if (element && why) onLook({ why }, element, false)
  })
  const hide = useEffectEvent((card: string) => {
    const element = find('.fan-area')
    if (element && looking?.id === `why ${card}`) onLook(null, element, false)
  })
  useEffect(() => {
    if (!hot || !says) return
    let timer = window.setTimeout(() => show(), RISEN)
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => show(), HOLD)
    }
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      window.clearTimeout(timer)
      hide(hot)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onUp, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onUp, true)
      hide(hot)
    }
  }, [hot, says])
  return setHot
}
