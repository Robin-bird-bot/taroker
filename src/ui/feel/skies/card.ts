import { cardBorder } from './border'
import { drawHole, makeHole } from './hole'
import { ASCENDED, borderOf, isRare, SCENES, type SkyLook } from '.'
import { drawLights } from './lights'
import { newCanvas, type Pen } from './pen'
import { picture } from './pictures'
import { drawBeam } from './saucer'
import { placeOf } from './spot'

/*
 * Living cards. From Ascended up something on the card moves and light runs round its border. It is drawn over the
 * finished card, so that without it the card is simply still.
 */

/** A card's pictures are this large. */
export const [CARD_WIDE, CARD_HIGH] = [137, 187]
/** Which picture shows only the border of a card, for the tiers whose border is part of the card. */
const BORDERS = { ascended: 'border-2', planet: 'border-3', anomaly: 'border-4' } as const
const SHADE = '#05020a'

/** Draws only inside the border of the card. */
function inside(pen: Pen, by: number, draw: () => void) {
  pen.save()
  pen.beginPath()
  pen.rect(by, by, CARD_WIDE - by * 2, CARD_HIGH - by * 2)
  pen.clip()
  draw()
  pen.restore()
}
/** Gets darker row by row, so that the words on the card can be read. */
function shade(pen: Pen, from: number, rows: number, strength: (row: number) => number, by: number) {
  pen.fillStyle = SHADE
  for (let y = 0; y < rows; y++) {
    pen.globalAlpha = strength(y)
    pen.fillRect(by, from + y, CARD_WIDE - by * 2, 1)
  }
  pen.globalAlpha = 1
}

/** Only the part of `on` that lies on the border. */
function onBorder(layer: HTMLCanvasElement, border: HTMLImageElement, paint: (pen: Pen) => void) {
  const pen = layer.getContext('2d')!
  pen.globalCompositeOperation = 'source-over'
  pen.clearRect(0, 0, CARD_WIDE, CARD_HIGH)
  pen.drawImage(border, 0, 0)
  pen.globalCompositeOperation = 'source-in'
  paint(pen)
}
/** Two or three lights that chase each other round the border. */
function light(pen: Pen, { tier, hue }: SkyLook, time: number) {
  const [lights, speed] = tier === 'planet' ? [3, -0.9] : [2, 1.1]
  const round = pen.createConicGradient((time * speed) % 6.2832, CARD_WIDE / 2, CARD_HIGH / 2)
  for (let i = 0; i < lights; i++) {
    const at = (k: number) => (i + k) / lights
    round.addColorStop(at(0), `hsl(${hue} 100% 70% / 0)`)
    round.addColorStop(at(0.62), `hsl(${hue} 100% 70% / 0)`)
    round.addColorStop(at(0.9), `hsl(${hue} 100% 82% / .85)`)
    round.addColorStop(at(0.985), '#fff')
    round.addColorStop(at(0.995), `hsl(${hue} 100% 70% / 0)`)
  }
  pen.fillStyle = round
  pen.fillRect(0, 0, CARD_WIDE, CARD_HIGH)
}
/** The broken line slips, and a bright row runs down it. */
function glitch(pen: Pen, border: HTMLImageElement, time: number) {
  const roll = ((Math.floor(time * 9) * 2654435761) >>> 0) % 100
  if (roll < 34) {
    pen.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 3; i++) {
      const tall = 6 + ((roll * 7 + i * 31) % 26)
      const y = (roll * 13 + i * 57) % (CARD_HIGH - tall)
      pen.clearRect(0, y, CARD_WIDE, tall)
      pen.drawImage(border, 0, y, CARD_WIDE, tall, (roll + i) % 2 ? 2 : -2, y, CARD_WIDE, tall)
    }
    pen.globalCompositeOperation = 'source-in'
    pen.fillStyle = roll % 2 ? '#ff4f9a' : '#c8fff8'
    pen.fillRect(0, 0, CARD_WIDE, CARD_HIGH)
    return
  }
  const row = ((time * 0.45) % 1) * CARD_HIGH
  const lines = newCanvas(1, CARD_HIGH)
  const inner = lines.getContext('2d')!
  inner.fillStyle = '#e4fffb'
  for (let i = 0; i < 22; i++) {
    inner.globalAlpha = 1 - i / 22
    inner.fillRect(0, Math.round(row - i), 1, 1)
  }
  pen.drawImage(lines, 0, 0, CARD_WIDE, CARD_HIGH)
}

export type DrawCard = (pen: Pen, time: number) => void
/** What moves on this card, or null for one that lies still: the basic ones, Rising and Cloudy Sky. */
export function livingCard(sky: SkyLook): DrawCard | null {
  const { id, tier, figure } = sky
  if (!isRare(sky) || tier === 'basic' || tier === 'rising') return null
  const layer = newCanvas(CARD_WIDE, CARD_HIGH)
  const card = () => picture(`${id}-card`)
  const border = () => picture(BORDERS[tier])

  // The border and the name lie over what moves: they are cut out of the finished card.
  const cut = newCanvas(CARD_WIDE, CARD_HIGH)
  let isCut = false
  const drawEdge = (pen: Pen) => {
    const [whole, line] = [card(), border()]
    if (!whole || !line) return
    if (!isCut) onBorder(cut, line, (inner) => inner.drawImage(whole, 0, 0))
    isCut = true
    pen.drawImage(cut, 0, 0)
    pen.drawImage(whole, 8, 10, 121, 22, 8, 10, 121, 22)
  }
  const drawLight = (pen: Pen, time: number) => {
    const line = border()
    if (!line) return
    onBorder(layer, line, (inner) => (tier === 'anomaly' ? glitch(inner, line, time) : light(inner, sky, time)))
    pen.drawImage(layer, 0, 0)
  }
  const clear = (pen: Pen) => pen.clearRect(0, 0, CARD_WIDE, CARD_HIGH)

  if (tier === 'ascended') {
    const draw = ASCENDED[figure!]
    return (pen, time) => {
      clear(pen)
      const whole = card()
      if (!whole) return
      inside(pen, 5, () => {
        draw(pen, CARD_WIDE, CARD_HIGH, time, 0.8, [68.5, 172, 84])
        shade(pen, 126, 56, (row) => 0.66 * Math.min(1, row / 16), 5)
      })
      pen.drawImage(whole, 8, 9, 121, 33, 8, 9, 121, 33)
      drawEdge(pen)
      drawLight(pen, time)
    }
  }
  if (id === 'black-hole') {
    const hole = makeHole(CARD_WIDE, CARD_HIGH, 68, 80, 25)
    return (pen, time) => {
      const base = picture('black-hole-base')
      if (!base || !card()) return
      clear(pen)
      pen.drawImage(base, 0, 0)
      inside(pen, 4, () => drawHole(pen, hole, time))
      drawEdge(pen)
      drawLight(pen, time)
    }
  }
  if (id === 'invasion') {
    return (pen, time) => {
      const [base, saucer] = [picture('invasion-base'), picture('ufo')]
      if (!base || !saucer || !card()) return
      clear(pen)
      pen.drawImage(base, 0, 0)
      const [dx, dy] = [Math.round(Math.sin(time * 0.8) * 5), Math.round(Math.sin(time * 1.9) * 1.6)]
      pen.imageSmoothingEnabled = false
      pen.drawImage(saucer, 12 + dx, 34 + dy, 112, 45)
      inside(pen, 4, () => {
        drawBeam(pen, 68 + dx, 68 + dy, 18, CARD_HIGH, 58, time, 0.95)
        shade(pen, 134, 49, () => 0.55, 4)
      })
      drawEdge(pen)
      drawLight(pen, time)
    }
  }
  const line = borderOf(sky)
  const borderAt = line && cardBorder(line, CARD_WIDE, CARD_HIGH)
  if (id === 'aurora') {
    return (pen, time) => {
      const base = picture('aurora-base')
      if (!base || !picture('aurora')) return
      clear(pen)
      pen.drawImage(base, 0, 0)
      drawLights(pen, 12, 48, time)
      if (borderAt) pen.drawImage(borderAt(time), 0, 0)
    }
  }
  const scene = SCENES[id]
  const spot = placeOf(id, CARD_WIDE, CARD_HIGH, 'card')
  return (pen, time) => {
    const [base, name] = [picture(`${id}-base`), picture(`${id}-name`)]
    if (!base || !name) return
    clear(pen)
    pen.drawImage(base, 0, 0)
    inside(pen, 4, () => {
      scene(pen, CARD_WIDE, CARD_HIGH, time + 6, 1, { ...spot, come: 1, since: time + 9 })
      shade(pen, 121, 62, (row) => 0.72 * Math.min(1, row / 18), 4)
      shade(pen, 4, 34, (row) => 0.6 * (1 - row / 34), 4)
    })
    pen.drawImage(name, 0, 0)
    if (borderAt) pen.drawImage(borderAt(time), 0, 0)
  }
}
