import { COLOR_NAMES } from '../../../engine/people'
import { burst } from '../../feel/particles'
import { lasting, level, move, nap, prop } from '../../feel/run'
import { sound } from '../../feel/sound'
import type { Spot } from '../../feel/stage'
import { packText } from '../../../games/warot/goods'
import { deckNow } from '../../cards/looks'
import { art } from '../pieces/art'
import { packPictures } from '../pieces/Ware'

/* A pack of foil that is torn open along its top. From design/feel/warot-pack-opening.js. */

export interface Pack {
  pack: string
  count: number
  see?: number
}
export const foilOf = (pack: string) => [...packText(pack).colors.slice(0, 3), '#ffffff']

/** The pack in its own pixels, 100 x 140, with room around it for the strip that flies off. */
const [WIDE, TALL, LEFT, TOP] = [150, 196, 25, 46]
/** Backs that belong to nobody. */
const GRAY = COLOR_NAMES.indexOf('Gray')
/** How far down the tear runs: not quite straight. */
const TEAR = Array.from({ length: 100 }, (_, i) => 12 + Math.round(Math.sin(i * 0.9) * 1.1 + Math.sin(i * 2.3) * 1.2))

export interface Foil {
  /** How far it is torn, from the left, 0 to 1. It never goes back. */
  tear: (to: number) => void
  torn: () => number
  /** How far the strip has flown off. */
  lift: (off: number) => void
}
/** Puts the pack on a canvas, which is half as wide again as the pack itself. */
export function foilOn(canvas: HTMLCanvasElement, pack: Pack): Foil {
  Object.assign(canvas, { width: WIDE, height: TALL })
  const cx = canvas.getContext('2d')!
  const whole = document.createElement('canvas')
  Object.assign(whole, { width: 100, height: 140 })
  const pictures = packPictures(pack).map((src) => Object.assign(new Image(), { src }))
  let [torn, off, isReady] = [0, 0, false]
  const draw = () => {
    cx.clearRect(0, 0, WIDE, TALL)
    if (!isReady) return
    const end = torn * 100
    for (let i = 0; i < 100; i++) {
      const cut = TEAR[i]
      const isTorn = i < end
      cx.drawImage(whole, i, cut, 1, 140 - cut, LEFT + i, TOP + cut, 1, 140 - cut)
      if (isTorn) {
        cx.fillStyle = '#fffdf2'
        cx.fillRect(LEFT + i, TOP + cut, 1, 1)
        cx.fillStyle = '#05030a'
        cx.fillRect(LEFT + i, TOP + 1 + cut, 1, 2)
      }
      if (off >= 1) continue
      const up = isTorn ? Math.min(40, (end - i) ** 1.25 * 0.14 + 1.5) : 0
      cx.globalAlpha = 1 - off
      cx.drawImage(whole, i, 0, 1, cut, LEFT + i + (isTorn ? Math.round(up * 0.12) : 0), TOP - Math.round(up + off * 34), 1, cut)
      cx.globalAlpha = 1
    }
  }
  const ready = () => {
    if (isReady || pictures.some((picture) => !picture.complete || !picture.naturalWidth)) return
    const pen = whole.getContext('2d')!
    pen.drawImage(pictures[0], 0, 0)
    pen.drawImage(pictures[1], 0, 111)
    isReady = true
    draw()
  }
  pictures.forEach((picture) => (picture.onload = ready))
  ready()
  return {
    tear: (to) => {
      torn = Math.max(torn, Math.min(1, to))
      draw()
    },
    torn: () => torn,
    lift: (to) => {
      off = to
      draw()
    },
  }
}
/** Something that changes a little with every picture, for so long. */
export const glide = (ms: number, act: (k: number) => void): Promise<void> =>
  new Promise((done) => {
    const began = performance.now()
    const long = lasting(ms)
    const step = () => {
      const k = Math.min(1, (performance.now() - began) / long)
      act(k)
      if (k < 1) requestAnimationFrame(step)
      else done()
    }
    step()
  })

/** Somebody else opens theirs: a small one beside them. Only backs come out, because what they got is theirs to know. */
export async function openSmall(root: HTMLElement, pack: Pack, [x, y]: Spot, u: number) {
  if (!level()) return
  const wide = 8.5 * u
  const box = prop('pack-small', root)
  const canvas = document.createElement('canvas')
  canvas.className = 'pack-foil'
  const body = document.createElement('div')
  body.style.cssText = `left:${x - wide / 2}px;top:${y - wide * 0.4}px;width:${wide}px;height:${wide * 1.4}px`
  body.append(canvas)
  box.append(body)
  const foil = foilOn(canvas, pack)
  sound.riffle(0)
  await glide(260, foil.tear)
  void glide(180, foil.lift)
  burst([x, y - wide * 0.2], { n: 14, colors: foilOf(pack.pack), speed: 2, up: 1.2, life: 26 })
  const { of } = packText(pack.pack)
  const back = of === 'spell' ? art('tomes/back') : of === 'perk' ? art('perk-back') : of === 'tarot' ? deckNow().tarotBack('warot') : deckNow().back('warot', GRAY)
  const turn = (i: number) => i - (pack.count - 1) / 2
  Array.from({ length: pack.count }, (_, i) => {
    const card = new Image()
    card.src = back
    card.className = 'px'
    card.style.cssText = `width:${wide * 0.7}px;left:${x - wide * 0.35}px;top:${y - wide * 0.5}px`
    box.append(card)
    sound.pick(2 + i)
    const out = `translate(${turn(i) * wide * 0.5}px, ${-wide * 0.55}px) rotate(${turn(i) * 10}deg)`
    move(card, [{ transform: 'scale(.6)', opacity: 0 }, { transform: out, opacity: 1, offset: 0.4 }, { transform: out, opacity: 1, offset: 0.7 }, { transform: 'translate(0, 20%) scale(.3)', opacity: 0 }], 620, { delay: i * 60, fill: 'both', easing: 'steps(14)' })
  })
  move(body, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, translate: '0 30%' }], 600, { fill: 'forwards', easing: 'steps(8)' })
  await nap(620 + pack.count * 60)
  box.remove()
}
