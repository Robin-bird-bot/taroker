import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { plainText } from '../../cards/PixelTarot'
import type { Screen } from '../../table/screen'
import { Crowd, type Other } from '../pieces/Doing'
import './between.css'

interface Props {
  label: string
  screen: Screen
  className?: string
  /** Opens the menu. Left out where the screen can simply be closed. */
  onMenu?: () => void
  /** The others, while you are choosing something. */
  others?: Other[]
  onEscape?: () => void
  onClick?: (target: Element) => void
  children: ReactNode
}

/** A whole screen over the table: picking cards, or looking after your Tarots and perks. */
export function Overlay({ label, screen, className = '', onMenu, others = [], onEscape, onClick, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div
      ref={box}
      className={`overlay ${screen.shape} ${others.length > 3 ? 'crowded' : ''} ${className}`}
      style={{ '--u': `${screen.u}px`, '--f': `${screen.f}px`, '--others': others.length } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => event.key === 'Escape' && onEscape?.()}
      onClick={(event) => event.target instanceof Element && onClick?.(event.target)}
    >
      {children}
      {others.length > 0 && <Crowd others={others} />}
      {onMenu && (
        <button className="tb quiet overlay-menu" onClick={onMenu}>
          Menu
        </button>
      )}
    </div>
  )
}

/** More than three lines on a phone held upright, and the few that are longer still. */
const LONG = 105
const LONGEST = 170
/** What the card being looked at does, below the cards. */
export function Caption({ title, text }: { title?: string; text?: string }) {
  return (
    <div className="caption" aria-live="polite">
      {title && <b>{plainText(title)}</b>}
      {text && <span className={text.length > LONGEST ? 'longest' : text.length > LONG ? 'long' : undefined}>{plainText(text)}</span>}
    </div>
  )
}
