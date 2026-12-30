import { useEffect, useEffectEvent, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useSettings } from '../../settings'
import type { Screen, Shape } from '../../table/screen'
import { showTheirs, sinkTheirs, yourTurn } from '../effects/theirs'
import type { TableData } from '../tableData'
import { EDGE, type Columns } from './columns'
import '../../feel/turns.css'

/* Whose turn it is, all over the table. As `turnLook` and `foeUp` in design/feel/turns-and-keys.js. */

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** A light in the player's colour on the table's top edge, under whoever's turn it is. */
export function TurnLight({ turn, players, columns, shape }: Pick<TableData, 'players'> & { turn: NonNullable<TableData['turn']>; columns: Columns; shape: Shape }) {
  const { left, width } = columns
  const place = players.findIndex(({ seat }) => seat === turn.seat)
  return <i className="turn-light" style={{ '--c': turn.color, left: u(left + (place + 0.02) * width), top: u(EDGE[shape].top - 0.1), width: u(width * 0.96) } as CSSProperties} />
}

/** The backs of another player's cards, in front of them. What they do with them is moved by the shows. */
export function TheirHand({ seat, count, color, screen }: { seat: number; count: number; color: string; screen: Screen }) {
  const box = useRef<HTMLSpanElement>(null)
  const { effects } = useSettings()
  useLayoutEffect(() => {
    const element = box.current!
    return () => sinkTheirs(element, seat)
  }, [seat])
  useLayoutEffect(() => showTheirs(box.current!, seat, count), [seat, count, screen, effects])
  return <span ref={box} className="their-hand" style={{ '--c': color } as CSSProperties} aria-hidden="true" />
}

/** Says so when it comes round to you. Not when nobody else has played since your last turn. */
export function useYourTurn({ turn, isBusy, choice, ending }: TableData, covered: boolean) {
  const hasWaited = useRef(false)
  const isTheirs = turn !== null && !turn.isYours
  const isNow = turn !== null && turn.isYours && !isBusy && !choice && !ending
  useEffect(() => {
    if (isTheirs) hasWaited.current = true
  }, [isTheirs])
  const say = useEffectEvent(() => {
    if (!hasWaited.current || !turn) return
    hasWaited.current = false
    if (!covered) yourTurn(turn.color)
  })
  useEffect(() => {
    if (isNow) say()
  }, [isNow])
}

/** How large "Your turn" is written: a long name has smaller letters, and is never cut off. */
const LINE: Record<Shape, number> = { computer: 21, sideways: 15, upright: 40 }
export const lettersFor = (text: string, shape: Shape) => `${Math.min(1.25, LINE[shape] / text.length).toFixed(2)}em`
