import { WAROT_SPELLS, type SpellText } from '../../../data'
import { spellText } from '../../../games/warot/goods'
import { asset } from '../../assets'
import { pen } from './pen'
import { clamp, disc, glyph, ring, seg, TAU, type Glow, type Point } from './shapes'

/* The spell books on the canvas: their covers with the words on them, their pages, and the circles they draw. */

export type Element = SpellText['element']
interface Style {
  glow: Glow
  /** Of the name and the text on the cover. */
  ink: string
  text: string
  board: string
  /** What the pages darken to while the circle glows. */
  night: string
}
const DARK = '#1e0838'
export const ELEMENTS: Record<Element, Style> = {
  basic: { glow: ['#8a4a10', '#e8962a', '#ffd36a', '#fff6d8', DARK], ink: '#ffdf94', text: '#fff3dc', board: '#2f1a0e', night: '36,18,6' },
  nature: { glow: ['#1f6e2c', '#48b84a', '#b4f06c', '#f6ffd8', '#06180a'], ink: '#dcf8b0', text: '#fff3dc', board: '#0a2010', night: '8,34,12' },
  fire: { glow: ['#a81e08', '#ff5a1c', '#ffb02e', '#fff3c0', DARK], ink: '#ffc35a', text: '#fff3dc', board: '#3a090c', night: '44,8,4' },
  ice: { glow: ['#2458b4', '#4aa4ec', '#a4e2fb', '#ffffff', DARK], ink: '#e2f7ff', text: '#fff3dc', board: '#0a1a3c', night: '8,22,58' },
  electric: { glow: ['#a87c00', '#ffd21a', '#fff58c', '#ffffff', DARK], ink: '#33260a', text: '#33260a', board: '#5a4204', night: '34,28,6' },
  wind: { glow: ['#2a8c96', '#4fd0cc', '#b0f8ec', '#ffffff', DARK], ink: '#1c2942', text: '#1c2942', board: '#565c70', night: '10,38,48' },
  magic: { glow: ['#6a22a8', '#b04ae8', '#eaa4ff', '#fff0ff', DARK], ink: '#f6ccff', text: '#fff3dc', board: '#1b0a33', night: '30,8,54' },
  holy: { glow: ['#b8780c', '#ffc43a', '#ffeea8', '#ffffff', DARK], ink: '#6a4a10', text: '#6a4a10', board: '#7a6238', night: '52,32,4' },
  chaos: { glow: ['#8a1068', '#ff4fb8', '#5cf0e8', '#fff0fb', DARK], ink: '#ffc8ec', text: '#fff3dc', board: '#12040f', night: '40,4,34' },
}

/** The size of a card, in the pixels of its picture. */
export const CARD_WIDE = 100
export const CARD_HIGH = 140

// ---------- Loading ----------

const files = new Map<string, Promise<HTMLImageElement>>()
/** Loaded once. The pictures of the nine elements are not needed before somebody uses one. */
function load(path: string): Promise<HTMLImageElement> {
  const known = files.get(path)
  if (known) return known
  const loading = new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image()
    image.onload = () => done(image)
    image.onerror = () => fail(new Error(`No picture ${path}`))
    image.src = asset(`art/warot/${path}`)
  })
  loading.catch(() => files.delete(path))
  files.set(path, loading)
  return loading
}
let signs: Promise<Record<string, string[]>> | null = null
const loadSigns = () => (signs ??= fetch(asset('art/warot/spells/sym.json')).then((file) => file.json() as Promise<Record<string, string[]>>))

function canvasOf(wide: number, high: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [wide, high]
  const own = canvas.getContext('2d', { willReadFrequently: true })!
  own.imageSmoothingEnabled = false
  return [canvas, own]
}

interface Writing {
  canvas: HTMLCanvasElement
  wide: number
}
/** Words with hard edges. */
function write(text: string, size: number, color: string): Writing {
  const [canvas, own] = canvasOf(400, size * 2)
  own.font = `${size}px Alagard`
  own.fillStyle = '#fff'
  if (size > 20 && own.measureText(text).width > 140) own.letterSpacing = '-2px'
  own.fillText(text, 2, Math.floor(size * 1.25))
  const wide = Math.ceil(own.measureText(text).width)
  const image = own.getImageData(0, 0, 400, size * 2)
  const { data } = image
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  for (let i = 0; i < data.length; i += 4) {
    const isOn = data[i + 3] > 110
    data[i] = red
    data[i + 1] = green
    data[i + 2] = blue
    data[i + 3] = isOn ? 255 : 0
  }
  own.putImageData(image, 0, 0)
  return { canvas, wide }
}
/** A name. A long one is written small and pulled up to its full height, a little narrower than the others. */
function writeName(text: string, color: string, room: number, most: number): Writing {
  const normal = write(text, 32, color)
  if (normal.wide <= room) return normal
  const small = write(text, 16, color)
  const wide = Math.min(most, small.wide * 2)
  const [canvas, own] = canvasOf(most + 8, 64)
  own.drawImage(small.canvas, 2, 0, small.wide, 32, 2, 0, wide, 64)
  return { canvas, wide }
}
/** Breaks a text into lines that fit, as even as they can be. */
function linesOf(text: string, own: CanvasRenderingContext2D, room: number): string[] {
  own.font = '16px Alagard'
  const fill = (most: number) => {
    const lines: string[] = []
    for (const word of text.split(' ')) {
      const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
      if (lines.length > 0 && own.measureText(longer).width <= most) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    return lines
  }
  const fewest = fill(room).length
  for (let most = 50; most < room; most += 4) {
    const lines = fill(most)
    if (lines.length === fewest && lines.every((line) => own.measureText(line).width <= most)) return lines
  }
  return fill(room)
}

/** Everything that is needed to show one spell. */
export interface Book {
  spell: SpellText
  style: Style
  /** With its words on it, and as it is once it has been used. */
  cover: HTMLCanvasElement
  blank: CanvasImageSource & { width: number; height: number }
  inside: CanvasImageSource & { width: number; height: number }
  left: CanvasImageSource & { width: number; height: number }
  right: CanvasImageSource & { width: number; height: number }
  /** The page with its name. */
  page: HTMLCanvasElement
  /** The sign in the middle of its circle, and where that is drawn. */
  sign: HTMLCanvasElement
  dots: string[]
}
/** The signs of spells and the orbs, for what floats over a card. */
const emblems = new Map<string, HTMLCanvasElement>()
const mana = new Map<string, HTMLImageElement>()

const LETTERS = ['r', 'b', 'w', 'a', 'x']
/** The cover of a tome with its name, what it does, its stars and what it costs, all as they are in the data. */
async function paint(spell: SpellText): Promise<HTMLCanvasElement> {
  const style = ELEMENTS[spell.element]
  const [front, star] = await Promise.all([
    // One that has no picture of its own yet gets the plain cover of its element.
    load(`spells/c-${spell.id}.png`).catch(() => load(`spells/b-${spell.element}.png`)),
    load('spells/star.png'),
    ...LETTERS.map(async (letter) => void mana.set(letter, await load(`spells/mana-${letter}.png`))),
    document.fonts.load('32px Alagard'),
  ])
  const [cover, own] = canvasOf(CARD_WIDE * 2, CARD_HIGH * 2)
  own.drawImage(front, 0, 0, CARD_WIDE * 2, CARD_HIGH * 2)
  /** Half of a screen pixel at most, so that the words stay sharp. */
  const centred = ({ canvas, wide }: Writing, y: number) => own.drawImage(canvas, Math.round((109 - wide / 2) / 2) * 2 - 2, y)
  centred(writeName(spell.name, style.ink, 146, 138), 2)
  const lines = linesOf(spell.text, own, 152)
  lines.forEach((line, i) => centred(write(line, 16, style.text), 160 + (3 - lines.length) * 7 + i * 14))
  ;[...spell.cost].forEach((letter, i) => own.drawImage(mana.get(letter)!, 110 - spell.cost.length * 23 + i * 46, 216, 44, 44))
  for (let i = 0; i < spell.stars; i++) own.drawImage(star, -1, 200 - i * 30, 28, 28)
  return cover
}
/** Makes something for a spell once, and keeps it. */
function kept<T>(how: (spell: SpellText) => Promise<T>) {
  const known = new Map<string, Promise<T>>()
  return (id: string): Promise<T> => {
    const old = known.get(id)
    if (old) return old
    const making = how(spellText(id))
    making.catch(() => known.delete(id))
    known.set(id, making)
    return making
  }
}
const coverOf = kept(paint)
/** The same as a picture for the page. */
export const coverPicture = kept(async ({ id }) => (await coverOf(id)).toDataURL())

async function make(spell: SpellText): Promise<Book> {
  const style = ELEMENTS[spell.element]
  const [cover, blank, inside, left, right, words, all] = await Promise.all([
    coverOf(spell.id), load(`spells/b-${spell.element}.png`), load(`spells/inside-${spell.element}.png`), load('spells/page-left.png'), load('spells/page-right.png'),
    load(`spells/words-${Math.max(0, WAROT_SPELLS.indexOf(spell)) % 3}.png`), loadSigns(),
  ])
  const [page, onPage] = canvasOf(CARD_WIDE * 2, CARD_HIGH * 2)
  onPage.drawImage(left, 0, 0, CARD_WIDE * 2, CARD_HIGH * 2)
  onPage.drawImage(words, 0, 0, CARD_WIDE * 2, CARD_HIGH * 2)
  const name = writeName(spell.name, '#4a3218', 160, 156)
  onPage.drawImage(name.canvas, Math.round((98 - name.wide / 2) / 2) * 2 - 2, 14)

  // One that has no sign of its own borrows one from its element.
  const dots = all[spell.id] ?? all[WAROT_SPELLS.find(({ id, element }) => element === spell.element && all[id])!.id]
  const [sign, onSign] = canvasOf(28, 28)
  const isOn = (x: number, y: number) => dots[y]?.[x] === '#'
  dots.forEach((row, y) => [...row].forEach((_, x) => {
    if (!isOn(x, y)) return
    onSign.fillStyle = style.glow[isOn(x, y - 1) && isOn(x - 1, y) ? 2 : 3]
    onSign.fillRect(x, y, 1, 1)
  }))
  emblems.set(spell.id, sign)
  return { spell, style, cover, blank, inside, left, right, page, sign, dots }
}
/** Gets a spell ready to be shown. */
export const bookOf = kept(make)

// ---------- Drawing ----------

/** The sign of the spell that is being shown floats over a card. */
export function emblem(id: string, x: number, y: number, size: number, cover = 1) {
  const sign = emblems.get(id)
  if (!sign) return
  pen.globalAlpha = cover
  pen.drawImage(sign, Math.round(x - 14 * size), Math.round(y - 14 * size), 28 * size, 28 * size)
  pen.globalAlpha = 1
}
/** A mana orb: r, b or w. */
export function manaOrb(letter: string, x: number, y: number, size: number) {
  const orb = mana.get(letter)
  if (orb && size > 1) pen.drawImage(orb, Math.round(x - size / 2), Math.round(y - size / 2), size, size)
}
/** One of each colour, turning around a place. */
export const orbs = (x: number, y: number, r: number, t: number) =>
  ['r', 'b', 'w'].forEach((letter, i) => {
    const a = t / 140 + (i / 3) * TAU
    manaOrb(letter, x + Math.cos(a) * r, y + Math.sin(a) * r, 14)
  })

/** A page that turns about the spine. At 0 it lies on the right, at half a turn on the left. */
export function leaf(front: Book['inside'], back: Book['inside'], spine: number, y: number, turn: number, shade = 0.42) {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const w = Math.round(Math.abs(c) * CARD_WIDE)
  const side = c >= 0 ? front : back
  const fine = side.width / CARD_WIDE
  for (let i = 0; i < w; i++) {
    const q = Math.min(CARD_WIDE - 1, i / Math.abs(c))
    const h = CARD_HIGH * (1 + ((s * q) / CARD_WIDE) * 0.2)
    pen.drawImage(side, Math.floor((c >= 0 ? q : CARD_WIDE - 1 - q) * fine), 0, fine, side.height, c >= 0 ? spine + i : spine - 1 - i, y - (h - CARD_HIGH) * 0.62, 1, h)
  }
  if (s <= 0.02 || !w) return
  pen.fillStyle = `rgba(0,0,0,${(c >= 0 ? shade : shade * 0.6) * s})`
  const m = CARD_HIGH * (1 + s * 0.2)
  const edge = c >= 0 ? spine + w : spine - w
  const up = (m - CARD_HIGH) * 0.62
  pen.beginPath()
  pen.moveTo(spine, y)
  pen.lineTo(edge, y - up)
  pen.lineTo(edge, y - up + m - 6)
  pen.lineTo(spine, y + CARD_HIGH - 6)
  pen.fill()
}

/** Lines between places on a circle: `from` and `to` are each an angle and how far out. */
type Spoke = (i: number) => [from: [angle: number, far: number], to: [angle: number, far: number], grown: number, color: string]
/**
 * The circle of a spell. `p` is how much of it has been drawn, `turn` how far it has turned, and `power` how much it glows.
 * Once it is in the air a second band of letters spins the other way: `outer` is how much of that is there. `isSpent`: without its sign.
 */
export function circle({ spell, style, sign }: Book, cx: number, cy: number, r: number, p: number, turn: number, power: number, { outer = 0, isSpent = false } = {}) {
  const { glow } = style
  const grown = (from: number, to: number) => clamp((p - from) / (to - from))
  const at = (angle: number, far: number): Point => [cx + Math.cos(angle) * far, cy + Math.sin(angle) * far]
  const lines = (n: number, spoke: Spoke) => {
    for (let i = 0; i < n; i++) {
      const [from, to, much, color] = spoke(i)
      seg(at(...from), at(...to), much, color)
    }
  }
  disc(cx, cy, r * (1 + 0.1 * power), glow[0], grown(0, 0.5) * (0.12 + 0.13 * power))
  const rim: [number, string][] = r > 50 ? [[1, glow[1]], [0, glow[3]], [-1, glow[2]], [-2, glow[1]]] : [[0, glow[2]], [-1, glow[1]]]
  for (const [off, color] of rim) ring(cx, cy, r + off, grown(0, 0.42), -1.57, color)
  ring(cx, cy, r - (5 * r) / 42, grown(0.1, 0.5), 1.57, glow[1])
  ring(cx, cy, r * 0.72, grown(0.2, 0.6), -1.57 + turn * 0.2, glow[2])
  const letters = grown(0.3, 0.8) * 20
  for (let i = 0; i < letters; i++) glyph(i * 5 + spell.id.length, ...at(turn + (i / 20) * TAU, r * 0.8), glow[i % 5 ? 2 : 3])

  const start = -1.57 - turn * 0.6
  const inner = r * 0.72
  /** A shape with `n` corners. With `skip` every line jumps over some, which makes a star. */
  const shape = (n: number, first: number, color: string) =>
    lines(n, (i) => [[first + (i / n) * TAU, inner], [first + ((i + 1) / n) * TAU, inner], grown(0.45 + i * 0.06, 0.75 + i * 0.05), color])
  const star = (n: number, skip: number, wait: number, color: (i: number) => string) =>
    lines(n, (i) => [[start + ((i * skip) / n) * TAU, inner], [start + (((i + 1) * skip) / n) * TAU, inner], grown(0.42 + i * wait, (n === 5 ? 0.62 : 0.6) + i * wait), color(i)])
  switch (spell.element) {
    case 'ice':
      shape(3, start, glow[1])
      shape(3, start + Math.PI, glow[1])
      for (let i = 0; i < 6; i++) {
        const a = start + (i / 6) * TAU
        seg([cx, cy], at(a, inner), grown(0.5, 0.9), glow[0])
        for (const far of [0.4, 0.56]) {
          for (const off of [-0.7, 0.7]) {
            const [x, y] = at(a, r * far)
            seg([x, y], [x + Math.cos(a + off) * r * 0.13, y + Math.sin(a + off) * r * 0.13], grown(0.5, 0.9), glow[1])
          }
        }
      }
      break
    case 'magic':
      star(5, 2, 0.07, () => glow[1])
      break
    case 'holy':
      star(8, 3, 0.045, (i) => glow[i % 2 ? 1 : 0])
      break
    case 'nature':
      for (let i = 0; i < 6; i++) {
        const a = -turn * 0.6 + (i / 6) * TAU
        ring(...at(a, r * 0.36), r * 0.36, grown(0.42 + i * 0.05, 0.62 + i * 0.05), a, glow[i % 2 ? 1 : 0])
      }
      break
    case 'electric':
      lines(16, (i) => [[start + (i / 16) * TAU, r * (i % 2 ? 0.5 : 0.72)], [start + ((i + 1) / 16) * TAU, r * (i % 2 ? 0.72 : 0.5)], grown(0.42 + i * 0.02, 0.6 + i * 0.02), glow[1]])
      ring(cx, cy, r * 0.5, grown(0.5, 0.9), 0, glow[0])
      break
    case 'chaos':
      ;[0.98, 0.6, 0.86, 0.66, 0.94, 0.58, 0.8, 0.7].forEach((long, i) => {
        const a = start + (i / 8) * TAU
        const much = grown(0.42 + i * 0.04, 0.6 + i * 0.04)
        const [x, y] = at(a, r * 0.76 * long)
        seg(at(a, r * 0.12), [x, y], much, glow[i % 2 ? 2 : 1])
        for (const off of [-2.5, 2.5]) seg([x, y], [x + Math.cos(a + off) * r * 0.15, y + Math.sin(a + off) * r * 0.15], much, glow[i % 2 ? 2 : 1])
      })
      break
    case 'basic':
    case 'fire':
      shape(3, start, glow[spell.element === 'fire' ? 1 : 0])
      shape(3, start + Math.PI, glow[0])
      break
    default:
      shape(4, -turn * 0.6, glow[0])
      shape(4, 0.785 - turn * 0.6, glow[1])
  }
  if (p > 0.8) {
    pen.fillStyle = glow[3]
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(-turn * 0.5 + (i / 4) * TAU + 0.785, r).map(Math.round)
      pen.fillRect(x - 1, y - 1, 3, 3)
      pen.fillRect(x - 3, y, 7, 1)
      pen.fillRect(x, y - 3, 1, 7)
    }
  }
  if (outer > 0) {
    const far = r + 4 + 9 * outer
    ring(cx, cy, far + 4, outer, turn, glow[1])
    ring(cx, cy, far - 4, outer, -turn, glow[0])
    for (let i = 0; i < 28 * outer; i++) glyph(i * 3 + 1, ...at(-turn * 1.3 + (i / 28) * TAU, far), glow[i % 7 ? 1 : 3])
  }
  if (p < 0.42) {
    const [x, y] = at(-1.57 + grown(0, 0.42) * TAU, r).map(Math.round)
    pen.fillStyle = '#fff'
    pen.fillRect(x - 1, y - 1, 3, 3)
  }
  const shown = grown(0.5, 1)
  if (shown === 0 || isSpent) return
  const high = Math.round(28 * shown)
  pen.drawImage(sign, 0, 28 - high, 28, high, Math.round(cx - 28), Math.round(cy + 28 - high * 2), 56, high * 2)
  if (shown < 1) {
    pen.fillStyle = '#fff'
    pen.fillRect(Math.round(cx - 22), Math.round(cy + 27 - high * 2), 44, 1)
  }
}
