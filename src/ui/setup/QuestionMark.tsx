import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { HELP, type Help } from './help'

/*
 * A small ? beside a setting. Pointing at it, tapping it or reaching it with Tab opens a window that says what the setting
 * does. This is the one place for explanations: nothing else on the screens explains itself. See docs/MENUS.md.
 */

/** Only one is open at a time. */
let closeLast: (() => void) | null = null
/** From the edges of the screen, and from the ? itself. */
const GAP = 8

/** `help`: what it says, if that is not in the list of all of them. */
export function QuestionMark({ about, help = HELP[about] }: { about: string; help?: Help }) {
  const mark = useRef<HTMLElement>(null)
  const [isOpen, setOpen] = useState(false)
  const id = useId()
  const close = useRef(() => setOpen(false)).current
  const open = () => {
    if (closeLast !== close) closeLast?.()
    closeLast = close
    setOpen(true)
  }
  useEffect(() => {
    if (!isOpen) return
    const isHere = ({ target }: Event) => target instanceof Node && mark.current!.contains(target)
    const elsewhere = (event: Event) => !isHere(event) && close()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // It only closes this, and not the page.
      event.stopPropagation()
      close()
    }
    const all = [['pointerdown', elsewhere], ['focusin', elsewhere], ['scroll', close], ['resize', close], ['keydown', onKey]] as [string, EventListener][]
    for (const [name, listener] of all) window.addEventListener(name, listener, true)
    return () => {
      if (closeLast === close) closeLast = null
      for (const [name, listener] of all) window.removeEventListener(name, listener, true)
    }
  }, [isOpen, close])

  const onPointerDown = (event: PointerEvent) => {
    // It may be in the label of a slider, which would move or take the focus.
    event.preventDefault()
    if (event.pointerType !== 'touch') return
    if (isOpen) return close()
    sound.pick(2)
    open()
  }
  const stop = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  return (
    <>
      <i
        ref={mark}
        className="question-mark"
        tabIndex={0}
        role="button"
        aria-label={`What does ${about} do?`}
        aria-describedby={isOpen ? id : undefined}
        onPointerEnter={(event) => event.pointerType !== 'touch' && open()}
        onPointerLeave={(event) => event.pointerType !== 'touch' && document.activeElement !== mark.current && close()}
        onPointerDown={onPointerDown}
        onClick={stop}
        onFocus={open}
        onBlur={close}
      >
        ?
      </i>
      {isOpen && <Tip id={id} help={help} mark={mark} />}
    </>
  )
}

/** Below the ?, above it when there is no room, or beside it when there is none there either. Always inside the screen. */
function place(mark: DOMRect, width: number, height: number): { left: number; top: number } {
  const [right, bottom] = [window.innerWidth - GAP, window.innerHeight - GAP]
  const left = Math.max(GAP, Math.min(right - width, mark.left + mark.width / 2 - width * 0.2))
  if (mark.bottom + GAP + height <= bottom) return { left, top: mark.bottom + GAP }
  if (mark.top - GAP - height >= GAP) return { left, top: mark.top - GAP - height }
  return {
    left: mark.right + GAP + width < right ? mark.right + GAP : Math.max(GAP, mark.left - GAP - width),
    top: Math.max(GAP, Math.min(bottom - height, mark.top + mark.height / 2 - height / 2)),
  }
}

function Tip({ id, help: { what, choices = [] }, mark }: { id: string; help: Help; mark: RefObject<HTMLElement | null> }) {
  const box = useRef<HTMLDivElement>(null)
  // It is not inside the window it belongs to, so that nothing cuts it off. It takes the sizes and the colour from there.
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const appear = useEffectEvent(() => {
    const from = getComputedStyle(mark.current!)
    const sizes = Object.fromEntries(['--u', '--f', '--c'].map((name) => [name, from.getPropertyValue(name)]))
    for (const [name, value] of Object.entries(sizes)) box.current!.style.setProperty(name, value)
    setStyle({ ...sizes, ...place(mark.current!.getBoundingClientRect(), box.current!.offsetWidth, box.current!.offsetHeight) })
    if (level()) move(box.current!, [{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], 110, { easing: 'steps(4)' })
  })
  useLayoutEffect(() => appear(), [])
  return createPortal(
    <div ref={box} id={id} className="question-tip" role="tooltip" style={style}>
      <p>{what}</p>
      {choices.map(([name, does]) => (
        <p key={name}>
          <b>{name}</b> {does}
        </p>
      ))}
    </div>,
    document.body,
  )
}
