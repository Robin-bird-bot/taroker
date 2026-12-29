import { cue } from '../../../feel/cues'
import { kick, shake } from '../../../feel/moves'
import { burst, ring } from '../../../feel/particles'
import { frames, isSkipping, later, level, move, nap } from '../../../feel/run'
import { ASCENDED } from '../../../feel/skies'
import { drawMoon, MOON_ROOM } from '../../../feel/skies/moon'
import { drawStars } from '../../../feel/sky'
import { middle, stage } from '../../../feel/stage'
import { skyArt } from '../../pieces'
import { add, addImage, darken, fade, fadeWords, flash, flyToTable, pictureBox, placeAt, starsComeOut, wholeScreen, writeWords, type Arrival, type Reveal } from './parts'

const GOLD = { line: '#ffcf5a', star: '#fff6d0' }

/** The moon in its colour, with its middle at this place and `size` across, in units. */
function addMoon({ layer, sky }: Arrival, x: number, y: number, size: number, isShaded: boolean) {
  const moon = add<HTMLCanvasElement>(layer, 'reveal-moon', 'canvas')
  const whole = size * (1 + 2 * MOON_ROOM)
  placeAt(moon, x - whole / 2, y - whole / 2, whole, whole)
  void drawMoon(moon, sky.hue, { isShaded, isGlowing: true })
  return moon
}
/** A figure with its shadow, its outline and room for its stars. */
function addFigure({ layer, sky }: Arrival, box: ReturnType<typeof pictureBox>) {
  const element = add(layer, 'reveal-sky figure')
  placeAt(element, box.left, box.top, box.width, box.height)
  const shadow = addImage(element, '', skyArt(sky.figure!, '-shadow'))
  const outline = addImage(element, 'outline', skyArt(sky.figure!, '-figure'))
  const stars = add<HTMLCanvasElement>(element, '', 'canvas')
  return { element, shadow, outline, stars }
}

/** The moon climbs behind the figure, and gold runs up its lines. */
export const risingReveal: Reveal = async (arrival) => {
  const { sky, layer, size, isUpright, show } = arrival
  const { u } = stage
  const box = pictureBox(arrival)
  if (!isUpright) box.top -= 3.5
  const dark = darken(arrival, false)
  const back = add(layer, 'reveal-sky')
  placeAt(back, box.left, box.top, box.width, box.height)
  const whole = addImage(back, 'whole', skyArt(sky.figure!))
  const moonSize = box.width * 1.5
  const moon = addMoon(arrival, size.width / 2, box.top + box.height * (isUpright ? 0.42 : 0.4) + moonSize / 2, moonSize, true)
  moon.style.visibility = 'hidden'
  const figure = addFigure(arrival, box)
  const gold = add<HTMLCanvasElement>(figure.element, '', 'canvas')
  drawStars(gold, sky, 2, GOLD)
  gold.style.visibility = 'hidden'
  const words = writeWords(arrival)
  const go = starsComeOut(figure.stars, sky)

  const air = cue('calm')
  fade(dark, 0, 1, 380)
  await nap(420)
  const stars = Math.min(1150, 460 + sky.stars.length * 46)
  go(1, stars)
  await nap(stars + 70)
  go(2, 520)
  cue('lines')
  await nap(560)
  cue('swell')
  fade(whole, 0, 0.95, 480)
  fade(figure.outline, 0, 1, 420)
  fade(figure.shadow, 0, 0.75, 420)
  await nap(560)

  // Here it goes further than a basic one.
  air.stop(700)
  cue('rising', { lands: 1410 })
  shake(1)
  moon.style.visibility = ''
  move(moon, frames((k) => ({ translate: `0 ${(1 - k) ** 3 * size.height * 0.95 * u}px` }), 40), 1500, { fill: 'both' })
  await nap(430)
  gold.style.visibility = ''
  move(gold, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 900, { easing: 'steps(24)', fill: 'both' })
  for (let i = 0; i < 9; i++) {
    later(i * 95, () => {
      if (isSkipping()) return
      const at = figure.element.getBoundingClientRect()
      const spot: [number, number] = [at.left + at.width * (0.2 + Math.random() * 0.6), at.top + at.height * (0.95 - i * 0.08)]
      burst(spot, { n: 8, colors: ['#ffcf5a', '#fff6d0', `hsl(${sky.hue} 90% 62%)`], speed: 1.1, up: 2, g: -0.02, life: 44, spread: at.width * 0.5 })
    })
  }
  await nap(980)
  move(figure.outline, [{ filter: 'brightness(3)' }, { filter: 'brightness(1.15)' }], 700, { fill: 'forwards' })
  if (!isSkipping()) ring(middle(figure.element), '#ffcf5a', 150, 3)
  kick(figure.element, 1.05, 300)
  shake(2)
  await nap(420)
  await fadeWords(words)
  await nap(1300)

  cue('settle')
  show()
  fade(words, 1, 0, 200)
  fade(dark, 1, 0, 620)
  fade(back, 1, 0, 420)
  move(moon, [{ translate: '0 0', opacity: 1 }, { translate: `0 ${size.height * 0.4 * u}px`, opacity: 0 }], 560, { easing: 'steps(10)', fill: 'forwards' })
  await flyToTable(arrival, figure.element, 660, 0.4)
}

/** Beams of light behind the moon. `out` is how far they reach, from 0 to 1. */
function drawRays(pen: CanvasRenderingContext2D, wide: number, high: number, cy: number, time: number, out: number, hue: number) {
  const reach = Math.hypot(wide, high) * 0.62
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + time * 0.16
    const length = i % 2 ? 0.62 : 1
    pen.fillStyle = `hsl(${hue} 85% ${i % 2 ? 48 : 60}%)`
    for (let r = reach * 0.16; r < reach * length * out; r += 2) {
      if ((Math.trunc(r / 2) + i) % 2 && r > reach * 0.5 * length) continue
      const size = Math.max(1, r * 0.055)
      pen.globalAlpha = 0.34 * (1 - r / (reach * length)) * out
      pen.fillRect(Math.round(wide / 2 + Math.cos(angle) * r - size / 2), Math.round(cy + Math.sin(angle) * r - size / 2), Math.ceil(size), Math.ceil(size))
    }
  }
  pen.globalAlpha = 1
}

/** Everything goes dark. A full moon, and the figure comes out of the sky towards you. */
export const ascendedReveal: Reveal = async (arrival) => {
  const { sky, layer, size, isUpright, light, show } = arrival
  const { u, shape } = stage
  const box = pictureBox(arrival)
  const middleAt = isUpright ? 0.4 : 0.5
  const moonSize = Math.min(size.height * 1.02, size.width * (isUpright ? 1.35 : 0.9))
  let rays = 0
  let scene = 0

  const dark = darken(arrival)
  const beams = wholeScreen(arrival, (pen, wide, high, time) => {
    pen.clearRect(0, 0, wide, high)
    if (rays > 0) drawRays(pen, wide, high, high * middleAt, time, rays, sky.hue)
  })
  const moon = addMoon(arrival, size.width / 2, size.height * middleAt, moonSize, false)
  moon.style.visibility = 'hidden'
  const effect = ASCENDED[sky.figure!]
  const moving = wholeScreen(arrival, (pen, wide, high, time, square) => {
    pen.clearRect(0, 0, wide, high)
    if (scene > 0) effect(pen, wide, high, time + 3, scene, [wide / 2, high * middleAt, (moonSize * u) / 2 / square])
  })
  const figure = addFigure(arrival, box)
  // Three of it rush past when it steps out.
  const ghosts = [3, 2, 1].map(() => {
    const ghost = addImage(figure.element, 'ghost', skyArt(sky.figure!, '-figure'))
    figure.element.prepend(ghost)
    return ghost
  })
  const words = writeWords(arrival)
  layer.append(words)
  const go = starsComeOut(figure.stars, sky, { line: `hsl(${sky.hue} 90% 72%)`, star: '#ffffff' })

  const dread = cue('dread')
  fade(dark, 0, 1, 700)
  await nap(760)
  for (let i = 0; i < 2; i++) {
    flash(dark, 2.2, 600)
    await nap(620)
  }
  dread.stop(700)
  const choir = cue('fullmoon')
  shake(1)
  moon.style.visibility = ''
  move(moon, frames((k) => ({ translate: `0 ${(1 - k) ** 3 * size.height * 1.1 * u}px` }), 50), 1500, { fill: 'both' })
  // Calm effects have no rays.
  if (level() > 1) for (let i = 0; i <= 12; i++) later(700 + i * 60, () => (rays = i / 12))
  await nap(1250)
  const stars = Math.min(900, 300 + sky.stars.length * 32)
  go(1, stars)
  await nap(stars + 40)
  go(2, 360)
  cue('lines', { v: 0.8, rate: 1.12 })
  await nap(420)
  fade(figure.outline, 0, 1, 300)
  cue('rise')
  await nap(560)

  // It steps out.
  choir.stop(160)
  cue('ascended')
  const at = middle(figure.element)
  if (!isSkipping()) {
    shake(4.5)
    ring(at, '#ffffff', 220, 4)
    burst(at, { n: level() > 1 ? 90 : 30, colors: ['#ffffff', light, `hsl(${sky.hue} 80% 45%)`], speed: 5.2, up: 0.8, life: 46, size: 4, spread: 120 })
  }
  later(110, () => !isSkipping() && ring(at, light, 260, 4))
  flash(dark, 5, 500)
  const large = { computer: 1.06, sideways: 0.86, upright: 1.14 }[shape]
  const up = { computer: -9.5, sideways: -7, upright: 0 }[shape] * u
  move(
    figure.element,
    [{ transform: 'none' }, { transform: `translateY(${up * 0.6}px) scale(${large * 1.2})`, offset: 0.45 }, { transform: `translateY(${up}px) scale(${large})` }],
    520,
    { easing: 'ease-out', fill: 'forwards' },
  )
  fade(figure.shadow, 0, 0.92, 160)
  move(figure.outline, [{ filter: 'brightness(4)' }, { filter: 'brightness(1.5)' }], 800, { fill: 'forwards' })
  ghosts.forEach((ghost, i) => move(ghost, [{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${1.25 + i * 0.22})` }], 620 + i * 130, { easing: 'ease-out' }))
  for (let i = 1; i <= 8; i++) later(i * 90, () => (scene = i / 8))
  await nap(560)
  move(figure.element, [{ translate: '0 0' }, { translate: `0 ${-1.1 * u}px` }, { translate: '0 0' }], 3200, { iterations: 9, easing: 'ease-in-out' })
  await nap(340)
  await fadeWords(words)
  await nap(1500)

  cue('settle')
  show()
  fade(words, 1, 0, 200)
  fade(beams, 1, 0, 480)
  fade(moving, 1, 0, 620)
  fade(dark, 1, 0, 760)
  move(moon, [{ opacity: 1, scale: '1' }, { opacity: 0.2, scale: '.62' }], 760, { easing: 'steps(12)', fill: 'forwards' })
  for (const animation of figure.element.getAnimations()) if (animation.effect?.getComputedTiming().iterations === 9) animation.cancel()
  await flyToTable(arrival, figure.element, 760, 0.55)
}
