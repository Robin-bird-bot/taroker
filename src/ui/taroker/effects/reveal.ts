import type { ConstellationId } from '../../../games/taroker/constellations'
import { shake } from '../../feel/moves'
import { burst, ring } from '../../feel/particles'
import { alive, dress, drop, frames, isSkipping, level, mix, move, nap, prop, skippable, speed, undress } from '../../feel/run'
import { drawStars } from '../../feel/sky'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { skyPlace } from '../layouts/columns'
import { skyArt } from '../pieces'
import { skyCard } from '../words'
import { sizeNow } from './table'

/** The size of a Constellation's canvas, in its own pixels. */
const [WIDE, HIGH] = [137, 187]
/** Every fade goes in eight steps. */
const fade = (element: Element, from: number, to: number, ms: number) =>
  move(element, frames((k) => ({ opacity: Math.round(mix(from, to, k) * 8) / 8 }), 8), ms, { fill: 'forwards' })

/**
 * A round's Constellation: its stars come out one by one, lines join them, the figure glows into view and its name
 * lands. Then it shrinks into the table. `show` puts it on the table, just before it gets there. A press skips to the end.
 */
export async function reveal(id: ConstellationId, show: () => void) {
  const table = stage.element
  if (!table || !level()) {
    show()
    return nap(300)
  }
  await skippable(() => perform(id, table, show))
}

async function perform(id: ConstellationId, table: HTMLElement, show: () => void) {
  const sky = skyCard(id)
  const { u, shape } = stage
  const size = sizeNow()
  const isUpright = shape === 'upright'
  const h = isUpright ? Math.min(size.height * 0.76, size.width * 1.32) : size.height * 0.97
  const w = (h * WIDE) / HIGH
  const top = isUpright ? size.height * 0.05 : size.height * 0.015
  const nameAt = isUpright ? top + h * 0.86 : size.height * 0.7
  const light = `hsl(${sky.hue} 80% 75%)`

  const layer = prop('reveal', table)
  layer.style.setProperty('--h', `${sky.hue}`)
  const add = <T extends HTMLElement>(tag: string, className: string, parent: HTMLElement = layer) => {
    const element = document.createElement(tag) as T
    element.className = className
    parent.append(element)
    return element
  }
  const dark = add('div', 'reveal-dark')
  const box = add('div', 'reveal-sky')
  box.style.cssText = `left:${(size.width / 2 - w / 2) * u}px;top:${top * u}px;width:${w * u}px;height:${h * u}px`
  const whole = add<HTMLImageElement>('img', 'whole', box)
  const figure = add<HTMLImageElement>('img', 'figure', box)
  Object.assign(whole, { src: sky.figure ? skyArt(sky.figure) : skyArt(id, '-base'), alt: '' })
  Object.assign(figure, { src: sky.figure ? skyArt(sky.figure, '-figure') : skyArt(id, '-card'), alt: '' })
  const canvas = add<HTMLCanvasElement>('canvas', '', box)
  const name = add('div', 'reveal-name')
  name.style.cssText = `top:${nameAt * u}px;--s:${{ computer: 11, sideways: 8, upright: 9 }[shape]}`
  writeName(name, sky.name)
  const text = add('div', 'reveal-text')
  text.style.top = `${(nameAt + { computer: 13.5, sideways: 9.4, upright: 11 }[shape]) * u}px`
  text.textContent = sky.short

  // How much of the sky has been drawn: up to 1 for the stars, up to 2 for the lines.
  let along = 0
  let goal = 0
  let perMs = 0
  let heard = 0
  let last = performance.now()
  const going = alive()
  const draw = (now: number) => {
    if (!going() || !layer.isConnected) return
    along = isSkipping() ? goal : Math.min(goal, along + (now - last) * perMs)
    last = now
    drawStars(canvas, sky, along, undefined, now)
    const out = Math.min(sky.stars.length, Math.floor(Math.min(1, along) * (sky.stars.length + 2)))
    for (; heard < out; heard++) if (!isSkipping()) sound.star(heard, sky.stars.length)
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)

  move(dark, [{ opacity: 0 }, { opacity: 1 }], 380, { easing: 'steps(6)', fill: 'backwards' })
  await nap(420)
  const stars = Math.min(1250, 480 + sky.stars.length * 48)
  goal = 1
  perMs = speed() / stars
  await nap(stars + 90)
  goal = 2
  perMs = speed() / 560
  if (!isSkipping()) sound.lines(560)
  await nap(600)

  if (!isSkipping()) sound.swell()
  fade(whole, 0, 0.95, 520)
  fade(figure, 0, 1, 420)
  move(figure, [{ filter: 'brightness(2.4)' }, { filter: 'none' }], 900)
  ring(middle(box), light, 130, 2)
  const at = box.getBoundingClientRect()
  for (const [x, y, large] of sky.stars) {
    if (large > 1) burst([at.left + (x / WIDE) * at.width, at.top + (y / HIGH) * at.height], { n: 3, colors: ['#ffffff', light], speed: 1.5, up: 0.2, life: 22 })
  }
  await nap(260)
  move(
    name,
    [
      { opacity: 0, transform: 'translateX(-50%) scale(1.7)' },
      { opacity: 1, transform: 'translateX(-50%) scale(.95)', offset: 0.7 },
      { opacity: 1, transform: 'translateX(-50%)' },
    ],
    260,
    { fill: 'forwards', easing: 'steps(7)' },
  )
  await nap(180)
  if (!isSkipping()) sound.slam(1)
  shake(1.5)
  fade(text, 0, 1, 200)
  await nap(1500)

  // It settles into the table, which waits for it under the dark.
  sound.settleSky()
  show()
  const inTable = find('.table-sky')
  if (inTable) dress(inTable, { visibility: 'hidden' })
  fade(name, 1, 0, 180)
  fade(text, 1, 0, 180)
  const place = skyPlace(size, sky.box)
  const [dx, dy] = [place.left + place.width / 2 - size.width / 2, place.top + place.height / 2 - top - h / 2]
  move(dark, [{ opacity: 1 }, { opacity: 0 }], 620, { easing: 'steps(8)', fill: 'forwards' })
  move(box, [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * u}px,${dy * u}px) scale(${place.height / h})`, opacity: 0.3 }], 640, { easing: 'ease-in-out', fill: 'forwards' })
  await nap(650)
  if (inTable) undress(inTable)
  drop(layer)
}

/** Writes a Constellation's name. The font has no ö, so its dots are drawn. */
export function writeName(element: HTMLElement, name: string) {
  const [start, end] = name.split('ö')
  element.append(start)
  if (end === undefined) return
  const letter = document.createElement('i')
  letter.className = 'umlaut'
  letter.textContent = 'o'
  element.append(letter, end)
}

/** The Constellation in the table lights up for a moment, when it changes a hand. */
export function flashSky() {
  const inTable = find('.table-sky')
  if (inTable && !isSkipping()) move(inTable, [{ opacity: 1, filter: 'brightness(3)' }, { opacity: 1, filter: 'none' }], 620)
}
export const skyLight = (hue: number) => `hsl(${hue} 85% 75%)`
