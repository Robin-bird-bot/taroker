import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { isReaper, type Person } from '../../engine/people'
import { wholePixels } from '../door/Front'
import type { AnyCard } from '../cards/catalogue'
import { Dyed } from '../feel/dyes/Dyed'
import { backOfCard } from '../feel/cards'
import { kick } from '../feel/moves'
import { burst, ring } from '../feel/particles'
import { hold, drop, lasting, level, move, wantsStillness } from '../feel/run'
import { sound } from '../feel/sound'
import { middle, stage } from '../feel/stage'
import { COLORS } from '../table/people'
import { Pile } from '../table/Pile'
import { PixelPicture } from '../table/PixelPicture'
import { Sitter } from '../table/Portrait'
import { screenStyle, useScreen, type Screen } from '../table/screen'
import { halfShape, lineAcross, paintHalf } from './duelSky'
import '../feel/duel.css'

/*
 * Head to head: both characters across from each other, before a game and between its rounds. It shows how many cards each
 * has left, which decides the game, and the rounds each has won, which does not. It changes nothing by itself.
 * As `duel` in design/feel/warot-head-to-head.js.
 */

/** You, and then the other player. */
type Both<T> = [you: T, them: T]
export interface DuelInfo {
  people: Both<Person>
  names: Both<string>
  /** Cards left, before and now. */
  from: Both<number>
  to: Both<number>
  /** Rounds won, before and now. */
  was: Both<number>
  now: Both<number>
  /** The game has not begun yet: the characters run at each other, and the cards fly onto the piles. */
  isFirst: boolean
}
interface Props extends DuelInfo {
  /** Who is ready. Null as soon as it goes on. */
  ready: Both<boolean> | null
  /** Whether two people have to wait for each other. Then everyone sees who is ready. */
  isShared: boolean
  /** Something is open over it, so a key is not meant for this. */
  covered: boolean
  /** They want to go on. */
  onReady: () => void
  onMenu: () => void
  /** The halves are gone, and the table is there. */
  onDone: () => void
}
const SIDES = [0, 1] as const
/** When the Reaper's bell rings, in milliseconds. */
const BELL = 700
type Side = (typeof SIDES)[number]

/** Who looks away from the middle, on the left and on the right. They are turned round. */
const TURNED: Both<number[]> = [[0, 7, 14], [17, 21]]
const back = ({ color }: Person): AnyCard => ({ kind: 'back', id: 'back', of: 'playing', owner: color })

/** Where a character stands and the edge of the table is, in u, and how large one pixel of the picture is. */
function placesFor({ shape, u, full, height }: Screen) {
  const isUpright = shape === 'upright'
  const isSideways = shape === 'sideways'
  const tall = Math.min(isUpright ? height * 0.31 : height * 0.6, ((isUpright ? full * 0.74 : full * 0.42) * 88) / 102)
  const pixel = wholePixels((tall * u) / 88) / u
  const edge = height * (isSideways ? 0.735 : 0.765)
  const spots: Both<{ x: number; bottom: number }> = isUpright
    ? [{ x: 0.44 * full, bottom: height * 0.862 }, { x: 0.56 * full, bottom: height * 0.5 + 2 / u }]
    : [{ x: 0.225 * full, bottom: edge }, { x: 0.775 * full, bottom: edge }]
  return { isUpright, isSideways, spots, tall: 88 * pixel, wide: 102 * pixel }
}

const inU = (value: number) => `calc(${value.toFixed(3)} * var(--u))`
/** The Ready sign stands on the edge of the table. The upper one on a phone hangs from it. */
function readyAt(side: Side, screen: Screen): CSSProperties {
  const { isUpright, spots } = placesFor(screen)
  const { x, bottom } = spots[side]
  if (side === 0 && isLow(screen)) return { left: inU(screen.full * 0.2), top: inU(bottom) }
  return { left: inU(x), top: inU(isUpright && side === 1 ? screen.height - spots[0].bottom : bottom) }
}
/** On a short upright screen there is no room under the name, so "Tap to continue" is above the edge of the table. */
const isLow = ({ shape, height }: Screen) => shape === 'upright' && height < 100
const wordsAt = (screen: Screen, isWaiting: boolean): CSSProperties | undefined =>
  isLow(screen) ? { bottom: inU(screen.height - placesFor(screen).spots[0].bottom + 2), ...(isWaiting && { justifyContent: 'flex-end', paddingRight: inU(3) }) } : undefined

export function Duel({ people, names, from, to, was, now, isFirst, ready, isShared, covered, onReady, onMenu, onDone }: Props) {
  const [box, screen] = useScreen()
  const root = useRef<HTMLDivElement>(null)
  const effects = useRef(level())
  const isPlain = effects.current === 0
  const withReaper = isReaper(people[1])
  const [cards, setCards] = useState(isPlain ? to : from)
  const [score, setScore] = useState(isPlain ? now : was)
  /** How much has come up: your name and pile, theirs, and the score. */
  const [shown, setShown] = useState(isPlain ? 3 : 0)
  /** Everything has been seen, so a click counts. */
  const [armed, setArmed] = useState(isPlain)
  const [isLeaving, setLeaving] = useState(false)
  const isUpright = screen?.shape === 'upright'
  const isOver = ready === null
  const isReady = (side: Side) => isShared && (ready?.[side] ?? true)

  const part = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null
  const half = (side: Side) => part(`.duel-half.d${side}`)
  const character = (side: Side) => part(`.d${side} .duel-moves`)
  const number = (side: Side) => part(`.d${side} .duel-cards > u`)
  const colors = people.map(({ color }) => COLORS[color]) as Both<string>
  /** Toward the other player. */
  const toward = (side: Side): [number, number] => (isUpright ? [0, side ? 1 : -1] : [side ? -1 : 1, 0])
  const outside = (side: Side) => (isUpright ? `0 ${side ? -104 : 104}%` : `${side ? 104 : -104}% 0`)

  // ---------- What happens, in its order ----------

  const quake = (power = 1) => {
    if (level() < 2 || !root.current) return
    const jolt = () => `${((Math.random() - 0.5) * power * stage.u * 0.9).toFixed(1)}px`
    move(root.current, Array.from({ length: 7 }, (_, i) => ({ translate: i === 6 ? '0 0' : `${jolt()} ${jolt()}` })), 240, { easing: 'steps(7)' })
  }
  const sparks = (many: number, speed = 3) => {
    const [[ax, ay], [bx, by]] = lineAcross(isUpright)
    for (let i = 0; i < many; i++) {
      const at = Math.random()
      burst([(ax + (bx - ax) * at) * window.innerWidth, (ay + (by - ay) * at) * window.innerHeight], { n: 5, colors: ['#fff6e6', ...colors], speed, up: 0.5, life: 30, size: 3 })
    }
  }
  /** A card comes onto a pile, or is thrown off it. */
  const flyCard = (side: Side, isComing: boolean) => {
    const pile = part(`.d${side} .duel-cards`)?.firstElementChild
    if (!pile || !level()) return
    const { u } = stage
    const { left, top, width, height } = pile.getBoundingClientRect()
    const card = hold(backOfCard(people[side].color), root.current)
    card.className = 'duel-card'
    const wide = width * 0.8
    card.style.cssText = `width:${wide}px;left:${left + width / 2 - wide / 2}px;top:${top + height * 0.35 - wide * 0.7}px`
    const out = side ? 1 : -1
    const drift = (Math.random() - 0.5) * 8 * u
    const turn = (Math.random() - 0.5) * 240
    const way: Keyframe[] = isComing
      ? [{ transform: `translate(${out * window.innerWidth * 0.3}px, ${20 * u}px) rotate(${turn}deg)` }, { transform: 'none' }]
      : [
          { transform: 'none', filter: 'brightness(1.6)' },
          { transform: `translate(${out * 7 * u + drift}px, ${-11 * u}px) rotate(${turn * 0.5}deg)`, filter: 'brightness(1.1)', offset: 0.35, easing: 'ease-in' },
          { transform: `translate(${out * 15 * u + drift * 2}px, ${26 * u}px) rotate(${turn * 1.4}deg)`, filter: 'brightness(.25)' },
        ]
    move(card, way, isComing ? 230 : 620, { easing: 'ease-out', fill: 'forwards' }).onfinish = () => drop(card)
    if (!isComing) burst([left + width / 2, top + height * 0.3], { n: 7, colors: [colors[side], '#fbf1de'], speed: 1.8, up: 1, life: 24, size: 2, spread: width * 0.5 })
  }

  /** Both numbers tick from what they were to what they are. Gives back how long that takes. */
  const count = (later: Later): number => {
    const steps = Math.max(...SIDES.map((side) => Math.abs(to[side] - from[side])))
    if (steps === 0) return 0
    const each = isFirst ? Math.min(40, 1200 / steps) : Math.max(55, Math.min(120, 1100 / steps))
    for (let i = 1; i <= steps; i++) {
      later(i * each, () => {
        const next = SIDES.map((side) => from[side] + Math.sign(to[side] - from[side]) * Math.min(i, Math.abs(to[side] - from[side]))) as Both<number>
        flushSync(() => setCards(next))
        for (const side of SIDES) {
          const all = Math.abs(to[side] - from[side])
          if (i > all) continue
          kick(number(side), i === all ? 1.35 : 1.12, i === all ? 240 : 70)
          if (!isFirst || i % 3 === 0) flyCard(side, isFirst)
        }
        if (!isFirst) return sound.puff(1)
        sound.tick(i * 0.7)
        if (i % 4 === 0) sound.flick(0.5)
      })
    }
    later(steps * each + 90, () => {
      sound.thud(3)
      quake(0.5)
    })
    return steps * each + 90
  }

  /** The winner of the round lunges, the loser is knocked back, and the score goes up. Gives back how long that takes. */
  const point = (later: Later): number => {
    const winner = SIDES.find((side) => now[side] > was[side])
    if (winner === undefined) return 0
    const loser: Side = winner ? 0 : 1
    const lunge = (side: Side, way: [far: number, at: number, light?: string][], ms: number) => {
      const [x, y] = toward(winner)
      const element = character(side)
      if (element) move(element, way.map(([far, offset, filter]) => ({ translate: `${far * x * stage.u}px ${far * y * stage.u}px`, offset, ...(filter && { filter }) })), ms, { easing: 'steps(9)' })
    }
    lunge(winner, [[0, 0], [-4, 0.25], [11, 0.5], [8, 0.65], [0, 1]], 620)
    later(300, () => {
      lunge(loser, [[0, 0, 'brightness(2.2)'], [9, 0.3, 'brightness(1)'], [7, 0.55, 'none'], [0, 1, 'none']], 480)
      sound.clash(0.8)
      quake(2.4)
      sparks(10, 3.4)
    })
    later(620, () => {
      flushSync(() => setScore(now))
      const digit = part(`.duel-score b.s${winner}`)
      sound.star(4, 8)
      sound.coin()
      if (!digit) return
      ring(middle(digit), colors[winner], 46, 3)
      burst(middle(digit), { n: 26, colors: [colors[winner], '#fff6d8'], speed: 2.8, up: 0.7, life: 32, size: 3 })
      move(digit, [{ scale: '2.6 .3' }, { scale: '.8 1.35', offset: 0.55 }, { scale: '1 1' }], 300, { easing: 'steps(8)' })
    })
    return 880
  }

  /** The halves slam together, the characters run at each other before a game, and the rest drops in. */
  const play = useEffectEvent((later: Later) => {
    const meets = isFirst ? 300 : 230
    if (withReaper) later(BELL, sound.toll)
    sound.whoosh()
    for (const side of SIDES) {
      const moving = half(side)
      if (moving) move(moving, [{ translate: outside(side) }, { translate: '0 0' }], meets, { easing: 'cubic-bezier(.5,0,1,.7)', fill: 'backwards' })
      const runner = character(side)
      if (!isFirst || !runner) continue
      const [x, y] = toward(side)
      const at = (across: number, down: number) => `${across * x * stage.u}px ${down * y * stage.u}px`
      move(
        runner,
        [{ translate: at(-60, -46), easing: 'cubic-bezier(.5,0,1,.6)' }, { translate: at(13, 8), offset: 0.5 }, { translate: at(-5, -3), offset: 0.72, easing: 'ease-in-out' }, { translate: '0 0' }],
        760,
        { delay: meets + 60, fill: 'backwards' },
      )
    }
    later(meets, () => {
      sound.slam(2)
      quake(3)
      sparks(16, 3.8)
    })
    if (isFirst) {
      later(meets + 440, () => {
        sound.clash(1)
        quake(2.6)
        ring([window.innerWidth / 2, window.innerHeight * (isUpright ? 0.5 : 0.45)], '#fff6e6', 90, 4)
        sparks(8, 4.4)
      })
    }
    const names = meets + (isFirst ? 700 : 240)
    for (const side of SIDES) {
      later(names + side * 110, () => {
        flushSync(() => setShown(side + 1))
        const info = part(`.d${side} .duel-info`)
        if (info) move(info, [{ translate: '0 60%', opacity: 0 }, { translate: '0 -8%', opacity: 1, offset: 0.7 }, { translate: '0 0' }], 220, { easing: 'steps(6)' })
        sound.land(0.7)
      })
    }
    later(names + 240, () => {
      flushSync(() => setShown(3))
      const plate = part('.duel-score')
      if (plate) move(plate, [{ scale: '2.2', opacity: 0 }, { scale: '.9', opacity: 1, offset: 0.7 }, { scale: '1' }], 240, { easing: 'steps(7)' })
      sound.thud(2)
      quake(1)
    })
    const counts = names + (isFirst ? 460 : 560)
    later(counts, () => {
      const won = isFirst ? 0 : point(later)
      later(won, () => later(count(later), () => setArmed(true)))
    })
  })
  const isMeasured = screen !== null
  useEffect(() => {
    if (!isMeasured) return
    if (isPlain) return void (withReaper && sound.toll())
    const timers: number[] = []
    play((ms, act) => void timers.push(window.setTimeout(act, lasting(ms))))
    return () => timers.forEach((timer) => clearTimeout(timer))
  }, [isMeasured])

  // ---------- Going on ----------

  const goOn = useEffectEvent(() => {
    if (!armed || isOver || covered || isReady(0)) return
    sound.ready(2)
    onReady()
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || covered || (event.key !== 'Enter' && event.key !== ' ')) return
      if (event.target instanceof Element && event.target.closest('.duel-menu')) return
      event.preventDefault()
      goOn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [covered])

  // Somebody else has become ready.
  const areReady = SIDES.map((side) => armed && isReady(side)) as Both<boolean>
  useEffect(() => {
    if (areReady[1]) sound.ready(1)
    if (areReady[1]) kick(part('.duel-ready.r1'), 1.25, 220)
  }, [areReady[1]])
  useEffect(() => {
    if (areReady[0]) kick(part('.duel-ready.r0'), 1.25, 220)
  }, [areReady[0]])

  const finish = useEffectEvent(() => onDone())
  const slideApart = useEffectEvent(() => {
    sound.whoosh()
    for (const element of root.current?.querySelectorAll('.duel-score, .duel-words, .duel-ready') ?? []) {
      move(element, [{ opacity: 1 }, { opacity: 0 }], 110, { easing: 'steps(3)', fill: 'forwards' })
    }
    for (const side of SIDES) {
      const moving = half(side)
      if (moving) move(moving, [{ translate: '0 0' }, { translate: outside(side) }], 380, { easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'forwards' })
    }
  })
  useEffect(() => {
    if (!isOver || !armed) return
    let timer = window.setTimeout(() => {
      if (!level()) return finish()
      setLeaving(true)
      slideApart()
      timer = window.setTimeout(finish, lasting(380))
    }, lasting(isShared ? 420 : 60))
    return () => window.clearTimeout(timer)
  }, [isOver, armed])

  const isWaiting = areReady[0] && !isOver
  const isTouch = window.matchMedia('(pointer: coarse)').matches
  return (
    <div ref={box} className="duel-room">
      {screen && (
        <div
          ref={root}
          className={`duel ${screen.shape} ${isLeaving ? 'leaving' : ''} ${wantsStillness() ? 'still' : ''}`}
          style={{ ...screenStyle(screen), width: '100%' }}
          role="dialog"
          aria-label={`${names[0]} against ${names[1]}`}
          // Nothing under it may take a click that was meant for this.
          onClick={goOn}
        >
          {SIDES.map((side) => (
            <Half key={side} side={side} screen={screen} person={people[side]} name={names[side]} cards={cards[side]} isShown={shown > side} />
          ))}
          <div className={`duel-score ${shown > 2 ? '' : 'pre'}`} style={{ '--a': colors[0], '--b': colors[1] } as CSSProperties} role="img" aria-label={`Rounds won: ${score[0]} to ${score[1]}`}>
            <b className="s0">{score[0]}</b>
            <i />
            <b className="s1">{score[1]}</b>
          </div>
          {SIDES.map(
            (side) =>
              areReady[side] && (
                <span key={side} className={`duel-ready r${side}`} style={{ '--c': colors[side], ...readyAt(side, screen) } as CSSProperties}>
                  <PixelPicture name="check" />
                  Ready
                </span>
              ),
          )}
          <div className="duel-words" style={wordsAt(screen, isWaiting)}>
            {armed && !isOver && (
              <span className="duel-goes">
                {isWaiting ? (
                  <span className="dots" role="status" aria-label={`Waiting for ${names[1]}`}>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <button className="duel-go" autoFocus>
                    {isTouch ? 'Tap' : 'Click'} to continue
                  </button>
                )}
              </span>
            )}
            {isWaiting && (
              <button
                className="tb quiet duel-menu"
                onClick={(event) => {
                  event.stopPropagation()
                  onMenu()
                }}
              >
                Menu
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
/** Does something after so many milliseconds, unless all of this is gone by then. */
type Later = (ms: number, act: () => void) => void

function Half({ side, screen, person, name, cards, isShown }: { side: Side; screen: Screen; person: Person; name: string; cards: number; isShown: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { isUpright, isSideways, spots, tall, wide } = placesFor(screen)
  const color = COLORS[person.color]
  const { x, bottom } = spots[side]
  const [width, height] = [Math.round(screen.full * screen.u), Math.round(screen.height * screen.u)]
  useLayoutEffect(
    () => paintHalf(canvas.current!, color, side === 1, isUpright, screen.shape === 'computer' ? Math.max(2, Math.round(width / 480)) : 2),
    [color, side, isUpright, width, height],
  )
  /** On an upright phone the upper table hangs from the top of the screen. */
  const hangs = isUpright && side === 1
  const below = spots[0].bottom
  const info = isUpright ? { [hangs ? 'bottom' : 'top']: inU(below + 1.6) } : { top: inU(bottom + (isSideways ? 1.2 : 2.4)), left: side ? '54%' : 0, width: '46%' }
  return (
    <div className={`duel-half d${side}`} style={{ clipPath: halfShape(isUpright, side === 1), '--c': color } as CSSProperties}>
      <canvas ref={canvas} />
      <span className="duel-person" style={{ left: inU(x - wide / 2), top: inU(bottom - tall) }}>
        <span className="duel-moves">
          <span className={!isUpright && TURNED[side].includes(person.character) ? 'turned' : ''}>
            <Sitter person={{ ...person, inCardColors: false }} tall={tall} u={screen.u} place={side * 1.5} around />
          </span>
        </span>
      </span>
      <i className={`duel-table ${hangs ? 'hangs' : ''}`} style={hangs ? { bottom: inU(below) } : { top: inU(bottom) }} />
      <div className={`duel-info ${isShown ? '' : 'pre'}`} style={info}>
        <b><Dyed of={person}>{name}</Dyed></b>
        <div className="duel-cards" role="img" aria-label={`${cards} cards left`}>
          <Pile game="warot" count={cards} top={back(person)} />
          <u>{cards}</u>
        </div>
      </div>
    </div>
  )
}
