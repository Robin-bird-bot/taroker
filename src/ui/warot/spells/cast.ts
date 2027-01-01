import { spellText } from '../../../games/warot/goods'
import { sounds } from '../../feel/spellSounds'
import { begin, isSkipping, later, level, nap } from '../../feel/run'
import { stage } from '../../feel/stage'
import { laneOf } from '../shows/telling'
import type { Telling } from '../shows/telling'
import { BASIC } from './acts/basic'
import { CHAOS } from './acts/chaos'
import { ELECTRIC } from './acts/electric'
import { FIRE } from './acts/fire'
import { HOLY } from './acts/holy'
import { ICE } from './acts/ice'
import { MAGIC } from './acts/magic'
import { NATURE } from './acts/nature'
import { WIND } from './acts/wind'
import { coolDown, flames } from './heat'
import { closeCanvas, dust, HIGH, openCanvas, pen, px, SCALE, spot, step, type Draw } from './pen'
import { bookOf, CARD_HIGH, CARD_WIDE, circle, leaf, type Book } from './pictures'
import { clamp, dart, ease, gate, io, TAU, type Area, type Glow } from './shapes'
import { castTable, type CastEntry, type CastTable, type Copy } from './table'

/*
 * A spell is used: its tome rises beside the cards, opens, draws its circle, and shoots. What it shoots is different for
 * every spell, and is in `acts/`. The rules have already finished, and nothing here waits for them or they for it.
 */

/** An arrow that stays where it hit. */
export interface Stuck {
  copy: Copy
  x: number
  y: number
  /** Where the card was then. */
  from?: Area
}
/** One spell on its way. */
export interface Cast extends Aim {
  spell: string
  /** The book is opened slowly, because it is the first one. */
  full: boolean
  g: Glow
  table: CastTable
  /** The card it is aimed at, and the second one. Without an aim it is a place in the middle of the row. */
  el: Copy
  second: Copy | null
  to: Area
  /** The cards it hit, in order: their place among `table.foes()`. */
  hits: number[]
  /** The letters of the mana it burns. */
  orbs: string[]
  /** The sign of the spell, 28 by 28 dots. */
  dots: string[]
  /** The middle of the book. */
  cx: number
  /** Where the circle is, which everything comes from. */
  ox: number
  oy: number
  step: (ms: number, draw: Draw) => Promise<void>
  /** The book is pushed back. */
  kick: (power: number) => void
  /** Draws the open book and its circle behind everything else, for every picture. */
  back: (dt: number, spin?: number, power?: number) => void
  /** Rings that a shot flies through: how far along they are, and how large. */
  gates: (list: [far: number, size: number][]) => void
  open: (q: number) => void
  /** A shot is this far along. */
  pass: (far: number) => void
  fire: (power: number, shaking: number) => void
  /** Everything stops for a moment as it hits. */
  freeze: (ms: number) => Promise<void>
  stick: (arrows: Stuck[]) => void
}
/** From the circle to the target. */
interface Aim {
  D: number
  ux: number
  uy: number
  aim: number
}
export interface Act {
  /** From when on the sign in the circle is gone, because something else is there. */
  hide?: number
  /** Before anything is seen. */
  prep?: (c: Cast) => void
  /** As the circle comes off the page. */
  pre?: () => void
  /** Something gathers in the circle. `q` goes from 0 to 1. */
  gather?: (c: Cast, q: number, x: number, y: number, dt: number, t: number) => void
  run: (c: Cast) => Promise<void>
}
export type Acts = Record<string, Act>
const ACTS: Acts = { ...BASIC, ...NATURE, ...FIRE, ...ICE, ...ELECTRIC, ...WIND, ...MAGIC, ...HOLY, ...CHAOS }

/** A spell that is not drawn yet strikes like an arrow, or like a charm if it has no single target. */
const actOf = (spell: string, isAimed: boolean) => ACTS[spell] ?? (isAimed ? ACTS.arrow : ACTS.arrows)

/** Only the first book of a game opens slowly. After that they are quick. */
let hasOpened = false
export const closeBooks = () => void (hasOpened = false)
/** How much each dot of a closed book takes before it goes. */
const WEAR = Array.from({ length: (CARD_WIDE * CARD_HIGH) / 4 }, () => Math.random())

/** Where the book opens, in pixels: beside the lanes if there is room, and on a phone held upright over a side it does not touch. */
function bookPlace(t: Telling, entry: CastEntry): { x: number; y: number; scale: number } {
  const lanes = [...stage.element!.querySelectorAll<HTMLElement>('.lane:not(.sent)')].map((lane) => lane.getBoundingClientRect())
  const [left, right] = [Math.min(...lanes.map((lane) => lane.left)), Math.max(...lanes.map((lane) => lane.right))]
  const side = t.sideOf(entry.seat)
  const isNear = side === 'you'
  const rowAt = (near: boolean) => {
    const { top, height } = laneOf(near ? 'you' : 'them', 0).getBoundingClientRect()
    return top + height / 2
  }
  const { innerWidth: wide, innerHeight: high } = window
  if (stage.shape !== 'upright') {
    if (ACTS[entry.spell] === ACTS.charge) {
      const scale = Math.min(3, (high * 0.4) / CARD_HIGH)
      return { x: (left + right) / 2, y: isNear ? high - 72 * scale : 74 * scale, scale }
    }
    const room = left - 8
    const scale = Math.min(3.4, room / 208, (high * 0.52) / CARD_HIGH)
    return { x: Math.max(room / 2, 102 * scale), y: Math.max(72 * scale, Math.min(high - 74 * scale, rowAt(isNear))), scale }
  }
  const scale = Math.min(3, wide / 208, (high * 0.27) / CARD_HIGH)
  const staysOwn = entry.at.length > 0 ? entry.at[0].seat === entry.seat : ['charge', 'summon', 'smokescreen', 'warp'].includes(entry.spell)
  return { x: wide / 2, y: staysOwn ? rowAt(!isNear) : isNear ? high - 74 * scale : 72 * scale + 4, scale }
}

/**
 * Shows a spell. `from` is where its tome was, and `land` puts how things now stand on the table as soon as it has hit.
 * The book closes by itself while the table goes on.
 */
export async function showCast(t: Telling, entry: CastEntry, from: DOMRect | null, land: () => void): Promise<void> {
  const book = await bookOf(entry.spell)
  // Something may have been stopped while its pictures were loading.
  await nap(0)
  const isFull = !hasOpened && level() === 2 && !isSkipping()
  hasOpened = true
  const place = bookPlace(t, entry)
  const start = from ?? new DOMRect(place.x - 15, t.sideOf(entry.seat) === 'you' ? window.innerHeight + 10 : -52, 30, 42)
  openCanvas(document.body, place.scale)
  coolDown()
  const table = castTable(t, entry)
  const landed = () => {
    land()
    table.landed()
  }
  const close = await read(t, entry, book, table, place, start, isFull, landed)
  begin(close())
}

/** Opens the book and lets it shoot. Gives back how it closes. */
async function read(t: Telling, entry: CastEntry, book: Book, table: CastTable, place: { x: number; y: number }, start: DOMRect, isFull: boolean, land: () => void): Promise<() => Promise<void>> {
  const { style } = book
  const g = style.glow
  const act = actOf(entry.spell, entry.at.length > 0)
  const cx = Math.round(place.x / SCALE)
  const top = Math.round(clamp(place.y / SCALE - CARD_HIGH / 2, 3, HIGH - CARD_HIGH - 4))
  const tome = { x: (start.left + start.width / 2) / SCALE, y: (start.top + start.height / 2) / SCALE, size: start.width / SCALE / CARD_WIDE }
  const float = (time: number) => top + Math.round(Math.sin(time / 380) * 1.6)
  let y = top

  sounds.rise()
  await step(isFull ? 380 : 230, (q) => {
    const a = ease(q)
    const size = tome.size + (1 - tome.size) * a
    const at = { x: tome.x + (cx - tome.x) * a, y: tome.y + (top + CARD_HIGH / 2 - tome.y) * a - Math.sin(q * Math.PI) * 14 }
    pen.drawImage(book.cover, Math.round((at.x - 50 * size) * 2) / 2, Math.round((at.y - 70 * size) * 2) / 2, CARD_WIDE * size, CARD_HIGH * size)
    if (Math.random() < 0.6) dust(at.x + (Math.random() - 0.5) * 90 * size, at.y + 60 * size, 1, { c: [g[2], g[1], g[0]], a: 1.57, w: 0.6, v: 26, g: -10, l: 0.7 })
  })
  await step(isFull ? 460 : 90, (_, __, time) => {
    y = float(time)
    pen.drawImage(book.cover, cx - 50, y, CARD_WIDE, CARD_HIGH)
  })

  sounds.open()
  if (isFull) later(240, () => [0, 1, 2].forEach((i) => sounds.page(i)))
  /** The book, as far open as `q`. */
  const drawBook = (q: number, at: number) => {
    const opened = io(clamp(q / (isFull ? 0.5 : 1)))
    const turn = opened * Math.PI
    const spine = Math.round(cx - 50 + 50 * opened)
    const left = turn > 1.6 ? 97 : 0
    pen.fillStyle = 'rgba(0,0,0,0.45)'
    px(spine - left, at + CARD_HIGH - 1, left + 100, 4)
    pen.fillStyle = style.board
    px(spine, at + 3, 99, CARD_HIGH - 4)
    if (turn > 0) pen.drawImage(book.right, spine, at, CARD_WIDE, CARD_HIGH)
    const pages = isFull ? [0, 1, 2].map((i) => io(clamp((q - 0.24 - i * 0.13) / 0.5)) * Math.PI) : [turn * 0.97]
    const cover = () => leaf(book.cover, book.inside, spine, at, turn)
    if (turn >= Math.PI / 2) cover()
    pages.forEach((page, i) => page >= Math.PI / 2 && leaf(book.right, i === pages.length - 1 ? book.page : book.left, spine, at, page, 0.3))
    for (const page of pages.toReversed()) if (page > 0 && page < Math.PI / 2) leaf(book.right, book.left, spine, at, page, 0.3)
    if (turn < Math.PI / 2) cover()
  }
  /** The pages darken, so that the circle glows. */
  const dim = (much: number, leftToo = 0, off = 0) => {
    pen.fillStyle = `rgba(${style.night},${0.92 * much})`
    px(cx, y + 2 + off, 92, 131)
    pen.fillStyle = `rgba(${style.night},${(0.5 + 0.38 * leftToo) * much})`
    px(cx - 92, y + 2 + off, 92, 131)
  }
  await step(isFull ? 640 : 270, (q, _, time) => {
    y = float(time)
    drawBook(q, y)
  })

  sounds.circle(book.spell.element, isFull)
  const c = prepare(t, entry, table, { g, cx, oy: top + 58, isFull, dots: book.dots })
  act.prep?.(c)
  let turned = 0
  const page = cx + 46
  await step(isFull ? 620 : 240, (q, dt, time) => {
    y = float(time)
    turned += dt * 0.5
    drawBook(1, y)
    dim(clamp(q * 3))
    circle(book, page, y + 67, 42, q, turned, 0.35)
    if (Math.random() < 0.7) {
      const a = Math.random() * TAU
      dust(page + Math.cos(a) * 42, y + 67 + Math.sin(a) * 42, 1, { c: [g[3], g[2], g[1]], v: 9, g: -22, l: 0.7 })
    }
  })
  act.pre?.()
  await step(isFull ? 600 : 360, (q, dt, time) => {
    y = float(time)
    const a = io(q)
    const at = { x: page + (cx - page) * a, y: y + 67 - 9 * a }
    turned += dt * (1 + 10 * q * q)
    drawBook(1, y)
    dim(1, a)
    const shaky = (Math.random() - 0.5) * q * 2.4
    circle(book, Math.round(at.x + shaky), Math.round(at.y), Math.round(42 + 14 * a), 1, turned, 0.4 + q, { outer: clamp(q * 1.5 - 0.3), isSpent: act.hide !== undefined && q > act.hide })
    for (let i = 0; i < 3; i++) {
      const b = Math.random() * TAU
      const far = 86 + Math.random() * 30
      dust(cx + Math.cos(b) * far, at.y + Math.sin(b) * far, 1, { a: b + Math.PI, w: 0.1, v: 170, g: 0, l: 0.45, k: 0.3, c: [g[1], g[2], g[3]] })
    }
    act.gather?.(c, q, at.x, at.y, dt, time)
  })

  c.oy = y + 58
  Object.assign(c, aimAt(c, c.to))
  let pushed = 0
  let gates: { far: number; size: number; open: number }[] = []
  Object.assign(c, {
    kick: (power) => void (pushed = power),
    back(dt, spin = 2.4, power = 1) {
      turned += dt * spin
      pushed *= Math.exp(-dt * 9)
      const off = Math.round(pushed)
      drawBook(1, y + off)
      dim(0.92, 1, off)
      circle(book, cx, c.oy + off, 56, 1, turned, power, { outer: 1, isSpent: true })
      for (const ring of gates) {
        if (ring.open > 1) ring.open += dt * 8
        if (ring.open <= 0 || ring.open >= 2) continue
        const isPassed = ring.open > 1
        gate(c.ox + c.ux * c.D * ring.far, c.oy + c.uy * c.D * ring.far, c.aim, isPassed ? ring.size * (1 + (ring.open - 1) * 0.9) : ring.size * (1.5 - 0.5 * ease(ring.open)), g, 0.32, isPassed ? 2 - ring.open : 1)
      }
    },
    gates: (list) => void (gates = list.map(([far, size]) => ({ far, size, open: 0 }))),
    open: (q) =>
      gates.forEach((ring, i) => {
        const was = ring.open
        ring.open = clamp(q * 1.9 - i * 0.28)
        if (ring.open > 0 && was === 0) sounds.gate(i)
      }),
    pass(far) {
      for (const ring of gates) {
        if (ring.open !== 1 || far < ring.far) continue
        ring.open = 1.001
        dust(c.ox + c.ux * c.D * ring.far, c.oy + c.uy * c.D * ring.far, 8, { v: 70, g: 0, l: 0.25, c: [g[3], g[2]] })
      }
    },
  } satisfies Partial<Cast>)
  await act.run(c)
  land()
  return () => close(book, cx, y)
}

const aimAt = ({ ox, oy }: { ox: number; oy: number }, to: Area): Aim => {
  const [x, y] = [to.x - ox, to.y - oy]
  const D = Math.hypot(x, y) || 1
  return { D, ux: x / D, uy: y / D, aim: Math.atan2(y, x) }
}
const LETTERS = { red: 'r', blue: 'b', white: 'w' } as const

/** Everything an act needs to know and to draw with. */
function prepare(t: Telling, entry: CastEntry, table: CastTable, { g, cx, oy, isFull, dots }: { g: Glow; cx: number; oy: number; isFull: boolean; dots: string[] }): Cast {
  const { seat, at, hits, shrugged = [], spell } = entry
  const aimed = at.length > 0 ? at : [...hits, ...shrugged].slice(0, 1)
  const whose = aimed[0]?.seat ?? 1 - seat
  const el = table.at(whose, aimed[0]?.lane ?? 0)
  // Nobody picked what it hits, so it goes to the middle of the row.
  const row = at.length === 0 && hits.length !== 1 ? (spellText(spell).aim.startsWith('any') ? table.owns() : table.foes()) : []
  const to = row.length > 0 ? { ...spot(row[0]), x: (spot(row[0]).x + spot(row.at(-1)!).x) / 2 } : spot(el)
  const foes = t.scene().players[1 - seat].lanes.flatMap((held, lane) => (held ? [lane] : []))
  const rival = t.from.players[1 - seat].mana
  const orbs = (['red', 'blue', 'white'] as const).flatMap((color) => Array<string>(rival[color]).fill(LETTERS[color]))
  const c: Cast = {
    spell, full: isFull, g, table, el, to, cx, ox: cx, oy,
    second: at.length > 1 ? table.at(at[1].seat, at[1].lane) : null,
    hits: hits.map(({ lane }) => foes.indexOf(lane)).filter((place) => place >= 0),
    orbs, dots,
    ...aimAt({ ox: cx, oy }, to),
    step,
    kick: () => {},
    back: () => {},
    gates: () => {},
    open: () => {},
    pass: () => {},
    fire(power, shaking) {
      c.kick(power)
      table.shake(shaking)
      dust(c.ox, c.oy, 18 + power, { a: c.aim, w: 1.6, v: 190, g: 0, l: 0.35, k: 4, c: [g[3], g[2], g[1]] })
    },
    freeze: (ms) => (level() === 2 ? nap(ms) : Promise.resolve()),
    stick(arrows) {
      for (const arrow of arrows) {
        const now = spot(arrow.copy)
        arrow.from ??= now
        dart(arrow.x + (now.x - arrow.from.x), arrow.y + (now.y - arrow.from.y), Math.PI / 2 + (arrow.x - c.cx) * 0.0025, g)
      }
    },
  }
  return c
}

/** The book falls shut and crumbles from the top. */
async function close({ style, blank, inside, right }: Book, cx: number, y: number) {
  const g = style.glow
  sounds.shut()
  await step(170, (q, dt) => {
    const spine = Math.round(cx - 50 * io(q))
    pen.fillStyle = style.board
    px(spine, y + 3, 99, CARD_HIGH - 4)
    pen.drawImage(right, spine, y, CARD_WIDE, CARD_HIGH)
    leaf(blank, inside, spine, y, Math.PI * (1 - io(q)))
    flames(dt)
  })
  const rest = document.createElement('canvas')
  const [wide, high] = [CARD_WIDE / 2, CARD_HIGH / 2]
  ;[rest.width, rest.height] = [wide, high]
  const own = rest.getContext('2d')!
  own.imageSmoothingEnabled = false
  own.drawImage(blank, 0, 0, wide, high)
  await step(280, (q, dt) => {
    for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) if (WEAR[j * wide + i] + (j / high) * 0.35 < q * 1.35) own.clearRect(i, j, 1, 1)
    pen.drawImage(rest, cx - 50, y + Math.round(q * q * 8), CARD_WIDE, CARD_HIGH)
    for (let i = 0; i < 3; i++) {
      dust(cx + (Math.random() - 0.5) * 94, y + clamp(q * 1.1 + (Math.random() - 0.5) * 0.3) * CARD_HIGH, 1, { a: -1.57, w: 1.4, v: 34, g: -26, l: 0.6, s: 2, c: [g[2], g[1], g[0], style.board] })
    }
    flames(dt)
  })
  await step(300, (_, dt) => flames(dt))
  closeCanvas()
}
