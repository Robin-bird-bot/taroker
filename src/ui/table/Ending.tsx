import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react'
import { asset } from '../assets'
import { Dyed } from '../feel/dyes/Dyed'
import { find, middle, stage } from '../feel/stage'
import { kick, redSide, shake } from '../feel/moves'
import { nameOf, type Person } from '../../engine/people'
import { burst, confetti, emblemRain, paperRain, ring, rise, twinkles, WHITE } from '../feel/particles'
import { begin, dress, drop, frames, hold, later, level, mix, move, nap, soft, speed, undress } from '../feel/run'
import { duckMusic } from '../feel/music'
import { sound } from '../feel/sound'
import { Earned } from '../profile/Earned'
import { COLORS, useAtTable } from './people'
import { comeUp, CrownBanners, Podium } from './Podium'
import type { Screen } from './screen'
import { EMPTY_STAR, newestStar, Stars } from './Star'
import './ending.css'

/** Somebody who won, with what they won it with and their stars. */
export interface EndingWinner {
  /** Their `data-seat` at the table. A copy of the new star flies there. */
  seat: number
  name: string
  color: string
  person: Person
  score: number
  stars: number
  /** How many of their stars, the last ones, are for this round. */
  fresh: number
}

export interface EndingInfo {
  /** Null when nobody won. */
  won: boolean | null
  /** The whole game, not only a round. */
  isGame: boolean
  /** Nobody won the game, which is not the same as a draw. */
  isNobody?: true
  /** A line under it: "Ash wins the round". */
  note: string
  /** Somebody else won: their name, or names, in the words themselves. */
  who?: string
  /** In Taroker. They come up out of the glare. */
  winners?: EndingWinner[]
  /** The characters who won the whole game: their little pictures rain down. Everyone else at the table is grey. */
  champions?: number[]
  /** Whose banners hang on both sides of the crown. */
  banners?: Person
  /** How many stars take the game. */
  goal?: number
  /** For whoever only watches: it goes on by itself, so there is nothing to click. */
  goesOn?: true
}

/** What the computer players were like all along, now that the game is over. */
function Brains() {
  const people = useAtTable().filter(({ brain }) => brain)
  if (people.length === 0) return null
  return (
    <ul className="ending-brains">
      {people.map((person) => (
        <li key={person.color} style={{ '--c': COLORS[person.color] } as CSSProperties}>
          <b><Dyed of={person}>{nameOf(person)}</Dyed></b> {person.brain!.join(' ')}
        </li>
      ))}
    </ul>
  )
}

interface Props extends EndingInfo {
  screen: Screen
  /** How far down the middle of the words is, in u. */
  y: number
  /** Where the table begins below the players, in u. Only for winners who come up. */
  edge?: number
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
/** Under the winner's character: when that is you, and how much further down the words are, in u. */
const UNDER = {
  computer: { won: 12, game: 13, down: 4.5 },
  sideways: { won: 8.6, game: 9, down: 0.4 },
  upright: { won: 13.5, game: 11.5, down: 4 },
}
const PARTY = ['#f2b632', '#ff4f9a', '#7fd6c2', '#fbf1de', '#6aa7ff', '#ff7f32']
const random = (from: number, to: number) => from + Math.random() * (to - from)

/** Someone else's name can be long. The most a letter can be, and how wide all the words may be, in u. */
const THEIRS = {
  computer: { round: 10.5, game: 13, width: 128 },
  sideways: { round: 7.6, game: 9.4, width: 92 },
  upright: { round: 7.4, game: 8, width: 46 },
}
const GOLD = '#ffd23a'

/** Buttons that do something of their own. Cards and lanes do not count: a click on those goes on, like anywhere else. */
const OWN_CLICK = 'button:not(:disabled, .fan-card, .lane-tap, .ending-next), input, label, .veil'
const isOwnClick = (event: Event) => event.target instanceof Element && event.target.closest(OWN_CLICK) !== null

/**
 * Round won, Round lost, Victory or Defeat, across the middle of the table. It stays until the player clicks or taps
 * anywhere, once the words "Click to continue" have appeared. Turning the phone keeps it.
 */
export function Ending({ won, isGame, isNobody, note, who, winners = [], champions = [], banners, goal = 3, goesOn, screen, y: middleOf, edge = 0, covered, onDone }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const effects = level()
  const isUp = winners.length > 0
  const under = UNDER[screen.shape]
  const y = middleOf + (isUp ? under.down : 0)
  const sizes = isUp ? { ...LETTERS[screen.shape], ...under } : LETTERS[screen.shape]
  const isYours = isUp && won === true
  const isTheirs = won === false && who !== undefined
  const text = isTheirs
    ? `${who} won the ${isGame ? 'game' : 'round'}`
    : won === null ? (isGame && !isNobody ? 'A draw' : 'No winner') : isGame ? (won ? 'Victory' : 'Defeat') : won ? 'Round won' : 'Round lost'
  const isUpright = screen.shape === 'upright'
  const theirs = THEIRS[screen.shape]
  // An upright phone has the name on a line of its own.
  const longest = isUpright ? Math.max(13, who?.length ?? 0) : text.length
  const size = isTheirs ? Math.min(theirs[isGame ? 'game' : 'round'], (theirs.width / longest) * 2) : isGame ? sizes.game : won ? sizes.won : sizes.lost
  /** Which spaces begin a new line. */
  const isBreak = (i: number) => isUpright && text[i] === ' ' && (isTheirs ? i === who.length : won === true && !isGame)
  const letters = useMemo(() => [...text].map(() => ({ d: random(1.5, 2.5), w: random(0, 3) })), [text])
  /** When the crown lands, in milliseconds. */
  const crown = letters.length * 75 + 260

  // The words "Click to continue" come up once the show has been seen.
  useEffect(() => {
    if (goesOn) return
    const hasStars = winners.length > 0
    const wait = !effects ? 250 : isGame ? (won ? 2700 : 2300) : hasStars ? 1500 : 1000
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
    const goesOn = () => (won && !isGame ? twinkles(word) : emblemRain(champions, isUpright))
    if (shown.current) return goesOn()
    shown.current = true
    duckMusic(isGame ? 5.5 : 2.6, 0.3)
    let stop = () => {}
    let isOver = false
    const end = () => {
      isOver = true
      stop()
    }
    if (won && !isGame) stop = goesOn()
    else later(1500, () => !isOver && (stop = goesOn()))
    show(word)
    return end
  })
  const show = (word: HTMLElement) => {
    const { innerWidth: width, innerHeight: height } = window
    if (effects) for (const winner of winners) for (let i = 0; i < winner.fresh; i++) begin(giveStar({ ...winner, stars: winner.stars - winner.fresh + 1 + i }, (isGame ? (won ? 1500 : 1100) : 700) + i * 420))
    const podium = box.current!.querySelector<HTMLElement>('.podium')
    if (podium && effects) comeUp(podium, isGame)
    if (won === null) later(60, () => sound.even())
    else if (won) {
      later(isGame ? letters.length * 75 + 120 : 120, () => {
        sound.win(isGame ? 5 : 3)
        if (!isGame) return
        for (const x of [0.06, 0.94]) confetti([width * x, height * 0.72], 90, PARTY, x < 0.5 ? 1 : -1)
        ring([width / 2, middle(word)[1]], '#f2b632', 120, 3)
      })
      if (!isGame) return
      letters.forEach((_, i) =>
        later(150 + i * 75, () => {
          sound.land(0.5)
          sound.pop(i + 2, 0.8)
          shake(0.8)
        }),
      )
      later(900, () => paperRain(900, PARTY))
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
        if (isGame && !isTheirs) redSide('low', 1)
        const colors = isTheirs ? [winners[0]?.color ?? WHITE, WHITE] : ['#c51108', '#7a0b0b', '#ff4a3d']
        burst(middle(word), { n: isGame ? 60 : 20, colors, speed: isGame ? 3.4 : 2, up: 0.4, life: isGame ? 70 : 34, size: 3, spread: size * 3 * screen.u })
      })
    }
  }
  useEffect(() => play(), [screen.shape, screen.u])
  useEffect(() => {
    if (ready) kick(box.current!.querySelector('.ending-next'), 1.08)
  }, [ready])

  /** Light gathers, the star of this round fills in and glows, and a copy of it flies to the stars beside the winner's name. */
  const giveStar = async ({ seat, color, stars }: EndingWinner, wait: number) => {
    const nth = newestStar(stars, goal)
    const star = box.current?.querySelector<HTMLElement>(`[data-winner="${seat}"] .star:nth-of-type(${nth})`)
    const home = find(`[data-seat="${seat}"] .star:nth-of-type(${nth})`)
    if (!star) return
    dress(star, EMPTY_STAR)
    if (home) dress(home, EMPTY_STAR)
    await nap(wait)
    sound.rise()
    rise(middle(star), 430)
    await nap(430)
    undress(star)
    star.classList.add('lit')
    sound.star(6, 8)
    sound.crownlet(3)
    ring(middle(star), GOLD, 30, 3)
    burst(middle(star), { n: 30, colors: ['#fff6d8', GOLD, '#ffb42e'], speed: 2.8, up: 0.7, life: 34, size: 3, spread: star.getBoundingClientRect().width / 2 })
    move(star, [{ transform: 'scale(.6)', filter: 'brightness(3)' }, { transform: 'scale(1.75) rotate(14deg)', filter: 'brightness(2.2)', offset: 0.4 }, { transform: 'none', filter: 'none' }], 420)
    await nap(470)
    if (!home) return
    const from = star.getBoundingClientRect()
    const to = home.getBoundingClientRect()
    const flying = hold(document.createElement('div'))
    flying.className = 'star-fly'
    flying.style.cssText = `width:${from.width}px;left:${from.left}px;top:${from.top}px`
    flying.append(star.cloneNode(true))
    const dx = to.left + to.width / 2 - from.left - from.width / 2
    const dy = to.top + to.height / 2 - from.top - from.height / 2
    sound.whoosh()
    move(flying, frames((k) => {
      const m = soft(k)
      return { transform: `translate(${mix(0, dx, m)}px,${mix(0, dy, m) - Math.sin(Math.PI * k) * 6 * stage.u}px) scale(${mix(1, to.width / from.width, m)}) rotate(${mix(0, 360, m)}deg)` }
    }), 520, { fill: 'forwards' })
    await nap(515)
    drop(flying)
    undress(home)
    sound.coin()
    kick(home, 1.7, 300)
    ring(middle(home), GOLD, 16, 2)
    burst(middle(home), { n: 14, colors: [WHITE, GOLD, color], speed: 2, up: 0.6, life: 22 })
  }

  const kind = won === null ? 'even' : won ? 'win' : 'loss'
  const style = {
    '--s': size, '--y': y, '--rush': 1 / speed(), '--crown': `${crown}ms`,
    ...(isUp && { '--c': winners[0].color }),
    ...(isTheirs && { '--down': isUpright ? size * 0.45 : 0 }),
  } as CSSProperties
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    <div ref={box} className={`ending ${kind} ${isTheirs ? 'theirs' : ''} ${isYours ? 'yours' : ''} ${isGame ? 'big' : ''} ${effects === 1 ? 'calm' : effects ? '' : 'plain'} ${ready ? 'ready' : ''}`} style={style}>
      {isUp && <Podium winners={winners} screen={screen} foot={y - size * (isUpright ? 0.55 : 0.34375)} edge={edge} isGame={isGame} />}
      {(won === false || isYours) && (
        <div className="glare">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {won && isGame && !isUp && <div className="halo" />}
      {banners && won && isGame && !isUp && <CrownBanners person={banners} screen={screen} foot={y - size * 0.3} tall={size * 1.7} apart={size * 1.42} />}
      <h2 className="ending-word" aria-label={text}>
        {[...text].map((letter, i) =>
          isBreak(i) ? (
            <em key={i} />
          ) : (
            <span key={i} aria-hidden="true" style={{ '--i': i, '--d': `${letters[i].d}s`, '--w': `${-letters[i].w}s`, '--v': i % 2 ? 'reverse' : 'normal' } as CSSProperties}>
              <b>{letter === ' ' ? '\u00a0' : letter}</b>
            </span>
          ),
        )}
      </h2>
      {won && isGame && !isUp && <img className="ending-crown" src={asset('art/effects/crown.png')} alt="" />}
      {/* Under the words there is no room for it on a sideways phone. */}
      {isGame && screen.shape === 'sideways' && <div className="ending-corner"><Earned /></div>}
      <div className="ending-foot">
        <p>{note}</p>
        {isGame && screen.shape !== 'sideways' && <Earned />}
        {isGame && <Brains />}
        {winners.length > 0 && (
          <ul className="ending-winners">
            {winners.map(({ seat, name, color, person, score, stars }) => (
              <li key={seat} data-winner={seat} style={{ '--c': color } as CSSProperties} aria-label={`${name}: ${score} points, ${stars} rounds won`}>
                {winners.length > 1 && <b><Dyed of={person}>{name}</Dyed></b>}
                <strong>{score}</strong>
                <span>
                  <Stars won={stars} goal={goal} />
                </span>
              </li>
            ))}
          </ul>
        )}
        {!goesOn && (
          <button className="ending-next" tabIndex={ready ? 0 : -1} onClick={goOn}>
            {isTouch ? 'Tap' : 'Click'} to continue
          </button>
        )}
      </div>
    </div>
  )
}
