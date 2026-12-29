import { cue } from '../../../feel/cues'
import { shake } from '../../../feel/moves'
import { alive, later, nap } from '../../../feel/run'
import { drawAuroraStars, drawCurtains, drawLights } from '../../../feel/skies/lights'
import { starMarkup } from '../../../table/Star'
import { add, darken, fade, fadeWords, pictureBox, placeAt, wholeScreen, writeWords, type Reveal } from './parts'

/** The sky opens, curtain after curtain, and two stars light up for its two victories. */
export const auroraReveal: Reveal = async (arrival) => {
  const { layer, size, isUpright, show } = arrival
  const box = pictureBox(arrival)
  /** How far each curtain has opened, and after them the shape from Wyatt's card. */
  const opened = [0, 0, 0, 0]
  const open = (i: number, ms: number) => {
    const steps = Math.round(ms / 40)
    for (let k = 0; k <= steps; k++) later(k * 40, () => (opened[i] = k / steps))
  }

  const dark = darken(arrival)
  const sky = wholeScreen(arrival, (pen, wide, high, time) => {
    pen.clearRect(0, 0, wide, high)
    drawAuroraStars(pen, wide, high, time, Math.min(1, time), 120)
    drawCurtains(pen, wide, high, time, 1, opened)
  })
  const front = add(layer, 'reveal-sky')
  placeAt(front, box.left, box.top - (isUpright ? 0 : size.height * 0.06), box.width, box.height)
  const lights = add<HTMLCanvasElement>(front, '', 'canvas')
  lights.width = 137
  lights.height = 187
  const pen = lights.getContext('2d')!
  const going = alive()
  const began = performance.now()
  let last = 0
  const draw = (now: number) => {
    if (!going() || !lights.isConnected) return
    requestAnimationFrame(draw)
    if (now - last < 55) return
    last = now
    pen.clearRect(0, 0, 137, 187)
    if (opened[3] > 0) drawLights(pen, 12, 50, (now - began) / 1000, 1, opened[3])
  }
  requestAnimationFrame(draw)

  const words = writeWords(arrival)
  const stars = add(words, 'two')
  stars.innerHTML = starMarkup + starMarkup
  words.querySelector('.text')!.before(stars)

  cue('aurora', { lands: 2920 })
  fade(dark, 0, 1, 520)
  await nap(500)
  open(0, 1500)
  await nap(500)
  open(1, 1500)
  await nap(500)
  open(2, 1500)
  await nap(420)
  open(3, 1300)
  shake(1)
  await nap(1000)
  await fadeWords(words, 700)
  await nap(2100)

  cue('settle', { v: 0.7 })
  show()
  fade(words, 1, 0, 240)
  fade(front, 1, 0, 620)
  fade(dark, 1, 0, 760)
  fade(sky, 1, 0, 760)
  await nap(770)
}
