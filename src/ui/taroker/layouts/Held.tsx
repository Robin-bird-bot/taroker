import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { begin, drop, frames, level, move, nap, speed } from '../../feel/run'
import { kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { pixel } from '../../feel/canvas'
import { sound } from '../../feel/sound'
import { middle } from '../../feel/stage'
import type { RitualText } from '../../../data'
import type { HeldRitual } from '../tableData'
import { ritualArt, RitualItem } from './Rituals'

/** The white pictures that flick past on a Ritual that is still face down, in the order they are drawn in. */
const KINDS: RitualText['type'][] = ['tome', 'potion', 'sigil', 'relic', 'bounty', 'specialty']
/** Every item floats at its own pace, so a row of them never moves as one. */
const FLOAT = [4300, 5100, 4700]

interface Props {
  held: HeldRitual
  /** Counting along the row. */
  index: number
  /** It has been told to turn over, after this many milliseconds. */
  opensIn: number | null
  /** It asks whether to really throw it away. */
  isSure: boolean
  onPick: () => void
  onOpen: () => void
  /** It has turned over. */
  onOpened: () => void
  onAskSure: () => void
  onThrowAway: () => void
}

/** A Ritual you can choose at the altar. One you have just drawn lies face down, with only its kind to be found out. */
export function Held({ held, index, opensIn, isSure, onPick, onOpen, onOpened, onAskSure, onThrowAway }: Props) {
  const { ritual, isPlaced, isClosed, refusal } = held
  const whole = useRef<HTMLLIElement>(null)
  /** It was turned over just now, so its text is still being written. */
  const [isFresh, setFresh] = useState(false)
  const opened = useEffectEvent(() => {
    setFresh(true)
    onOpened()
  })

  useEffect(() => {
    if (opensIn === null) return
    // However this ends, also when the phone is turned halfway, the Ritual lies open after it.
    begin(slowDown(whole.current!, KINDS.indexOf(ritual.type), opensIn).finally(() => opened()))
  }, [opensIn, ritual.type])
  useEffect(() => {
    if (isFresh) burstOut(whole.current!, ritual.color)
  }, [isFresh, ritual.color])

  const pace = { '--pace': `${FLOAT[index % FLOAT.length]}ms`, '--late': `${-index * 900}ms`, '--glow': ritual.color } as CSSProperties
  if (isClosed) {
    return (
      <li ref={whole} data-held={ritual.id} className="closed" style={pace}>
        <button className="altar-pick" aria-label="A new Ritual, face down. Turn it over" onClick={onOpen}>
          <span className="ritual-item floats" style={{ '--glow': '#ffe9b0', '--rays': `url("${ritualArt('glow')}")` } as CSSProperties}>
            <i className="ritual-glow" />
            <i className="kinds" style={{ backgroundImage: `url("${ritualArt('kinds')}")` }} />
          </span>
          <span />
        </button>
      </li>
    )
  }
  return (
    <li ref={whole} data-held={ritual.id} className={`${ritual.type} ${isPlaced ? 'placed' : ''} ${refusal ? 'refused' : ''}`} style={pace}>
      <button className="altar-pick" aria-disabled={refusal !== null} disabled={isPlaced} onClick={onPick}>
        <span className="floats">
          <RitualItem ritual={ritual} glows />
        </span>
        <span>
          <b>{ritual.name}</b>
          {isFresh ? <Typed text={ritual.text} /> : ritual.text}
        </span>
      </button>
      {!isPlaced && <button className="altar-cross" aria-label={`Throw away ${ritual.name}`} aria-expanded={isSure} onClick={onAskSure} />}
      {!isPlaced && isSure && <ThrowAway onClick={onThrowAway} />}
    </li>
  )
}

export const ThrowAway = ({ onClick }: { onClick: () => void }) => (
  <button className="altar-toss" autoFocus onClick={onClick}>
    Throw away
  </button>
)

/** Writes itself out in the Ritual's own colour, in under a second, and then cools to white. The room for all of it is there from the start. */
function Typed({ text }: { text: string }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const began = performance.now()
    const lasts = Math.min(850, text.length * 11) / speed()
    let last = 0
    let frame = requestAnimationFrame(function write(now) {
      const count = Math.max(0, Math.min(text.length, Math.ceil(((now - began) / lasts) * text.length)))
      if (count >> 2 !== last >> 2) sound.riffle((count >> 2) % 9)
      last = count
      setShown(count)
      if (count < text.length) frame = requestAnimationFrame(write)
    })
    return () => cancelAnimationFrame(frame)
  }, [text])
  return (
    <span className={`typed ${shown === text.length ? 'done' : ''}`}>
      {text.slice(0, shown)}
      <i>{text.slice(shown)}</i>
    </span>
  )
}

/** The icons go slower and slower until they stop on the right kind. */
async function slowDown(held: HTMLElement, kind: number, wait: number) {
  await nap(wait)
  const icons = held.querySelector<HTMLElement>('.kinds')
  if (!icons || !level()) return
  sound.tap()
  // A copy takes over, so nothing that is drawn meanwhile can change it.
  const copy = icons.cloneNode() as HTMLElement
  const now = Math.round((parseFloat(getComputedStyle(icons).backgroundPositionX) / 100) * (KINDS.length - 1)) % KINDS.length
  copy.style.animationName = 'none'
  const show = (at: number) => (copy.style.backgroundPositionX = `${((at % KINDS.length) / (KINDS.length - 1)) * 100}%`)
  show(now)
  icons.after(copy)
  icons.style.visibility = 'hidden'
  try {
    const steps = 3 + ((((kind - now - 3) % KINDS.length) + KINDS.length) % KINDS.length)
    for (let i = 0; i <= steps; i++) {
      show(now + i)
      sound.tick(i)
      kick(copy, 1.08, 90)
      await nap(34 + i * i * 2.4)
    }
    await nap(110)
  } finally {
    drop(copy)
  }
}

/** The item bursts out in white and takes its own colour. */
function burstOut(held: HTMLElement, color: string) {
  const item = held.querySelector<HTMLElement>('.ritual-item')
  const picture = item?.querySelector('img')
  if (!item || !picture || !level()) return
  const at = middle(item)
  const wide = item.getBoundingClientRect().width
  sound.magic()
  sound.glow()
  ring(at, color, Math.max(26, (wide / pixel()) * 1.1), 3)
  burst(at, { n: 34, colors: [color, WHITE, '#ffffff'], speed: 2.8, up: 0.9, life: 32, size: 3, spread: wide * 0.7 })
  move(picture, [
    { transform: 'scale(.2) rotate(-24deg)', filter: 'brightness(0) invert(1)' },
    { transform: 'scale(1.35)', filter: 'brightness(0) invert(1)', offset: 0.45 },
    { transform: 'scale(1)', filter: 'none' },
  ], 340)
  const name = held.querySelector('b')
  if (name) move(name, frames((k) => ({ opacity: k, letterSpacing: `${(1 - k) * 0.3}em`, color }), 6), 240)
}
