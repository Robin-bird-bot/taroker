import { cue } from '../../../feel/cues'
import { kick, shake } from '../../../feel/moves'
import { burst, ring } from '../../../feel/particles'
import { dress, frames, isSkipping, later, level, move, nap, undress } from '../../../feel/run'
import { skyPicture } from '../../../feel/skies/pictures'
import { drawBeam } from '../../../feel/skies/saucer'
import { stage, type Spot } from '../../../feel/stage'
import { feltPlace } from '../../layouts/columns'
import { skyArt } from '../../pieces'
import { skyCard } from '../../words'
import { add, addImage, darken, fade, fadeWords, pictureBox, placeAt, starsComeOut, wholeScreen, writeWords, type Reveal } from './parts'

/** The sky it breaks into. */
const VICTIM = 'taurus'
const LIGHT = ['#c8fff8', '#4fe0d0']
/** The saucer's picture is 134 x 54. */
const FLAT = 54 / 134

/** It starts as an ordinary Taurus. Then something comes for the bull. */
export const invasionReveal: Reveal = async (arrival) => {
  const { sky, layer, size, isUpright, show } = arrival
  const { u } = stage
  const bull = skyCard(VICTIM)
  const box = pictureBox(arrival)
  if (!isUpright) box.top -= 3.5
  layer.style.setProperty('--h', `${bull.hue}`)
  const dark = darken(arrival, false)
  const back = add(layer, 'reveal-sky')
  placeAt(back, box.left, box.top, box.width, box.height)
  const whole = addImage(back, 'whole', skyArt(VICTIM))
  const front = add(layer, 'reveal-sky figure')
  placeAt(front, box.left, box.top, box.width, box.height)
  const shadow = addImage(front, '', skyArt(VICTIM, '-shadow'))
  const outline = addImage(front, 'outline', skyArt(VICTIM, '-figure'))
  const go = starsComeOut(add<HTMLCanvasElement>(front, '', 'canvas'), bull)

  const wide = Math.min(size.width * (isUpright ? 0.86 : 0.46), 66)
  const high = wide * FLAT
  const top = size.height * (isUpright ? 0.06 : 0.035)
  const saucer = add(layer, 'reveal-saucer')
  placeAt(saucer, size.width / 2 - wide / 2, top, wide, high)
  addImage(saucer, '', skyPicture('ufo'))
  saucer.style.visibility = 'hidden'

  /** Where the beam leaves the saucer, on the page, and how wide it is there. */
  let from: { spot: Spot; wide: number } | null = null
  let beam = 0
  wholeScreen(arrival, (pen, across, down, time, square) => {
    pen.clearRect(0, 0, across, down)
    if (!from || beam <= 0) return
    const narrow = from.wide / square
    drawBeam(pen, from.spot[0] / square, from.spot[1] / square, narrow, down, narrow * (1.9 + beam), time, beam * 0.8)
  })
  let words = writeWords(arrival, bull)

  const air = cue('calm')
  fade(dark, 0, 1, 380)
  await nap(420)
  const stars = Math.min(1150, 460 + bull.stars.length * 46)
  go(1, stars)
  await nap(stars + 70)
  go(2, 500)
  cue('lines')
  await nap(540)
  cue('swell')
  fade(whole, 0, 0.95, 480)
  fade(outline, 0, 1, 420)
  fade(shadow, 0, 0.6, 420)
  await nap(260)
  await fadeWords(words, 200, 700)
  await nap(560)

  // The lights go: only the picture's and the words', never the whole screen's. Calm effects have no flicker.
  air.stop(60)
  cue('flicker')
  for (const ms of level() > 1 ? [70, 50, 110, 40] : []) {
    for (const each of [back, front, words]) dress(each, { visibility: 'hidden' })
    await nap(ms)
    undress(back, front, words)
    await nap(90 + ms)
  }
  const engine = cue('saucer')
  layer.style.setProperty('--h', `${sky.hue}`)
  fade(whole, 0.95, 0.3, 700)
  saucer.style.visibility = ''
  move(
    saucer,
    frames((k) => ({ translate: `${Math.sin(k * 9) * (1 - k) * 18 * u}px ${-((1 - k) ** 3) * (top + wide) * u}px`, rotate: `${Math.sin(k * 9) * (1 - k) * 14}deg` }), 44),
    1500,
    { fill: 'both' },
  )
  await nap(1540)
  shake(4.5)
  const hover = move(
    saucer,
    [{ transform: 'none' }, { transform: `translateY(${0.9 * u}px) rotate(1.4deg)` }, { transform: 'none' }, { transform: `translateY(${0.9 * u}px) rotate(-1.4deg)` }, { transform: 'none' }],
    3000,
    { iterations: 9, easing: 'ease-in-out' },
  )
  const room = layer.getBoundingClientRect()
  const spot: Spot = [room.left + (size.width / 2) * u, room.top + (top + high * 0.77) * u]
  from = { spot, wide: wide * u * 0.16 }
  cue('beam')
  shake(1)
  for (let i = 1; i <= 6; i++) later(i * 40, () => (beam = i / 6))
  if (!isSkipping()) burst(spot, { n: 30, colors: LIGHT, speed: 2.6, up: -1.2, life: 30, spread: wide * u * 0.3 })
  await nap(420)
  const rises = spot[1] - room.top - (box.top + box.height / 2) * u
  for (const [i, letter] of [...words.querySelectorAll('.name i')].entries()) {
    move(letter, [{ translate: '0 0' }, { translate: `${(i % 2 ? 1 : -1) * 0.3 * u}px ${-0.5 * u}px` }, { translate: '0 0' }], 130, { iterations: 9 })
  }
  move(
    front,
    frames((k) => {
      const up = k * k * (1.6 - 0.6 * k)
      return {
        translate: `${Math.sin(k * 13) * (1 - k) * 3 * u}px ${rises * up}px`,
        scale: `${1 - 0.94 * up}`,
        rotate: `${Math.sin(k * 11) * 22 * k}deg`,
        opacity: k > 0.97 ? 0 : 1,
        filter: `brightness(${1 + k * 1.8}) hue-rotate(${k * 120}deg)`,
      }
    }, 40),
    1500,
    { fill: 'both' },
  )
  await nap(1500)
  fade(whole, 0.3, 0, 260)
  engine.stop(1400)
  cue('gone')
  cue('invasion')
  if (!isSkipping()) {
    ring(spot, LIGHT[0], 90, 4)
    burst(spot, { n: 44, colors: [...LIGHT, '#ffffff'], speed: 3.4, up: 0.4, life: 32 })
  }
  kick(saucer, 1.05, 260)
  await nap(300)

  // And the sign changes.
  fade(words, 1, 0, 500)
  await nap(620)
  words.remove()
  words = writeWords(arrival)
  await fadeWords(words, 700)
  await nap(1500)

  cue('settle', { v: 0.8 })
  show()
  fade(words, 1, 0, 200)
  for (let i = 0; i <= 6; i++) later(i * 30, () => (beam = 1 - i / 6))
  hover.cancel()
  const felt = feltPlace(size)
  move(saucer, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `0 ${(felt.top + felt.height * 0.1 - top - high / 2) * u}px`, scale: '.42', opacity: 0 }], 640, { easing: 'ease-in-out', fill: 'forwards' })
  fade(dark, 1, 0, 640)
  await nap(650)
}
