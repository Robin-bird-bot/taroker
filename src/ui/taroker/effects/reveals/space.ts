import { cue, isCue } from '../../../feel/cues'
import { kick } from '../../../feel/moves'
import { isSkipping, nap, speed } from '../../../feel/run'
import { SCENES } from '../../../feel/skies'
import { uranusAway } from '../../../feel/skies/planets'
import { placeOf } from '../../../feel/skies/spot'
import { sound } from '../../../feel/sound'
import type { Spot } from '../../../feel/stage'
import { add, darken, fade, fadeWords, flash, hit, wholeScreen, writeWords, type Reveal } from './parts'

/** These arrive quietly, without a hit. */
const SOFT = ['cloudy-sky', 'false-star', 'micro-moon']
/** How long they take to arrive. Together with the dark before it, all of them land 3 seconds into their music. */
const ARRIVES = 2600
const CLOUDS_ARRIVE = 1500

/** The Planets and Anomalies that are one scene. Each has its own way of arriving, and all of them land at the same moment. */
export const sceneReveal: Reveal = async (arrival) => {
  const { sky, roll, layer, show } = arrival
  // Cloudy Sky is a basic one: shorter, and with the sounds of the basic ones.
  const isBasic = sky.tier === 'basic'
  const arrives = isBasic ? CLOUDS_ARRIVE : ARRIVES
  const scene = SCENES[sky.id]
  let began = 0
  let landed = 0
  let number: HTMLElement | null = null
  const dark = darken(arrival)
  const canvas = wholeScreen(arrival, (pen, wide, high, time, square) => {
    pen.clearRect(0, 0, wide, high)
    if (!began) return
    const come = landed ? 1 : Math.min(1, ((performance.now() - began) * speed()) / arrives)
    const since = landed ? ((performance.now() - landed) * speed()) / 1000 : -1
    const place = placeOf(sky.id, wide, high, 'reveal')
    scene(pen, wide, high, time + 3, 1, { ...place, come, since })
    if (number) number.style.translate = `${Math.round(uranusAway(wide, place.R, come)) * square}px 0`
  })
  const square = canvas.offsetWidth / canvas.width
  const spot = placeOf(sky.id, canvas.width, canvas.height, 'reveal')
  /** Its middle on the page, which is also the canvas's own corner. */
  const at: Spot = [spot.cx * square, spot.cy * square]
  const radius = spot.R * square

  // Uranus: numbers race by, slower and slower, and stop on the one of this round.
  if (sky.id === 'uranus') {
    number = add(layer, 'sky-number large', 'b')
    number.style.cssText = `left:${canvas.offsetLeft + at[0]}px;top:${canvas.offsetTop + at[1]}px`
  }
  const words = writeWords(arrival)

  if (isCue(sky.id)) cue(sky.id, { lands: 3000 })
  fade(dark, 0, 1, 420)
  await nap(400)
  began = performance.now()
  if (isBasic && !isSkipping()) sound.lines(1200)
  if (number) {
    let passed = 0
    let last = 0
    for (let wait = 70; passed + wait < arrives - 120; wait *= 1.085) {
      let next = last
      while (next === last) next = 1 + Math.trunc(Math.random() * 20)
      last = next
      number.textContent = `${next}`
      await nap(wait)
      passed += wait
    }
    number.textContent = `${roll}`
    await nap(arrives - passed)
  } else await nap(arrives)

  landed = performance.now()
  if (isBasic && !isSkipping()) sound.swell()
  kick(number, 1.5, 420)
  if (!SOFT.includes(sky.id) && !isSkipping()) {
    hit(at, arrival, { ring: Math.min(260, (radius * 1.2) / 2), spread: radius })
    flash(dark, 4, 480)
  }
  await nap(isBasic ? 200 : 780)
  await (isBasic ? fadeWords(words, 300, 600) : fadeWords(words, 620))
  await nap(1500)

  if (isBasic) sound.settleSky()
  else cue('settle')
  show()
  fade(words, 1, 0, 240)
  if (number) fade(number, 1, 0, 300)
  fade(dark, 1, 0, 760)
  fade(canvas, 1, 0, 760)
  await nap(770)
}
