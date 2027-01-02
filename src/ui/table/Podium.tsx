import type { CSSProperties } from 'react'
import type { Person } from '../../engine/people'
import { asset } from '../assets'
import { Banner } from '../feel/dyes/Dyed'
import { shake } from '../feel/moves'
import { burst, ring, WHITE } from '../feel/particles'
import { later, level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { middle } from '../feel/stage'
import { Sitter } from './Portrait'
import type { Screen, Shape } from './screen'

/*
 * The winner comes up out of the glare, and at the end of a game a crown lands on their head. As `podium` and `rise`
 * in design/feel/feel.js, where the numbers come from.
 */

/** Where the top of each character's head is, in the pixels of their picture. */
export const HEADS: readonly (readonly [x: number, y: number])[] = [
  [34, 12], [38, 16], [51, 7], [50, 6], [51, 5], [51, 5], [51, 21], [49, 23], [50, 5], [43, 10], [49, 10],
  [40, 23], [51, 3], [62, 25], [54, 28], [40, 12], [52, 7], [54, 14], [51, 6], [51, 8], [51, 6], [46, 20],
]
/** Their picture, and the crown, in pixels of that picture. */
const PICTURE = { wide: 102, tall: 88 }
const CROWN = { wide: 29, above: 18 }
const RAYS = 150
/** Their banner, in the same pixels: one on each side, half behind them. Several who share it have one each, behind their head. */
const BANNER = { wide: 36, tall: 66, below: 14 }
/** Several stand this much closer together. */
const CLOSER = 4
/** How far over the table's edge a head may come, in u, and how tall anybody ever is. */
const OVER: Record<Shape, number> = { computer: 1.5, sideways: 6.5, upright: 2 }
const TALLEST: Record<Shape, number> = { computer: 32, sideways: 32, upright: 34 }

/** How large one pixel of the winners' pictures is, in screen pixels. `foot` and `edge` are where they stand and where the table begins, in u. */
export function podiumPixel({ shape, u, width }: Pick<Screen, 'shape' | 'u' | 'width'>, foot: number, edge: number, count: number, isGame: boolean) {
  const room = (foot - edge + OVER[shape]) / (isGame ? 1.1 : 1)
  const tall = Math.min(room, TALLEST[shape], ((width * 0.94) / count) * (PICTURE.tall / PICTURE.wide))
  const ratio = globalThis.devicePixelRatio || 1
  // To whole pixels, up or down, but nobody goes out of the top or the sides of the screen.
  const most = Math.floor(Math.min(foot / PICTURE.tall, width / count / (PICTURE.wide - 2 * CLOSER)) * u * ratio)
  return Math.max(1, Math.min(most, Math.round((tall * u * ratio) / PICTURE.tall))) / ratio
}

/** The banners of whoever has won, `pixel` large: one on each side of their picture, or a single one behind the head. */
export function Banners({ person, pixel, behind, top = BANNER.below }: { person: Person; pixel: number; behind?: number; top?: number }) {
  const px = (pixels: number) => `${Math.round(pixels) * pixel}px`
  const places = behind === undefined ? [-BANNER.wide * 0.55, PICTURE.wide - BANNER.wide * 0.45] : [behind - BANNER.wide / 2]
  return places.map((left) => (
    <span key={left} className="winner-banner" style={{ left: px(left), top: px(top), width: px(BANNER.wide), height: px(BANNER.tall) }}>
      <Banner person={person} />
    </span>
  ))
}

/** One on each side of the crown, where the winner is not to be seen. They end `foot` under the top of the screen and are about `tall`, both in u. */
export function CrownBanners({ person, screen, foot, tall, apart }: { person: Person; screen: Screen; foot: number; tall: number; apart: number }) {
  const ratio = globalThis.devicePixelRatio || 1
  const pixel = Math.max(1, Math.floor((Math.min(tall, foot - 0.5) * screen.u * ratio) / BANNER.tall)) / ratio
  return [-1, 1].map((side) => (
    <span
      key={side}
      className="crown-banner"
      style={{ left: `calc(50% + ${side * apart} * var(--u) - ${(BANNER.wide / 2) * pixel}px)`, bottom: `calc(100% - ${foot} * var(--u))`, width: BANNER.wide * pixel, height: BANNER.tall * pixel }}
      aria-hidden="true"
    >
      <Banner person={person} />
    </span>
  ))
}

interface Props {
  winners: { seat: number; color: string; person: Person & { away?: unknown } }[]
  screen: Screen
  foot: number
  edge: number
  isGame: boolean
}

export function Podium({ winners, screen, foot, edge, isGame }: Props) {
  const pixel = podiumPixel(screen, foot, edge, winners.length, isGame)
  const px = (pixels: number) => `${pixels * pixel}px`
  return (
    <div className="podium" style={{ bottom: `calc(100% - ${foot} * var(--u))` }} aria-hidden="true">
      {winners.map(({ seat, color, person }) => {
        const [x, y] = HEADS[person.character]
        return (
          <span key={seat} className="winner" style={{ '--c': color, width: px(PICTURE.wide), height: px(PICTURE.tall), margin: winners.length > 1 ? `0 ${px(-CLOSER)}` : 0 } as CSSProperties}>
            <span className="winner-up">
              {isGame && <Banners person={person} pixel={pixel} {...(winners.length > 1 && { behind: x, top: y - CROWN.above })} />}
              <i className="winner-rays" style={{ left: px(x - RAYS / 2), top: px(y + 16 - RAYS / 2), width: px(RAYS), height: px(RAYS) }} />
              <Sitter person={person} tall={(PICTURE.tall * pixel) / screen.u} u={screen.u} place={seat} around="uncrowned" />
            </span>
            {isGame && <img className="winner-crown" src={asset('art/effects/crown.png')} alt="" style={{ width: px(CROWN.wide), left: px(x - CROWN.wide / 2), top: px(y - CROWN.above) }} />}
          </span>
        )
      })}
    </div>
  )
}

/** From far below the edge to a little too high, and back. In pixels of the picture, with the moment in the jump. */
const JUMP = [[90, 0], [52, 0.14], [20, 0.3], [2, 0.44], [-6, 0.58], [-7, 0.7], [-3, 0.82], [1, 0.92], [0, 1]] as const
const APART = 110

/** They jump up from behind the glare, a little too far, and settle. With calm effects they are simply there. */
export function comeUp(podium: HTMLElement, isGame: boolean) {
  const start = isGame ? 620 : 360
  podium.querySelectorAll<HTMLElement>('.winner').forEach((winner, i) => {
    const picture = winner.querySelector<HTMLElement>('.winner-up')!
    const pixel = winner.offsetHeight / PICTURE.tall
    const at = start + i * APART
    const down = (pixels: number) => ({ transform: `translateY(${pixels * pixel}px)` })
    if (level() === 2) move(picture, JUMP.map(([pixels, offset]) => ({ ...down(pixels), offset, easing: 'steps(2)' })), 430, { delay: at, fill: 'backwards' })
    later(at + 60, () => {
      const { bottom } = winner.getBoundingClientRect()
      sound.whoosh()
      burst([middle(winner)[0], bottom - 4 * pixel], { n: 26, colors: [winner.style.getPropertyValue('--c'), WHITE], speed: 2.8, up: 1.5, life: 36, size: 3, spread: winner.offsetWidth * 0.7 })
    })
    later(at + 330, () => sound.land(0.8))

    const crown = winner.querySelector<HTMLElement>('.winner-crown')
    if (!crown) return
    const falls = start + 620 + i * APART
    if (level() === 2) {
      move(crown, [{ visibility: 'hidden' }, { visibility: 'hidden' }], falls)
      move(
        crown,
        [
          { transform: `translateY(${-70 * pixel}px) rotate(-14deg)`, easing: 'cubic-bezier(.6, 0, 1, .7)' },
          { ...down(2), offset: 0.55 },
          { transform: `translateY(${-4 * pixel}px) rotate(3deg)`, offset: 0.75 },
          { transform: 'none' },
        ],
        560,
        { delay: falls, fill: 'backwards' },
      )
    }
    later(falls + 308, () => {
      const spot = middle(crown)
      const { bottom, width } = crown.getBoundingClientRect()
      sound.crown()
      shake(3)
      ring(spot, '#f2b632', 70, 3)
      burst([spot[0], bottom], { n: 40, colors: ['#f2b632', '#ffe68f', WHITE], speed: 3.4, up: 1, life: 42, size: 3, spread: width })
      if (level() === 2) move(picture, [down(0), down(3), down(2), down(0)], 190, { easing: 'steps(3)' })
    })
  })
}
