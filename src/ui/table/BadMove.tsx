import { useEffect, useState, type CSSProperties } from 'react'
import { LONGEST_WORDS, type KeptMove } from '../../online/badMoves'
import { sound } from '../feel/sound'
import { Panel } from './Panel'
import type { Screen } from './screen'
import { isTesting } from './testing'
import './bad-move.css'

/** Where a table says what the computer players did last, and where it sends one that was bad. */
export interface BadMoves {
  /** The newest first. Null while it is not known yet. */
  moves: KeptMove[] | null
  /** Asks for them. On this device there is nothing to ask. */
  ask(): void
  send(id: number, words: string): void
}
/** One of them in words. */
export interface ToldMove {
  id: number
  name: string
  color: string
  text: string
}

/** A small red flag beside Log. Only on devices that look for bad moves. */
export function FlagButton({ onClick }: { onClick: () => void }) {
  if (!isTesting()) return null
  return (
    <button className="tb quiet flag-button" aria-label="Bad move" title="Bad move" onClick={onClick}>
      <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="currentColor" d="M1 0h1v8h-1zM2 1h2v3h-2zM4 1h3v1h-1v1h1v1h-3z" />
      </svg>
    </button>
  )
}

/** So long "Sent" stays. */
const SENT = 700

/** The last moves of the computer players: pick one, and write what was wrong with it. */
export function BadMovePanel({ moves, tell, screen, onClose }: { moves: BadMoves; tell: (moves: KeptMove[]) => ToldMove[]; screen: Screen; onClose: () => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [words, setWords] = useState('')
  const [isSent, setSent] = useState(false)
  useEffect(() => moves.ask(), [])
  useEffect(() => {
    if (!isSent) return
    const timer = window.setTimeout(onClose, SENT)
    return () => window.clearTimeout(timer)
  }, [isSent, onClose])
  const list = moves.moves && tell(moves.moves)
  const chosen = picked ?? list?.[0]?.id ?? null
  return (
    <Panel label="Bad move" screen={screen} onClose={onClose} className="bad-move">
      {isSent ? (
        <h2>Sent</h2>
      ) : (
        <>
          <h2>Bad move</h2>
          {list === null ? (
            <p className="dim">One moment</p>
          ) : list.length === 0 ? (
            <p className="dim">No computer player has done anything yet</p>
          ) : (
            <div className="last-moves" role="group" aria-label="Which one">
              {list.map(({ id, name, color, text }) => (
                <button key={id} aria-pressed={id === chosen} style={{ '--c': color } as CSSProperties} onClick={() => (sound.pick(2), setPicked(id))}>
                  <b>{name}</b>
                  <span>{text}</span>
                </button>
              ))}
            </div>
          )}
          <textarea maxLength={LONGEST_WORDS} rows={3} value={words} onChange={({ target }) => setWords(target.value)} placeholder="What was wrong with it, or what should they have done?" aria-label="What was wrong with it" />
          <div className="bad-move-buttons">
            <button
              className="send"
              disabled={chosen === null}
              onClick={() => {
                moves.send(chosen!, words)
                sound.pick(5)
                setSent(true)
              }}
            >
              Send
            </button>
            <button onClick={onClose}>Cancel</button>
          </div>
        </>
      )}
    </Panel>
  )
}
