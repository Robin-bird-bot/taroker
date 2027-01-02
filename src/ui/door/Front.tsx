import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { GAME_INFO, GAMES, type Game } from '../../data'
import { asset } from '../assets'
import { level, wantsStillness } from '../feel/run'
import { musicOfSide, playMusic } from '../feel/music'
import { sound, wasTouched } from '../feel/sound'
import { gameToReturnTo } from '../online'
import { mustAsk } from '../profile/Who'
import { go, goBack, routeAt } from '../router'
import { Sitter } from '../table/Portrait'
import { screenStyle, useScreen, type Screen } from '../table/screen'
import { SPOTS, theWorld, useBackdrop } from './Backdrop'
import { Menu } from './Menu'
import { VersionTag } from './WhatIsNew'
import { lineFor, MIDDLE } from './worlds'

/*
 * The first screen and the main menus of both games, which are one and the same screen: the line between the two worlds
 * sweeps across and the menu takes shape behind it. As `openDoor` in design/feel/front-door-and-room.js.
 */

const LOGO_WIDE: Record<Game, number> = { taroker: 218, warot: 170 }
/** The three on each side, with the one in the middle last and in front: character, and which side of it. */
const CAST: Record<Game, [character: number, side: -1 | 0 | 1][]> = {
  taroker: [[18, -1], [2, 1], [1, 0]],
  warot: [[13, -1], [7, 1], [15, 0]],
}
/** Purple and red. */
const CAST_COLOR: Record<Game, number> = { taroker: 4, warot: 1 }

/** A size in pixels as a whole number of the device's own, so that no pixel of a picture is larger than another. */
export const wholePixels = (size: number) => {
  const ratio = window.devicePixelRatio || 1
  return Math.max(1, Math.round(size * ratio)) / ratio
}
export const Logo = ({ game, pixel }: { game: Game; pixel: number }) => (
  <img className="logo" src={asset(`art/menu/title-${game}.png`)} alt={GAME_INFO[game].name} style={{ width: LOGO_WIDE[game] * pixel }} draggable={false} />
)

// ---------- Moving ----------

const RISE = [{ transform: 'translateY(110%)' }, { transform: 'none' }]
const SINK = [{ transform: 'none' }, { transform: 'translateY(110%)' }]
/** Moves in steps, like everything here. With `stays` it is left where it ends. */
function fly(element: Element | null | undefined, frames: Keyframe[], ms: number, { stays, ...options }: KeyframeAnimationOptions & { stays?: boolean } = {}): Promise<unknown> {
  if (!element) return Promise.resolve()
  const flight = element.animate(frames, { duration: ms, easing: 'steps(12)', fill: stays ? 'both' : 'backwards', ...options })
  return flight.finished.catch(() => {})
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** From where a title was to where it is now. */
function flyLogo(logo: Element, from: DOMRect) {
  const to = logo.getBoundingClientRect()
  const [x, y] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2]
  return fly(logo, [{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: 'none' }], 420)
}

// ---------- The screen ----------

/** What is there right now. While it changes that is a side and the menu at once. */
interface Stage {
  sides: readonly Game[]
  menu: Game | null
}
const stageOf = (game: Game | null): Stage => (game ? { sides: [], menu: game } : { sides: GAMES, menu: null })

/** Click to start covers the first screen once, until the page is loaded again. */
let hasStarted = false
/** Whether this visit has already looked for a game that is still going on. */
let hasLooked = false

/** `game` is whose main menu it is, or null for the first screen. */
export function Front({ game }: { game: Game | null }) {
  const [box, screen] = useScreen()
  const root = useRef<HTMLElement>(null)
  const [stage, setStage] = useState(() => stageOf(game))
  const [over, setOver] = useState<Game | null>(null)
  const [isAsleep, setAsleep] = useState(() => game === null && !hasStarted && !wasTouched())
  const isMoving = useRef(false)
  const shown = useRef(game)
  const wanted = useRef(game)
  const shape = screen?.shape

  /** The sides end where the line is. */
  const clip = () => {
    const world = theWorld()
    if (!world) return
    for (const side of root.current?.querySelectorAll<HTMLElement>('.side') ?? []) side.style.clipPath = world.clip(side.dataset.game as Game)
  }
  useBackdrop((world) => {
    world.onLine = clip
    if (!isMoving.current && shape) world.set({ line: game ? lineFor(game) : MIDDLE, base: game ? SPOTS[shape].base : 1, ring: game ? 1 : 0, ...ringOf(shape) })
  }, screen)
  useEffect(() => () => {
    const world = theWorld()
    if (world?.onLine === clip) world.onLine = null
  }, [])
  // The buttons are drawn before anybody knows where the line is.
  useLayoutEffect(clip, [stage, screen])

  const find = (what: string) => root.current?.querySelector(what) ?? null
  const isHere = () => root.current?.isConnected ?? false

  async function choose(to: Game) {
    const world = theWorld()
    if (!world || !shape) return
    setOver(to)
    sound.slam(1)
    sound.whoosh()
    if (to === 'taroker') for (let i = 0; i < 5; i++) setTimeout(() => sound.star(i, 5), 90 + i * 70)
    await world.go('line', lineFor(to), 640)
    const from = find(`.side[data-game=${to}] .logo`)?.getBoundingClientRect()
    if (!from || !isHere()) return
    flushSync(() => setStage({ sides: [to], menu: to }))
    clip()
    const { base } = SPOTS[shape]
    world.set(ringOf(shape))
    void world.go('base', base, 420)
    void world.go('ring', 1, 900, (k) => k)
    sound.whoosh()
    const menu = find('.menu')
    void flyLogo(menu!.querySelector('.logo')!, from)
    void fly(find('.side .cast'), SINK, 300, { stays: true }).then(() => isHere() && setStage({ sides: [], menu: to }))
    void fly(find('.menu-table'), RISE, 420)
    void fly(find('.hero'), RISE, 420, { delay: 260 })
    menu!.querySelectorAll('.menu-card').forEach((card, i) => {
      const from = i ? 1 : -1
      void fly(card, [
        { transform: `translate(${from * 70}vw, -12vh) rotate(${from * 50}deg) scaleX(1)` },
        { transform: `translate(${from * 18}vw, -3vh) rotate(${from * 14}deg) scaleX(-0.1)`, offset: 0.6 },
        { transform: 'none' },
      ], 480, { delay: 300 + i * 110 })
      setTimeout(() => sound.flick(0.9), 420 + i * 110)
      setTimeout(() => sound.land(0.6), 760 + i * 110)
    })
    void fly(find('.plate'), [{ transform: 'scale(1, 0)' }, { transform: 'none' }], 140, { delay: 640, easing: 'steps(4)' })
    for (const each of ['.version', '.menu > .setup-back', '.menu-more', '.menu-purse', '.menu-face']) void fly(find(each), [{ opacity: 0 }, { opacity: 1 }], 160, { delay: 700, easing: 'steps(3)' })
    await pause(960)
  }

  async function split(from: Game) {
    const world = theWorld()
    if (!world) return
    sound.whoosh()
    const stays = { stays: true }
    root.current?.querySelectorAll('.menu-card').forEach((card, i) => void fly(card, [{ transform: 'none' }, { transform: `translate(${i ? 70 : -70}vw, -10vh) rotate(${i ? 40 : -40}deg)` }], 260, stays))
    void fly(find('.hero'), SINK, 240, stays)
    for (const each of ['.plate', '.menu > .setup-back', '.menu-more', '.menu-purse', '.menu-face']) void fly(find(each), [{ opacity: 1 }, { opacity: 0 }], 90, stays)
    void world.go('ring', 0, 260)
    void world.go('base', 1, 340)
    await fly(find('.menu-table'), SINK, 320, stays)
    const last = find('.menu .logo')?.getBoundingClientRect()
    if (!last || !isHere()) return
    setOver(null)
    flushSync(() => setStage(stageOf(null)))
    clip()
    void flyLogo(find(`.side[data-game=${from}] .logo`)!, last)
    root.current!.querySelectorAll('.cast').forEach((cast) => void fly(cast, RISE, 360, { delay: 120 }))
    await world.go('line', MIDDLE, 560)
  }

  /** Follows the address, also when the browser's own Back is quicker than the menu. */
  async function follow() {
    if (isMoving.current) return
    isMoving.current = true
    while (isHere() && shown.current !== wanted.current) {
      const [from, to] = [shown.current, wanted.current]
      if (level() && shape && !from && to) await choose(to)
      else if (level() && shape && from && !to) await split(from)
      if (!isHere()) break
      shown.current = to
      setOver(null)
      setStage(stageOf(to))
      if (shape) theWorld()?.set({ line: to ? lineFor(to) : MIDDLE, base: to ? SPOTS[shape].base : 1, ring: to ? 1 : 0, ...ringOf(shape) })
    }
    isMoving.current = false
  }
  useEffect(() => {
    wanted.current = game
    void follow()
  }, [game])

  // On the way into a menu the side that was picked swells first.
  const wasGame = useRef(game)
  useEffect(() => {
    const isPicked = game !== null && wasGame.current === null && level() > 0
    wasGame.current = game
    if (!isPicked) return game ? playMusic(`menu-${game}`) : musicOfSide(over)
    musicOfSide(game)
    const timer = setTimeout(() => playMusic(`menu-${game}`), SWELL)
    return () => clearTimeout(timer)
  }, [game])

  // From a window back to the menu: the character comes up again.
  useLayoutEffect(() => {
    if (!game || !level()) return
    void fly(find('.hero'), RISE, 260, { easing: 'steps(7)' })
    root.current!.querySelectorAll('.menu-card, .plate').forEach((each) => void fly(each, [{ opacity: 0, transform: 'translateY(6%)' }, { opacity: 1, transform: 'none' }], 180, { easing: 'steps(4)' }))
    // Only when this screen opens, and is there to be drawn.
  }, [screen === null])

  // Whoever closed the page in the middle of a game with others is back at its table.
  useEffect(() => {
    if (game || hasLooked) return
    hasLooked = true
    void gameToReturnTo().then((id) => id && routeAt(location).screen === 'menu' && go({ screen: 'room', id }))
  }, [])

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && game && !find('[role=dialog]')) goBack({ screen: 'menu' })
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onEscape(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const wake = (to: Game | null) => {
    if (isMoving.current || to === over || stage.menu || isAsleep) return
    setOver(to)
    if (to) sound.pick(to === 'warot' ? 1 : 3)
    musicOfSide(to)
    void theWorld()?.go('line', to === 'warot' ? 0.455 : to === 'taroker' ? 0.545 : MIDDLE, 220)
  }
  const onMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || !shape || stage.menu) return
    const side = (event.target as Element).closest<HTMLElement>('.side')
    wake(side && !isNearLine(event, screen) ? (side.dataset.game as Game) : null)
  }
  // Nobody has said yet who is playing.
  const isAsking = game === null && !isAsleep && mustAsk()
  useEffect(() => {
    if (isAsking) go({ screen: 'who' }, { replace: true })
  }, [isAsking])
  const start = () => {
    hasStarted = true
    sound.slam(1)
    const cover = find('.waker')
    if (!level() || mustAsk()) return setAsleep(false)
    root.current!.classList.remove('asleep')
    void fly(cover, [{ opacity: 1 }, { opacity: 0 }], 420, { easing: 'steps(7)', stays: true }).then(() => setAsleep(false))
    root.current!.querySelectorAll('.cast').forEach((cast) => void fly(cast, RISE, 420))
    root.current!.querySelectorAll('.side .logo').forEach((logo) => void fly(logo, [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(0.94)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 320, { delay: 160 }))
    setTimeout(() => sound.land(0.8), 420)
  }

  return (
    <main
      ref={root}
      className={`front ${isAsleep ? 'asleep' : ''} ${wantsStillness() ? 'still' : ''}`}
      onPointerMove={onMove}
      onPointerLeave={() => wake(null)}
    >
      <h1 className="sr-only">{game ? GAME_INFO[game].name : 'Taroker and Warot'}</h1>
      <div ref={box} className="front-room">
        {screen && (
          <div className={`front-size ${screen.shape} ${stage.menu ? `g-${stage.menu}` : ''}`} style={{ ...screenStyle(screen), width: '100%' }}>
            {stage.sides.map((side) => (
              <Side key={side} game={side} screen={screen} isOver={over === side} isOther={over !== null && over !== side} isLeaving={stage.menu !== null} onChoose={() => !isMoving.current && go({ screen: 'game', game: side })} />
            ))}
            {!stage.menu && <VersionTag />}
            {stage.menu && <Menu game={stage.menu} screen={screen} onBack={() => goBack({ screen: 'menu' })} />}
            {isAsleep && <Waker onStart={start} />}
          </div>
        )}
      </div>
    </main>
  )
}
/** How long the music of a side swells before the menu has its own, in milliseconds. */
const SWELL = 1100
const ringOf = (shape: Screen['shape']) => ({ ringAt: SPOTS[shape].ringAt, ringSize: SPOTS[shape].ringSize })
/** Close to the line neither side is chosen. */
function isNearLine({ clientX, clientY }: { clientX: number; clientY: number }, screen: Screen | null) {
  const [x, y] = [clientX / window.innerWidth, clientY / window.innerHeight]
  return screen?.shape === 'upright' ? Math.abs(y - (0.56 - 0.12 * x)) < 0.09 : Math.abs(x - (0.585 - 0.17 * y)) < 0.1
}

/** Covers the first screen until the first click, because a browser allows no sound before. */
function Waker({ onStart }: { onStart: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const isDone = useRef(false)
  useEffect(() => button.current!.focus({ preventScroll: true }), [])
  return (
    <button
      ref={button as RefObject<HTMLButtonElement>}
      className="waker"
      onClick={() => {
        if (isDone.current) return
        isDone.current = true
        onStart()
      }}
    >
      <b>{window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} to start</b>
    </button>
  )
}

/** Half of the first screen, which is one large button. */
function Side({ game, screen, isOver, isOther, isLeaving, onChoose }: { game: Game; screen: Screen; isOver: boolean; isOther: boolean; isLeaving: boolean; onChoose: () => void }) {
  const { shape, u } = screen
  const [width, height] = [screen.full * u, screen.height * u]
  const isUpright = shape === 'upright'
  const isWarot = game === 'warot'
  /** One pixel of a character, and of the title. */
  const pixel = wholePixels(isUpright ? Math.min(width / 166, height / 330) : height / (shape === 'sideways' ? 166 : 172))
  const logo = wholePixels(isUpright ? Math.min(width / 250, height / 520) : Math.min(width / 660, height / 290))
  const middle = (isUpright ? (isWarot ? 0.54 : 0.46) : isWarot ? 0.748 : 0.235) * width
  const title = isUpright ? { left: width / 2, top: height * (isWarot ? 0.575 : 0.05) } : { left: width * (isWarot ? 0.765 : 0.262), top: height * (shape === 'sideways' ? 0.07 : 0.085) }
  const apart = (side: number) => side * (isWarot && side > 0 ? (isUpright ? 46 : 53) : isUpright ? 50 : shape === 'sideways' ? 66 : 58)
  const above = (side: number) => (isWarot || !isUpright ? 0 : side < 0 ? -2 : side ? 16 : 4)
  return (
    <button data-game={game} className={`side ${isOver ? 'over' : ''} ${isOther ? 'other' : ''} ${isLeaving ? 'leaving' : ''}`} aria-label={GAME_INFO[game].name} onClick={onChoose}>
      <span className="logo-place" style={title}>
        <Logo game={game} pixel={logo} />
      </span>
      <span className="cast" style={isUpright && !isWarot ? { bottom: height * 0.436 } : undefined}>
        {CAST[game].map(([character, side], i) => (
          <span key={character} className={`actor ${side ? 'far' : ''}`} style={{ left: middle + (apart(side) - 51) * pixel, bottom: above(side) * pixel } as CSSProperties}>
            <Sitter person={{ character, color: CAST_COLOR[game], inCardColors: false }} tall={(88 * pixel) / u} u={u} place={i + (isWarot ? 3 : 0)} />
          </span>
        ))}
      </span>
    </button>
  )
}
