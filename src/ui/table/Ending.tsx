import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react'
import { asset } from '../assets'
import { middle } from '../feel/stage'
import { kick, redSide, shake } from '../feel/moves'
import { burst, confetti, paperRain, ring, twinkles } from '../feel/particles'
import { later, level, move, speed } from '../feel/run'
import { sound } from '../feel/sound'
import type { Screen } from './screen'
import './ending.css'

export interface EndingInfo {
  /** Null when nobody won. */
  won: boolean | null
  /** The whole game, not only a round. */
  isGame: boolean
  /** A line under it: "Ash wins the round". */
  note: string
}

interface Props extends EndingInfo {
  screen: Screen
  /** How far down the middle of the words is, in u. */
  y: number
  /** Something is open over the table, so a click is not meant for this. */
  covered: boolean
  onDone: () => void
}

/** How large the letters are, in u: a round won, a round lost, and a whole game. */
const LETTERS = {
  computer: { won: 15.5, lost: 10.5, game: 17 },
  sideways: { won: 11, lost: 7.6, game: 12 },
  upright: { won: 15, lost: 8.2, game: 12.5 },
}
const PARTY = ['#f2b632', '#ff4f9a', '#7fd6c2', '#fbf1de', '#6aa7ff', '#ff7f32']
const random = (from: number, to: number) => from + Math.random() * (to - from)

/** Buttons that do something of their own. Cards and lanes do not count: a click on those goes on, like anywhere else. */
const OWN_CLICK = 'button:not(:disabled, .fan-card, .lane-tap, .ending-next), input, label, .veil'
const isOwnClick = (event: Event) => event.target instanceof Element && event.target.closest(OWN_CLICK) !== null

/**
 * Round won, Round lost, Victory or Defeat, across the middle of the table. It stays until the player clicks or taps
 * anywhere, once the words "Click to continue" have appeared. Turning the phone keeps it.
 */
export function Ending({ won, isGame, note, screen, y, covered, onDone }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const effects = level()
  const sizes = LETTERS[screen.shape]
  const size = isGame ? sizes.game : won ? sizes.won : sizes.lost
  const text = won === null ? (isGame ? 'A draw' : 'No winner') : isGame ? (won ? 'Victory' : 'Defeat') : won ? 'Round won' : 'Round lost'
  const letters = useMemo(() => [...text].map(() => ({ d: random(1.5, 2.5), w: random(0, 3) })), [text])
  /** When the crown lands, in milliseconds. */
  const crown = letters.length * 75 + 260

  // The words "Click to continue" come up once the show has been seen.
  useEffect(() => {
    const wait = !effects ? 250 : isGame ? (won ? 2300 : 1900) : 1000
    const timer = setTimeout(() => setReady(true), wait / speed())
    return () => clearTimeout(timer)
    // Only once, however the settings change meanwhile.
  }, [])

  const goOn = useEffectEvent(() => {
    if (!ready || covered) return
    sound.pick(3)
    onDone()
  })
  const isCovered = useEffectEvent(() => covered)
  useEffect(() => {
    const block = (event: Event) => {
      if (isCovered() || isOwnClick(event)) return
      // Nothing under the words may also take this click.
      event.stopImmediatePropagation()
      if (event.type === 'click') goOn()
    }
    const key = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== 'Enter' && event.key !== ' ') || isCovered() || isOwnClick(event)) return
      event.preventDefault()
      goOn()
    }
    window.addEventListener('pointerdown', block, true)
    window.addEventListener('click', block, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', block, true)
      window.removeEventListener('click', block, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [])

  // The sound and the particles. Turning the phone stops them; only the stars come back.
  const shown = useRef(false)
  const play = useEffectEvent(() => {
    const word = box.current!.querySelector<HTMLElement>('.ending-word')!
    if (shown.current) return won && !isGame ? twinkles(word) : undefined
    shown.current = true
    const { innerWidth: width, innerHeight: height } = window
    if (won === null) later(60, () => sound.even())
    else if (won) {
      later(isGame ? letters.length * 75 + 120 : 120, () => {
        sound.win(isGame ? 5 : 3)
        if (!isGame) return
        for (const x of [0.06, 0.94]) confetti([width * x, height * 0.72], 90, PARTY, x < 0.5 ? 1 : -1)
        ring([width / 2, middle(word)[1]], '#f2b632', 120, 3)
      })
      if (!isGame) return twinkles(word)
      letters.forEach((_, i) =>
        later(150 + i * 75, () => {
          sound.land(0.5)
          sound.pop(i + 2, 0.8)
          shake(0.8)
        }),
      )
      later(900, () => paperRain(2600, PARTY))
      later(1300, () => {
        for (const x of [0.2, 0.8]) confetti([width * x, height * 0.8], 60, PARTY, x < 0.5 ? 0.4 : -0.4)
      })
      later(crown + 341, () => {
        const gold = box.current?.querySelector('.ending-crown')
        if (!gold) return
        const { bottom, width: wide } = gold.getBoundingClientRect()
        const [x, at] = middle(gold)
        sound.crown()
        shake(3)
        ring([x, at], '#f2b632', 90, 3)
        burst([x, bottom], { n: 50, colors: ['#f2b632', '#ffe68f', '#fbf1de'], speed: 3.6, up: 1, life: 44, size: 3, spread: wide })
        if (level()) move(word, [{ scale: 1 }, { scale: '1.05 .88' }, { scale: 1 }], 200)
      })
    } else {
      later(isGame ? 400 : 240, () => {
        sound.defeat(isGame)
        shake(isGame ? 4.5 : 1.8)
        if (isGame) redSide('low', 1)
        burst(middle(word), { n: isGame ? 60 : 20, colors: ['#c51108', '#7a0b0b', '#ff4a3d'], speed: isGame ? 3.4 : 2, up: 0.4, life: isGame ? 70 : 34, size: 3, spread: size * 3 * screen.u })
      })
    }
  })
  useEffect(() => play(), [screen.shape, screen.u])
  useEffect(() => {
    if (ready) kick(box.current!.querySelector('.ending-next'), 1.08)
  }, [ready])

  const kind = won === null ? 'even' : won ? 'win' : 'loss'
  const style = { '--s': size, '--y': y, '--rush': 1 / speed(), '--crown': `${crown}ms` } as CSSProperties
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    <div ref={box} className={`ending ${kind} ${isGame ? 'big' : ''} ${effects === 1 ? 'calm' : effects ? '' : 'plain'} ${ready ? 'ready' : ''}`} style={style}>
      {won === false && (
        <div className="glare">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {won && isGame && <div className="halo" />}
      <h2 className="ending-word" aria-label={text}>
        {[...text].map((letter, i) =>
          letter === ' ' && screen.shape === 'upright' && won && !isGame ? (
            <em key={i} />
          ) : (
            <span key={i} aria-hidden="true" style={{ '--i': i, '--d': `${letters[i].d}s`, '--w': `${-letters[i].w}s`, '--v': i % 2 ? 'reverse' : 'normal' } as CSSProperties}>
              <b>{letter === ' ' ? '\u00a0' : letter}</b>
            </span>
          ),
        )}
      </h2>
      {won && isGame && <img className="ending-crown" src={asset('art/effects/crown.png')} alt="" />}
      <div className="ending-foot">
        <p>{note}</p>
        <button className="ending-next" tabIndex={ready ? 0 : -1} onClick={goOn}>
          {isTouch ? 'Tap' : 'Click'} to continue
        </button>
      </div>
    </div>
  )
}
