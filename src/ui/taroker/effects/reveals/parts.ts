import { starCue } from '../../../feel/cues'
import { shake } from '../../../feel/moves'
import { burst, ring } from '../../../feel/particles'
import { alive, dress, frames, isSkipping, level, mix, move, nap, prop, speed, undress } from '../../../feel/run'
import { drawStars } from '../../../feel/sky'
import type { Pen } from '../../../feel/skies/pen'
import { find, stage, type Spot } from '../../../feel/stage'
import { feltPlace, skyPlace } from '../../layouts/columns'
import type { SkyInfo } from '../../words'
import { sizeNow } from '../table'

/*
 * What every reveal of a rare Constellation is put together from. They all go the same way: it gets dark, the thing itself
 * arrives in one big moment, and then the words come up out of the dark by themselves, without a sound.
 */

/** The size of a Constellation's pictures. */
const [WIDE, HIGH] = [137, 187]

type Size = ReturnType<typeof sizeNow>
export interface Arrival {
  sky: SkyInfo
  /** What Uranus rolled. */
  roll: number
  /** Over the whole table. Everything of the reveal is in it. */
  layer: HTMLElement
  size: Size
  isUpright: boolean
  /** Its colour, light and strong. */
  light: string
  /** Puts the Constellation on the table, under the dark. */
  show: () => void
}
export type Reveal = (arrival: Arrival) => Promise<void>

export function arrive(sky: SkyInfo, roll: number, table: HTMLElement, show: () => void): Arrival {
  const layer = prop(`reveal rare is-${sky.tier} is-${sky.id}`, table)
  layer.style.setProperty('--h', `${sky.hue}`)
  layer.style.setProperty('--hs', `${sky.saturation ?? 80}%`)
  return { sky, roll, layer, size: sizeNow(), isUpright: stage.shape === 'upright', light: `hsl(${sky.hue} ${sky.saturation ?? 90}% 70%)`, show }
}

export function add<T extends HTMLElement>(parent: HTMLElement, className: string, tag = 'div'): T {
  const element = document.createElement(tag) as T
  element.className = className
  parent.append(element)
  return element
}
export function addImage(parent: HTMLElement, className: string, src: string) {
  const image = add<HTMLImageElement>(parent, className, 'img')
  Object.assign(image, { src, alt: '' })
  return image
}
/** Puts something at a place that is given in units of the table. */
export function placeAt(element: HTMLElement, left: number, top: number, width: number, height: number) {
  const { u } = stage
  element.style.cssText += `left:${left * u}px;top:${top * u}px;width:${width * u}px;height:${height * u}px`
}

/** Every fade goes in steps, eight if nothing else is said. */
export const fade = (element: Element, from: number, to: number, ms: number, { delay = 0, steps = 8 } = {}) =>
  move(element, frames((k) => ({ opacity: Math.round(mix(from, to, k) * steps) / steps }), steps), ms, { delay, fill: 'both' })

/** Where the figure and its sky are shown, in units. */
export function pictureBox({ size, isUpright }: Arrival) {
  const height = isUpright ? Math.min(size.height * 0.76, size.width * 1.32) : size.height * 0.97
  const width = (height * WIDE) / HIGH
  return { left: size.width / 2 - width / 2, top: size.height * (isUpright ? 0.05 : 0.015), width, height }
}

/** The dark that comes over the table. `isDeep` is nearly black. */
export const darken = ({ layer }: Arrival, isDeep = true) => add(layer, `reveal-dark ${isDeep ? 'deep' : ''}`)
/** The dark lights up for a moment, when something hits. */
export function flash(dark: HTMLElement, brightness: number, ms: number) {
  if (level() > 1 && !isSkipping()) move(dark, [{ filter: `brightness(${brightness})` }, { filter: 'none' }], ms, { easing: 'steps(6)' })
}

/** A canvas over the whole window, drawn about 24 times a second for as long as the reveal lasts. `square` is how many pixels each of its squares covers. */
export function wholeScreen({ layer }: Arrival, draw: (pen: Pen, wide: number, high: number, time: number, square: number) => void): HTMLCanvasElement {
  const canvas = add<HTMLCanvasElement>(layer, 'whole-screen', 'canvas')
  const square = Math.max(2, Math.round(stage.u * 0.3))
  const { left, top } = layer.getBoundingClientRect()
  canvas.width = Math.ceil(window.innerWidth / square)
  canvas.height = Math.ceil(window.innerHeight / square)
  canvas.style.cssText = `left:${-left}px;top:${-top}px;width:${canvas.width * square}px;height:${canvas.height * square}px`
  const pen = canvas.getContext('2d')!
  const going = alive()
  const began = performance.now()
  let last = 0
  const frame = (now: number) => {
    if (!going() || !canvas.isConnected) return
    requestAnimationFrame(frame)
    if (now - last < 40) return
    last = now
    draw(pen, canvas.width, canvas.height, (now - began) / 1000, square)
  }
  requestAnimationFrame(frame)
  return canvas
}

/** Lets a Constellation's stars come out, and then its lines: `go(1)` for the stars, `go(2)` for the lines, over this many milliseconds. */
export function starsComeOut(canvas: HTMLCanvasElement, sky: SkyInfo, ink?: { line: string; star: string }) {
  let along = 0
  let goal = 0
  let perMs = 0
  let heard = 0
  let last = performance.now()
  const going = alive()
  const draw = (now: number) => {
    if (!going() || !canvas.isConnected) return
    along = isSkipping() ? goal : Math.min(goal, along + (now - last) * perMs)
    last = now
    drawStars(canvas, sky, along, ink, now)
    const out = Math.min(sky.stars.length, Math.floor(Math.min(1, along) * (sky.stars.length + 2)))
    for (; heard < out; heard++) starCue(heard, sky.stars.length)
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
  return (to: 1 | 2, ms: number) => {
    perMs = (speed() * (to - along)) / ms
    goal = to
  }
}

const TIERS: Partial<Record<string, string>> = { rising: 'Rising', ascended: 'Ascended' }
/** The size of the name for each shape of screen, in units. The other lines go by it. */
const nameSize = ({ sky }: Arrival) => ({ computer: 11, sideways: sky.tier === 'ascended' ? 6.3 : 7.6, upright: 8.6 })[stage.shape]
/** Longer titles than this are written smaller on an upright phone, so that they stay on one line. */
const LONG_TITLE = 21

/** Alagard has no ö. The letter gets a class, and its dots are drawn on. */
function writeLetters(line: HTMLElement, text: string) {
  for (const word of text.split(' ')) {
    if (line.childNodes.length > 0) line.append(' ')
    const whole = add(line, 'word', 'span')
    for (const letter of word) add(whole, letter === 'ö' ? 'umlaut' : '', 'i').textContent = letter === 'ö' ? 'o' : letter
  }
}
/** The title, the name, the tier and what it does, still unseen. Between them they fill the bottom of the screen. */
export function writeWords(arrival: Arrival, sky: SkyInfo = arrival.sky): HTMLElement {
  const { layer, size, isUpright } = arrival
  const words = add(layer, 'reveal-words')
  words.style.cssText = `--s:${nameSize(arrival)};bottom:${size.height * (isUpright ? 0.09 : 0.035) * stage.u}px`
  if (sky.title) {
    const title = add(words, 'title')
    title.textContent = sky.title
    if (isUpright && sky.title.length > LONG_TITLE) title.style.setProperty('--small', `${LONG_TITLE / sky.title.length}`)
  }
  writeLetters(add(words, 'name'), sky.plain)
  const tier = TIERS[sky.tier]
  if (tier) add(words, 'tier').textContent = tier
  add(words, 'text').textContent = sky.short
  return words
}
/** The words come up out of the dark, one line after another. No sound and no jolt: the big moment has already been. */
export function fadeWords(words: HTMLElement, gap = 480, ms = 1500): Promise<void> {
  words.classList.add('on')
  const lines = [...words.children].filter((line) => line.className !== 'word')
  lines.forEach((line, i) => fade(line, 0, 1, ms, { delay: i * gap, steps: 12 }))
  return nap((lines.length - 1) * gap + ms)
}

/** The big hit: the screen shakes, rings of light go out and pieces fly. */
export function hit([x, y]: Spot, { light, sky }: Arrival, { power = 4, ring: wide = 200, spread = 60 } = {}) {
  shake(power)
  ring([x, y], '#ffffff', wide * 0.75, 4)
  setTimeout(() => !isSkipping() && ring([x, y], light, wide, 3), 110)
  burst([x, y], { n: level() > 1 ? 70 : 24, colors: ['#ffffff', light, `hsl(${sky.hue} ${sky.saturation ?? 80}% 48%)`], speed: 4.4, up: 0.6, life: 44, size: 3, spread })
}

/** The figure flies to its place in the table, where the same figure waits for it. */
export async function flyToTable({ sky, size }: Arrival, figure: HTMLElement, ms: number, opacity: number) {
  const { u } = stage
  const waiting = find('.sky-figure')
  if (waiting) dress(waiting, { visibility: 'hidden' })
  const place = skyPlace(size, sky.box)
  const from = figure.getBoundingClientRect()
  const table = stage.element!.getBoundingClientRect()
  const x = table.left + (place.left + place.width / 2) * u - from.left - from.width / 2
  const y = table.top + (place.top + place.height / 2) * u - from.top - from.height / 2
  move(figure, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `${x}px ${y}px`, scale: `${(place.height * u) / from.height}`, opacity }], ms, { easing: 'ease-in-out', fill: 'forwards' })
  await nap(ms)
  if (waiting) undress(waiting)
}
/** The middle of the table, on the page. */
export function tableMiddle(): Spot {
  const { left, top } = stage.element!.getBoundingClientRect()
  const felt = feltPlace(sizeNow())
  return [left + (felt.left + felt.width / 2) * stage.u, top + (felt.top + felt.height / 2) * stage.u]
}
