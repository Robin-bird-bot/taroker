import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { LONGEST_REPORT, type Kind } from '../../online/reports'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { PixelPicture, type PictureName } from '../table/PixelPicture'
import { screenFor } from '../table/screen'
import { canReport, changeReport, closeReport, openReport, sendReport, useReport } from './store'
import './report.css'

const KINDS: { kind: Kind; name: string; picture: PictureName; asks: string }[] = [
  { kind: 'bug', name: 'Bug', picture: 'bug', asks: 'What happened, and what should have happened?' },
  { kind: 'unclear', name: 'Unclear', picture: 'ask', asks: 'What was hard to understand, or needs work?' },
  { kind: 'idea', name: 'Idea', picture: 'idea', asks: 'A perk, a mode, a setting, an item… what would you add?' },
  { kind: 'move', name: 'Bot Move', picture: 'chip', asks: 'What was wrong with it, or what should they have done?' },
]
const onResize = (listener: () => void) => (window.addEventListener('resize', listener), () => window.removeEventListener('resize', listener))

/** In the corner of every screen that has no flag of its own. */
export function ReportFlag() {
  if (!canReport) return null
  return (
    <button className="report report-flag" aria-label="Report, key B" onClick={openReport}>
      <PixelPicture name="flag" />
      <span aria-hidden="true">
        Report <kbd>B</kbd>
      </span>
    </button>
  )
}
/** The one beside Log. */
export function TableFlag() {
  if (!canReport) return null
  return (
    <button className="tb quiet flag-button" aria-label="Report, key B" title="Report B" onClick={openReport}>
      <PixelPicture name="flag" />
    </button>
  )
}

/** A bug, something unclear, an idea or a bad move of a computer player, in a few words. */
export function ReportWindow() {
  const { isOpen } = useReport()
  return isOpen ? createPortal(<Inside />, document.body) : null
}
function Inside() {
  const { kind, words, hasPicture, moves, move, sent } = useReport()
  const size = useSyncExternalStore(onResize, () => `${innerWidth} ${innerHeight}`)
  const { shape, u, f } = screenFor(...(size.split(' ').map(Number) as [number, number]))
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const kinds = KINDS.filter((each) => each.kind !== 'move' || moves.length > 0)
  const chosen = kinds.find((each) => each.kind === kind) ?? kinds[0]
  useEffect(() => {
    const before = document.activeElement
    return () => void (before instanceof HTMLElement && before.focus({ preventScroll: true }))
  }, [])
  // On a phone the keyboard would cover half of the window before anybody has read it.
  useEffect(() => (matchMedia('(pointer: coarse)').matches ? box.current : field.current)?.focus({ preventScroll: true }), [chosen.kind])
  useLayoutEffect(() => {
    if (level()) box.current!.animate([{ scale: '1 .2', opacity: 0.3 }, { scale: '1 1', opacity: 1 }], { duration: 150, easing: 'steps(5)' })
  }, [])
  const trySending = () => {
    if (sendReport()) return
    sound.drop()
    field.current?.focus()
    if (level()) field.current?.animate([{ translate: '-4px 0' }, { translate: '4px 0' }, { translate: '0 0' }], { duration: 160, easing: 'steps(3)' })
  }
  return (
    <div className={`report report-veil ${shape}`} style={{ '--u': `${u}px`, '--f': `${f}px` } as CSSProperties} onClick={({ target, currentTarget }) => target === currentTarget && closeReport()}>
      <div ref={box} className="report-box" role="dialog" aria-modal="true" aria-label="Report" tabIndex={-1}>
        {sent ? (
          <>
            <h2 role="status">
              {sent !== 'sending' && <PixelPicture name="check" />}
              {sent === 'sending' ? 'Sending' : sent === 'sent' ? 'Sent' : 'Saved'}
            </h2>
            {sent === 'later' && <p>It goes out as soon as it can</p>}
          </>
        ) : (
          <>
            <header>
              <h2>
                <PixelPicture name="flag" />
                Report
              </h2>
              <button aria-label="Close" onClick={closeReport}>
                ×
              </button>
            </header>
            <div className="report-kinds" role="group" aria-label="What is it about">
              {kinds.map(({ kind: each, name, picture }) => (
                <button key={each} aria-pressed={each === chosen.kind} onClick={() => (sound.pick(3), changeReport({ kind: each }))}>
                  <PixelPicture name={picture} />
                  {name}
                </button>
              ))}
            </div>
            {chosen.kind === 'move' && (
              <div className="report-moves" role="group" aria-label="Which one">
                {moves.map(({ id, name, color, text }) => (
                  <button key={id} aria-pressed={id === move} style={{ '--c': color } as CSSProperties} onClick={() => (sound.pick(2), changeReport({ move: id }))}>
                    <b>{name}</b>
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            )}
            <textarea ref={field} maxLength={LONGEST_REPORT} rows={5} value={words} placeholder={chosen.asks} aria-label={chosen.asks} onChange={({ target }) => changeReport({ words: target.value })} />
            <div className="report-end">
              <button className="report-picture" aria-pressed={hasPicture} onClick={() => (sound.pick(hasPicture ? 2 : 5), changeReport({ hasPicture: !hasPicture }))}>
                <PixelPicture name="cam" />
                <span>Picture of the screen</span>
                <i>{hasPicture && <PixelPicture name="check" />}</i>
              </button>
              <button className="report-send" onClick={trySending}>
                Send
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
