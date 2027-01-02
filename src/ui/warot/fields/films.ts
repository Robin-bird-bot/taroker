import type { Film } from '../../feel/live'
import { RAGGED } from '../../feel/sky'
import { mottle, toneAt, type Rgb } from '../../feel/texture'
import { art } from '../pieces/art'
import { GROUNDS } from './grounds'
import { stormCard } from './storm'

/* Small moving pictures of the War items: Battlefields on their cards, banners in the wind, a burning card and the scent of Aroma. */

const kept = new Map<string, Film>()
/** Every film is made once, so that all its pictures show the same frame. */
function once(key: string, make: () => Film): Film {
  const known = kept.get(key)
  if (known) return known
  const film = make()
  kept.set(key, film)
  return film
}

/** Its line, from the outside in. */
const frame = (cx: CanvasRenderingContext2D, width: number, height: number, colors: readonly string[]) =>
  colors.forEach((color, i) => {
    cx.strokeStyle = color
    cx.lineWidth = 1
    cx.strokeRect(i + 0.5, i + 0.5, width - 1 - 2 * i, height - 1 - 2 * i)
  })

const CARD: Film['size'] = [100, 140]
/** The weather of a Battlefield from edge to edge, as it is on the table. Its words go over that. */
export const fieldFilm = (id: string): Film =>
  once(`field-${id}`, () => {
    const ground = GROUNDS[id]
    if (!ground) {
      return {
        size: CARD,
        draw(drawing, _, now) {
          stormCard(drawing, now / 1000)
          frame(drawing.cx, ...CARD, ['#05060d', '#8ea4d8', '#1a2242'])
        },
      }
    }
    const plan = ground.plan?.(...CARD) ?? {}
    return {
      size: CARD,
      draw({ cx, image }, _, now) {
        const t = now / 1000
        const [width, height] = CARD
        for (let y = 0, i = 0; y < height; y++) {
          for (let x = 0; x < width; x++, i++) {
            const color = toneAt(ground.tones, ground.light(x, y, height, t, plan, i), x, y)
            image.data[i * 4] = color[0]
            image.data[i * 4 + 1] = color[1]
            image.data[i * 4 + 2] = color[2]
            image.data[i * 4 + 3] = 255
          }
        }
        cx.globalAlpha = 1
        cx.putImageData(image, 0, 0)
        ground.card(cx, t)
        cx.globalAlpha = 1
        // Darker towards the bottom, where its text is.
        for (let y = 84; y < height; y += 4) {
          cx.fillStyle = `rgba(4, 3, 8, ${Math.min(0.58, (y - 80) * 0.016)})`
          cx.fillRect(0, y, width, 4)
        }
        frame(cx, width, height, [ground.dark, ground.line, ground.dark])
      },
    }
  })

const pictures = new Map<string, HTMLImageElement>()
function pictureAt(name: string): HTMLImageElement | null {
  let picture = pictures.get(name)
  if (!picture) {
    picture = new Image()
    picture.src = art(`banners/${name}`)
    pictures.set(name, picture)
  }
  return picture.complete && picture.naturalWidth > 0 ? picture : null
}
/** The pole stands still, and the cloth moves in the wind: more at its foot than at the crossbar. */
export const bannerFilm = (id: string): Film =>
  once(`banner-${id}`, () => {
    const poleName = id === 'bavenging' ? 'pole-dark' : 'pole'
    const own = id.length * 1.7
    pictureAt(id)
    pictureAt(poleName)
    return {
      size: [72, 116],
      draw({ cx }, _, now) {
        cx.clearRect(0, 0, 72, 116)
        const [cloth, pole] = [pictureAt(id), pictureAt(poleName)]
        if (!cloth || !pole) return
        const t = now / 1000
        for (let y = 19; y < 98; y++) {
          const down = (y - 19) / 79
          const sway = Math.round((Math.sin(t * 1.7 - down * 3.6 + own) * 2.7 + Math.sin(t * 3 - down * 6.4 + own) * 1.1) * down ** 0.8)
          cx.drawImage(cloth, 0, y, 64, 1, 4 + sway, y, 64, 1)
        }
        // Light and shade run down the folds.
        cx.globalCompositeOperation = 'source-atop'
        for (let y = 21; y < 98; y++) {
          const fold = Math.sin(t * 1.7 - ((y - 19) / 79) * 5.6 + own + 0.9)
          if (fold <= 0.3 && fold >= -0.4) continue
          cx.fillStyle = fold > 0 ? 'rgba(255, 240, 210, 0.15)' : 'rgba(8, 2, 10, 0.26)'
          cx.fillRect(0, y, 72, 1)
        }
        cx.globalCompositeOperation = 'destination-over'
        cx.drawImage(pole, 4, 0)
        cx.globalCompositeOperation = 'source-over'
        cx.drawImage(pole, 0, 0, 64, 20, 4, 0, 64, 20)
      },
    }
  })

// ---------- Round a card ----------

/** Both are larger than the card: 18 on each side, 32 above it and 18 below. */
const ROUND: Film['size'] = [136, 190]
const [LEFT, RIGHT, TOP, BOTTOM] = [18, 136 - 19, 32, 190 - 19]
const ragged = (x: number, y: number) => RAGGED[(y & 3) * 4 + (x & 3)] - 0.5
/** `heat` is how bright a spot is, in steps of the colours. `beside`, `above` and `below` is how far it is from the card, and `inside` how far in from its edge. */
function aura(colors: readonly Rgb[], clear: number, solid: (heat: number) => number, heatAt: (spot: { x: number; y: number; beside: number; above: number; below: number; inside: number }, seconds: number) => number, rough: number): Film {
  const [width, height] = ROUND
  return {
    size: ROUND,
    draw({ cx, image: { data }, image }, _, now) {
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
          const [beside, above, below] = [Math.max(LEFT - x, x - RIGHT, 0), Math.max(0, TOP - y), Math.max(0, y - BOTTOM)]
          const inside = beside || above || below ? 0 : Math.min(x - LEFT, RIGHT - x, BOTTOM - y, y - TOP)
          // Far from the edge there is nothing of it.
          if (inside > 40) {
            data[i + 3] = 0
            continue
          }
          const heat = heatAt({ x, y, beside, above, below, inside }, now / 1000) + ragged(x, y) * rough
          if (heat < clear) {
            data[i + 3] = 0
            continue
          }
          const color = colors[Math.min(colors.length - 1, Math.floor(heat))]
          data[i] = color[0]
          data[i + 1] = color[1]
          data[i + 2] = color[2]
          data[i + 3] = solid(heat)
        }
      }
      cx.putImageData(image, 0, 0)
    },
  }
}

/** Flames climb round a card and lick over its upper edge. */
export const BURNING = aura(
  [[110, 16, 6], [214, 54, 10], [255, 126, 24], [255, 190, 60], [255, 244, 190]],
  0.5,
  (heat) => (heat < 1.2 ? 170 : 255),
  ({ x, y, beside, above, below }, s) => {
    const flicker = mottle(x * 3.2 + Math.sin(y * 0.08 + s * 4) * 5, y * 1.7 + s * 150) * 0.6 + mottle(x * 7 + 50, y * 3.6 + s * 230) * 0.4
    // At the top it only burns above the card, so that its rank can be read.
    const deep = above || beside || below ? 0 : Math.min(x - LEFT, RIGHT - x, BOTTOM - y)
    return (flicker * 1.75 - 0.42 - beside * 0.07 - below * 0.1 - above * 0.032 - deep * 0.075) * 5
  },
  0.8,
)
const SPARKS = ['#ffffff', '#f0c0ff', '#c88aff', '#8a4ae0']
/** Sparks jump off a card, sway and go out: a spell has just been used, and the card is stronger for it. */
export const SPARKING: Film = {
  size: ROUND,
  draw({ cx }, _, now) {
    cx.clearRect(0, 0, ...ROUND)
    const s = now / 1000
    for (let i = 0; i < 46; i++) {
      const own = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1
      const speed = 0.35 + own(1) * 0.55
      const age = (s * speed + own(2)) % 1
      // Each time it starts somewhere else on the edge: more of them at the sides and above than below.
      const turn = Math.floor(s * speed + own(2))
      const along = Math.abs(Math.sin((i + 1) * 7.13 + turn * 3.7) * 9301.7) % 1
      const isBeside = i % 3 > 0
      const x = isBeside ? (i % 2 ? LEFT : RIGHT) + (i % 2 ? -1 : 1) * age * 12 : LEFT + along * (RIGHT - LEFT)
      const y = isBeside ? TOP + 10 + along * (BOTTOM - TOP - 10) - age * 26 : TOP + 2 - age * 28
      if (Math.sin(s * 21 + i * 5) < -0.6) continue
      const big = age < 0.45 && i % 2 ? 3 : 2
      cx.fillStyle = SPARKS[Math.min(SPARKS.length - 1, Math.floor(age * 4.4))]
      cx.fillRect(Math.round(x + Math.sin(s * 3 + i) * 3 * age), Math.round(y), big, big)
    }
  },
}
/** A purple smell that rises from a card. */
export const SCENT = aura(
  [[70, 18, 92], [128, 44, 160], [190, 84, 220], [236, 170, 252]],
  0.55,
  (heat) => (heat < 1.2 ? 120 : heat < 2 ? 175 : 220),
  ({ x, y, beside, above, below, inside }, s) => {
    const bent = x + Math.sin(y * 0.06 + s * 1.3) * 7 + Math.sin(y * 0.023 - s * 0.7) * 9
    const haze = mottle(bent * 2.1 + 40, y * 1.05 + s * 46) * 0.62 + mottle(bent * 4.3, y * 2.2 + s * 78) * 0.38
    return (haze * 1.6 - 0.2 - Math.hypot(beside, above * 0.36, below) * 0.04 - Math.max(0, inside) * 0.022) * 4
  },
  0.9,
)
