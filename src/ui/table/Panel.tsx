import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Dye } from '../feel/dyes/dyes'
import { Dyed } from '../feel/dyes/Dyed'
import { screenStyle, type Screen } from './screen'
import { Veil } from './Veil'

interface Props {
  /** For screen readers. */
  label: string
  screen: Screen
  onClose: () => void
  className?: string
  /** Starts scrolled to the bottom. */
  fromEnd?: boolean
  children: ReactNode
}

/** A box in the middle of the darkened game: the log, the list of hands, a pile. It scrolls if it is too long. */
export function Panel({ label, screen, onClose, className = '', fromEnd = false, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (fromEnd) box.current!.scrollTop = box.current!.scrollHeight
  }, [fromEnd])
  return (
    <Veil label={label} onClose={onClose} className={screen.shape} style={screenStyle(screen)}>
      <div ref={box} className={`box panel ${className}`} data-inside tabIndex={0}>
        {children}
      </div>
    </Veil>
  )
}

export interface LogLine {
  /** Who did it, in their own colour. */
  who?: { name: string; color: string; dye?: Dye }
  text: string
  /** Starts a new part: "Round 2". */
  isHeading?: boolean
}

/** Everything that has happened, newest at the bottom. The game decides what may be said: never a card that is face down. */
export function LogPanel({ lines, ...rest }: { lines: LogLine[]; screen: Screen; onClose: () => void }) {
  return (
    <Panel label="Log" fromEnd {...rest}>
      <ol className="log">
        {lines.map(({ who, text, isHeading }, i) => (
          <li key={i} className={isHeading ? 'log-heading' : ''}>
            {who && <b style={{ '--c': who.color } as CSSProperties}><Dyed by={who.dye}>{who.name}</Dyed></b>} {text}
          </li>
        ))}
      </ol>
    </Panel>
  )
}
