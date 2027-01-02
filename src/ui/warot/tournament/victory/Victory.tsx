import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { nameOf } from '../../../../engine/people'
import { OwnedBy } from '../../../cards/worn'
import { Dyed } from '../../../feel/dyes/Dyed'
import { musicOnce } from '../../../feel/music'
import { shake } from '../../../feel/moves'
import { burst, rain, ring } from '../../../feel/particles'
import { lasting, level, move, wantsStillness } from '../../../feel/run'
import { sound } from '../../../feel/sound'
import { middle } from '../../../feel/stage'
import { COLORS, type Guest } from '../../../table/people'
import { PixelPicture } from '../../../table/PixelPicture'
import { Earned } from '../../../profile/Earned'
import { Sitter } from '../../../table/Portrait'
import { screenStyle, type Screen } from '../../../table/screen'
import { tarotInfo } from '../../info'
import { TarotCard } from '../../pieces/TarotCard'
import { Score } from '../Board'
import type { BoardInfo } from '../boardData'
import { paintHall, swordOf } from './hall'
import { CHORD, victoryPlaces } from './places'
import '../../../feel/victory.css'

/*
 * The end of a tournament: a hall in the winner's colour. Trumpets come in from both sides, and with their notes the
 * banners roll down. On the last chord the winner leaps onto the steps, and the swords of everybody they beat drop into the
 * stone beside them. Only the show: the board already knows who won. From design/feel/warot-victory.js.
 */

interface Props {
  board: BoardInfo & { champion: number }
  you: number
  people: Guest[]
  screen: Screen
  /** For whoever only watches: it goes on by itself. */
  goesOn: boolean
  onDone: () => void
}
/** How long the hall is there before the first note, and the finished picture for whoever only watches, in milliseconds. */
const BEFORE = 620
const FOR_WATCHERS = 5200
const ALL = 99
/** What has come so far. The swords follow one after another. */
const WINNER = 1
const CROWN = 2
const NAME = 3
const TAROTS = 4
const SWORDS = 5
const GOLD = '#ffd36a'
const PALE = '#fff6d8'

/** What a computer player was like all along. */
const Kind = ({ of: { brain }, style }: { of: Guest; style?: CSSProperties }) =>
  brain && (
    <small className="victory-kind" style={style}>
      <i>{brain[0]} </i>
      <i>{brain[1]}</i>
    </small>
  )

const inU = (value: number) => `calc(${value.toFixed(3)} * var(--u))`

export function Victory({ board, you, people, screen, goesOn, onDone }: Props) {
  const { champion, rows } = board
  const root = useRef<HTMLDivElement>(null)
  const isPlain = useRef(level() === 0).current
  const [seen, setSeen] = useState(isPlain ? ALL : 0)
  /** Everything has been seen, so a click goes on. */
  const [isDone, setDone] = useState(isPlain)
  /** When the first note is, on the clock of the page. */
  const first = useRef(isPlain ? -ALL * 1000 : performance.now() + BEFORE)
  const winner = people[champion]
  const own = COLORS[winner.color]
  const name = (seat: number) => (seat === you ? 'You' : nameOf(people[seat]))
  const title = `${name(champion)} won`
  const others = rows.map((_, seat) => seat).filter((seat) => seat !== champion && people[seat]).sort((a, b) => rows[b].wins - rows[a].wins || rows[a].losses - rows[b].losses || a - b)
  const hasKinds = people.some(({ brain }) => brain)
  const tarots = useMemo(() => rows[champion].tarots.map(tarotInfo), [rows, champion])
  const places = useMemo(() => victoryPlaces(screen, others.length, tarots.length, title.length, hasKinds), [screen, others.length, tarots.length, title.length, hasKinds])

  const [back, front] = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)]
  useLayoutEffect(() => paintHall([back.current!, front.current!], screen, places, winner, () => (performance.now() - first.current) / 1000), [screen, places, winner.color, winner.special])

  // ---------- What happens, in its order ----------

  const isShowing = useRef(false)
  const part = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null
  /** Waits. Once the show has been cut short it never comes back. */
  const wait = (ms: number) => new Promise<void>((go) => void setTimeout(() => isShowing.current && go(), ms))
  const show = (upTo: number) => flushSync(() => setSeen(upTo))
  const colors = [own, GOLD, PALE]

  const play = useEffectEvent(async () => {
    move(root.current!, [{ opacity: 0 }, { opacity: 1 }], 260, { easing: 'steps(6)' })
    sound.whoosh()
    const until = (seconds: number) => wait(Math.max(0, first.current + seconds * 1000 - performance.now()))
    for (const { rolls } of places.banners) {
      void until(rolls).then(() => {
        sound.drag()
        return wait(330)
      }).then(() => sound.thud(3))
    }
    await until(CHORD - 0.02)

    // The winner leaps up onto the steps.
    show(WINNER)
    const person = part('.victory-winner')!
    const leap = move(person, [{ transform: 'translateY(70%) scale(.9, 1.1)', opacity: 0 }, { transform: 'translateY(-34%) scale(.94, 1.08)', opacity: 1, offset: 0.45 }, { transform: 'translateY(4%) scale(1.12, .86)', offset: 0.78 }, { transform: 'none' }], 460, { easing: 'steps(12)' })
    const spot = middle(person)
    burst(spot, { n: 90, colors, speed: 5.4, up: 1.8, mark: 'any', life: 54, spread: person.offsetWidth })
    ring(spot, own, 120, 5)
    ring(spot, PALE, 70, 3)
    const flash = part('.victory-flash')
    if (flash) move(flash, [{ opacity: 0.75 }, { opacity: 0 }], 360, { easing: 'steps(7)' })
    sound.slam(1)
    await leap.finished
    if (!isShowing.current) return
    shake(4)
    sound.thud(6)

    // The crown, then the name.
    show(CROWN)
    const crown = part('.victory-crown')!
    sound.crown()
    const falls = move(crown, [{ transform: `translateY(${-46 * screen.u}px) rotate(-260deg)` }, { transform: 'translateY(6%) rotate(8deg)', offset: 0.75 }, { transform: 'none' }], 340, { easing: 'steps(12)' })
    await falls.finished
    if (!isShowing.current) return
    ring(middle(crown), '#ffd35a', 36, 3)
    burst(middle(crown), { n: 26, colors: ['#ffd35a', PALE], speed: 2.6, up: 1, life: 30 })
    show(NAME)
    sound.slam(0.6)
    rain(2600, colors)
    move(part('.victory-name')!, [{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 260, { easing: 'steps(12)' })
    await wait(lasting(420))

    // Their Tarots rise behind them and stay there, half see-through.
    show(TAROTS)
    const cards = [...root.current!.querySelectorAll<HTMLElement>('.victory-tarot')]
    if (cards.length > 0) sound.magic()
    cards.forEach((card, i) => {
      move(card, [{ opacity: 0, transform: 'translateY(46%) scale(.7)' }, { opacity: 0.95, transform: 'translateY(-6%) scale(1.05)', offset: 0.6 }, { transform: 'none' }], 520, { delay: i * 130, fill: 'backwards', easing: 'steps(13)' })
      void wait(lasting(i * 130 + 240)).then(() => {
        sound.star(3 + i, 4)
        burst(middle(card), { n: 22, colors, speed: 2.4, up: 0.6, life: 34, spread: card.offsetWidth })
      })
    })
    await wait(lasting(cards.length > 0 ? 300 + cards.length * 130 : 0))

    // The swords of the others.
    for (const [i, seat] of others.entries()) {
      show(SWORDS + i)
      sound.swing(0.7)
      const place = part(`[data-sword="${seat}"]`)!
      const sword = place.querySelector<HTMLElement>('i')!
      const words = place.querySelector<HTMLElement>('span')!
      const drop = move(sword, [{ transform: `translateY(${-78 * screen.u}px) rotate(14deg)` }, { transform: 'translateY(5%)', offset: 0.82 }, { transform: 'none' }], 250, { easing: 'steps(9)' })
      move(words, [{ opacity: 0 }, { opacity: 0, offset: 0.64 }, { opacity: 1 }], 390, { easing: 'steps(11)' })
      await drop.finished
      if (!isShowing.current) return
      const { left, bottom, width } = sword.getBoundingClientRect()
      sound.clash(0.5)
      sound.thud(4)
      shake(2)
      burst([left + width / 2, bottom], { n: 24, colors: ['#77708a', '#3d384a', COLORS[people[seat].color]], speed: 2.8, up: 1.5, life: 28, spread: 4 * screen.u })
      move(sword, [{ rotate: '0deg' }, { rotate: '5deg', offset: 0.2 }, { rotate: '-4deg', offset: 0.45 }, { rotate: '2deg', offset: 0.7 }, { rotate: '0deg' }], 420)
      await wait(lasting(150))
    }
    finish()
  })
  const finish = () => {
    isShowing.current = false
    setSeen(ALL)
    setDone(true)
  }
  /** To the finished picture, in the hall as well. */
  const jump = () => {
    first.current -= ALL * 1000
    finish()
  }
  useEffect(() => {
    if (isPlain) return
    isShowing.current = true
    // Turning the phone ends every movement. Then it is simply finished.
    play().catch(() => {
      if (isShowing.current) jump()
    })
    return () => void (isShowing.current = false)
  }, [])
  // The music is always as long as it is, however fast the game is.
  useEffect(() => {
    let end: (() => void) | null = null
    const timer = window.setTimeout(() => {
      end = musicOnce('victory')
      // Without the music there are at least two trumpets.
      if (!end && !isPlain) sound.trumpet()
    }, isPlain ? 0 : BEFORE)
    return () => {
      clearTimeout(timer)
      end?.()
    }
  }, [])
  // Fireworks, for as long as it stays.
  useEffect(() => {
    if (!isDone || isPlain) return
    let many = 0
    const timer = window.setInterval(() => {
      if (document.hidden) return
      burst([window.innerWidth * (0.12 + Math.random() * 0.76), window.innerHeight * (0.1 + Math.random() * 0.3)], { n: 34, colors: [own, GOLD, PALE], speed: 3.4, up: 0.6, g: 0.07, life: 46, size: 2 })
      if (many++ < 4) sound.puff(1)
    }, 1500)
    return () => clearInterval(timer)
  }, [isDone, own])

  // ---------- Going on ----------

  const leave = useEffectEvent(() => onDone())
  useEffect(() => {
    if (!isDone || !goesOn) return
    const timer = window.setTimeout(leave, lasting(FOR_WATCHERS))
    return () => clearTimeout(timer)
  }, [isDone, goesOn])
  const click = useEffectEvent(() => {
    if (isDone) {
      sound.ready(2)
      return leave()
    }
    // The press that came before this screen does not count.
    if (performance.now() - first.current < 200) return
    root.current?.getAnimations({ subtree: true }).forEach((animation) => !(animation instanceof CSSAnimation) && animation.finish())
    jump()
  })
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) return
      event.preventDefault()
      click()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const on = (from: number) => (seen >= from ? 'on' : '')
  return (
    <div
      ref={root}
      className={['victory', screen.shape, places.isMany && 'many', wantsStillness() && 'still'].filter(Boolean).join(' ')}
      style={{ ...screenStyle(screen), width: '100%', height: '100%', '--own': own } as CSSProperties}
      role="dialog"
      aria-label={`${title} the tournament`}
      onClick={() => click()}
    >
      <canvas ref={back} aria-hidden="true" />
      <div className={`victory-tarots ${on(TAROTS)}`} aria-hidden="true">
        <OwnedBy of={champion === you ? null : (winner.worn ?? {})}>
          {places.tarots.map(({ left, top, wide, lean, isMiddle }, i) => (
            <div key={i} className="victory-tarot" style={{ left: inU(left), top: inU(top), width: inU(wide), rotate: `${lean}deg`, opacity: isMiddle ? 0.8 : 0.62 }}>
              <div style={{ animationDelay: `${-i * 1.3}s` }}>
                <TarotCard tarot={{ ...tarots[i], slots: [] }} />
              </div>
            </div>
          ))}
        </OwnedBy>
      </div>
      <div className={`victory-winner ${on(WINNER)}`} style={{ left: inU(places.winner.left), top: inU(places.winner.top) }}>
        <Sitter person={winner} tall={places.winner.tall} u={screen.u} around="uncrowned" />
      </div>
      <canvas ref={front} aria-hidden="true" />
      <div className={`victory-crown ${on(CROWN)}`} style={{ left: inU(places.crown.left), top: inU(places.crown.top), width: inU(places.crown.wide) }}>
        <PixelPicture name="crown" />
      </div>
      {others.map((seat, i) => {
        const { middle: x, top, tall } = places.swords[i]
        return (
          <div key={seat} data-sword={seat} className={`victory-sword ${on(SWORDS + i)}`} style={{ left: inU(x), top: inU(top), '--own': COLORS[people[seat].color] } as CSSProperties}>
            <i style={{ height: inU(tall) }}>
              <img src={swordOf(people[seat].color)} alt="" />
            </i>
            <span>
              <b style={{ fontSize: inU(places.name(name(seat).length)) }}><Dyed of={people[seat]}>{name(seat)}</Dyed></b>
              <em style={{ fontSize: inU(places.score) }}>
                <Score wins={rows[seat].wins} losses={rows[seat].losses} />
              </em>
              <Kind of={people[seat]} style={{ fontSize: inU(places.kind.size), maxWidth: inU(places.kind.wide) }} />
            </span>
          </div>
        )
      })}
      <div className={`victory-name ${on(NAME)}`} style={{ top: inU(places.won.top) }}>
        <h2 style={{ fontSize: inU(places.won.size) }}><Dyed of={winner}>{name(champion)}</Dyed> won</h2>
        <div>
          <Score wins={rows[champion].wins} losses={rows[champion].losses} />
          <Kind of={winner} />
        </div>
      </div>
      {!isPlain && <div className="victory-flash" />}
      {isDone && <div className="earned-corner"><Earned /></div>}
      {isDone && !goesOn && <button className="victory-go">{isTouch ? 'Tap' : 'Click'} to continue</button>}
    </div>
  )
}
