import { itemText } from '../../../games/warot/goods'
import type { LogEntry } from '../../../games/warot/log'
import { kick, putDown, shake } from '../../feel/moves'
import { burst, ring, shot } from '../../feel/particles'
import { drop, hold, later, level, move, nap, prop, settle, speed, dress } from '../../feel/run'
import { comet, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { pixel } from '../../feel/canvas'
import { arcRound, blow, colorsOf, paintArrival, spanOf, storm, type Area, type Part } from '../fields/paint'
import { drawBolt, jagged, type Path } from '../fields/pens'
import { art } from '../pieces/art'
import type { Lane } from '../tableData'
import { flip } from './clash'
import { cardIn, handPose, laneOf, pictureOf, portraitOf, sideColor, theirCards, theirHand, type Telling } from './telling'
import { entrance } from './tarots'

/*
 * Battlefields at the table: how one arrives, and what its weather does to the cards at the start of a turn.
 * From design/feel/warot-storm.js and design/feel/warot-battlefields.js.
 */

type Weather = Extract<LogEntry, { type: 'weather' }>
type Struck = Weather['struck'][number]
/** The sizes of the table, for something that is not in it. */
const sizes = () => `--u:${stage.u}px;--f:${stage.element?.style.getPropertyValue('--f') || '10px'}`

/** One soft light over the whole screen, less of it with calm effects. */
function light(color: string, bright: number, ms: number) {
  if (!level()) return
  const over = prop('zap')
  over.style.background = color
  move(over, [{ opacity: level() > 1 ? bright : bright / 3 }, { opacity: 0 }], ms, { easing: 'steps(7)', fill: 'forwards' }).onfinish = () => drop(over)
}

// ---------- How one arrives ----------

/** What is heard as it comes. */
const SOUNDS: Record<string, () => void> = {
  magical: () => {
    sound.magic()
    sound.star(5, 8)
  },
  fiery: () => {
    sound.whoosh()
    sound.boom(1)
  },
  icy: () => {
    sound.gust()
    sound.clack(9)
  },
  grassy: () => {
    sound.riffle(0)
    sound.wind()
  },
  holy: () => {
    sound.magic()
    sound.star(6, 10)
  },
  smoky: () => {
    sound.puff(6)
    sound.wind()
  },
  void: () => {
    sound.omen()
    sound.boom(1)
  },
  golden: () => {
    for (const ms of [0, 120, 260]) later(ms, sound.coin)
    sound.magic()
  },
  windy: () => {
    sound.gust()
    sound.wind()
  },
}

/** The table inside its frame, on the screen, and how far down its two halves meet. */
function fieldBox() {
  const { left, top, width, height } = find('.battlefield')!.getBoundingClientRect()
  const edge = 0.62 * stage.u
  const inner = { left: left + edge, top: top + edge, width: width - 2 * edge, height: height - 2 * edge }
  return { ...inner, split: (middle(find('.middle-line')!)[1] - inner.top) / inner.height }
}

/** Clouds, fire or whatever it is closes over its part of the table. Then comes its name, and what it does. `land` puts it on the table. */
export async function arrive(id: string, part: Part, land: () => void) {
  if (!level()) {
    land()
    return nap(300)
  }
  const { left, top, width, height, split } = fieldBox()
  const area: Area = { width, height, pixel: Math.max(2, Math.round(stage.u * 0.3)), part, split }
  const { name, dark } = colorsOf(id)
  const { text, textOnTable, name: title } = itemText(id)
  const isStorm = SOUNDS[id] === undefined

  const box = prop('field-arrival')
  box.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;--name:${name};--dark:${dark};${sizes()}`
  const span = spanOf(area)
  const canvas = hold(document.createElement('canvas'), box)
  canvas.className = 'px'
  canvas.style.cssText = `top:${span.top}px;height:${span.height}px`
  /** A big forked bolt, for a few pictures. */
  let bolt: { left: number; make: () => Path[]; paths: Path[] } | null = null
  const film = paintArrival(canvas, id, area, {
    speed: speed(),
    onFrame: (cx) => {
      if (!bolt || bolt.left-- <= 0) return
      if (bolt.left % 2) bolt.paths = bolt.make()
      bolt.paths.forEach((path, i) => drawBolt(cx, path, i ? 1 : 4, i ? 0.8 : 1.6))
    },
  })
  const words = hold(document.createElement('div'), box)
  words.className = 'field-words'
  const at = part === 'all' ? 0.43 : part === 'top' ? split / 2 : (1 + split) / 2
  words.style.top = `${at * 100}%`
  // Half of the table of a phone held sideways is low.
  words.style.setProperty('--big', stage.shape === 'sideways' && part !== 'all' ? '0.66' : '1')
  const [heading, told] = ['b', 'p'].map((tag) => words.appendChild(document.createElement(tag)))
  heading.textContent = title
  told.textContent = textOnTable ?? text
  heading.style.opacity = told.style.opacity = '0'

  try {
    if (isStorm) {
      sound.wind()
      await nap(900)
      for (const ms of [430, 520]) {
        sound.farThunder(1)
        film.flash(0.5)
        await nap(ms)
      }
      const [w, h] = [canvas.width, canvas.height]
      const make = (): Path[] => {
        const heart = [w / 2, h * 0.45]
        const main = jagged([w * 0.56, -3], heart, 10)
        return [main, ...[-1, 1].flatMap((way) => {
          const knee = main[Math.floor(main.length / 2)]
          return [jagged(heart, [heart[0] + way * w * 0.34, h * 0.8], 8), jagged(knee, [knee[0] + way * w * 0.22, h * 0.5], 7)]
        })]
      }
      bolt = { left: 9, make, paths: make() }
      film.flash(1.5)
      sound.thunder()
      sound.boom(2)
      shake(11)
      light('#dfe8ff', 0.55, 420)
    } else {
      SOUNDS[id]()
      await nap(950)
      film.flash(1.2)
      sound.slam(0.9)
      shake(6)
      light(name, 0.32, 360)
    }
    move(heading, [{ opacity: 0, transform: 'scale(2.4)' }, { opacity: 1, transform: 'scale(0.94)', offset: 0.7 }, { opacity: 1, transform: 'none' }], 300, { fill: 'both', easing: 'steps(8)' })
    await nap(520)
    move(told, [{ opacity: 0 }, { opacity: 1 }], 450, { fill: 'both', easing: 'steps(12)' })
    await nap(isStorm ? 2300 : 2100)
    land()
    move(words, [{ opacity: 1 }, { opacity: 0 }], 240, { fill: 'forwards', easing: 'steps(6)' })
    move(canvas, [{ opacity: 1 }, { opacity: 0 }], 620, { fill: 'forwards', easing: 'steps(12)' })
    await nap(620)
  } finally {
    film.stop()
    drop(box)
  }
}

// ---------- What it does at the start of a turn ----------

interface Hit extends Struck {
  lane: Lane
  element: HTMLElement
}
const puffOf = (element: HTMLElement, colors: string[], n = 30, more: Parameters<typeof burst>[1] = {}) =>
  burst(middle(element), { n, colors, speed: 2.6, up: 1, life: 38, spread: element.offsetWidth * 0.8, ...more })

/** What a card gains and loses, in a small box over it. */
function tellChange({ element, attack, defense }: Hit) {
  const [x, y] = middle(element)
  const box = prop('weather-pop')
  for (const [icon, amount] of [['i-atk', attack], ['i-def', defense]] as const) {
    if (!amount) continue
    const part = box.appendChild(document.createElement('span'))
    part.className = amount < 0 ? 'less' : ''
    const picture = part.appendChild(new Image())
    Object.assign(picture, { src: art(icon), alt: '', className: 'px' })
    part.append(amount < 0 ? `−${-amount}` : `+${amount}`)
  }
  box.style.cssText = `left:${x}px;top:${y}px;${sizes()}`
  move(
    box,
    [
      { transform: 'translate(-50%,-30%) scale(.3)', opacity: 0 },
      { transform: 'translate(-50%,-70%) scale(1.35)', opacity: 1, offset: 0.14 },
      { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.28 },
      { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-100%)', opacity: 0 },
    ],
    1250,
    { fill: 'both' },
  ).onfinish = () => drop(box)
}

/** The wind picks up, and static hops from card to card until it settles on the ones that are struck. */
async function aim(t: Telling, hits: Hit[]) {
  sound.gust()
  storm.wind = 1
  // It gets dark around the table, not on it.
  const dark = prop('weather-dark')
  stage.element?.before(dark)
  const hop = (element: HTMLElement, isLast: boolean) => {
    const box = element.getBoundingClientRect()
    let arc = arcRound(box, pixel())
    let last = 0
    shot(isLast ? 380 : 150, (cx, k) => {
      const step = Math.floor(k * (isLast ? 9 : 4))
      if (step !== last) [last, arc] = [step, arcRound(box, pixel())]
      drawBolt(cx, arc, 1, 0.8)
    })
    move(element, [{ filter: 'brightness(1.9)' }, { filter: 'none' }], isLast ? 420 : 170)
    sound.click(isLast ? 1 : 0.4)
  }
  const rows = hits.map(({ seat }) => t.scene().players[seat].lanes.flatMap((held, lane) => (held ? [laneOf(t.sideOf(seat), lane)] : [])))
  await nap(260)
  for (let n = 0; n < 6; n++) {
    rows.forEach((row, i) => hop(row[(n + i) % row.length], false))
    await nap(74 + n * 13)
  }
  for (const { element } of hits) hop(element, true)
  await nap(300)
  return () => {
    storm.wind = 0
    move(dark, [{ opacity: 0.55 }, { opacity: 0 }], 500, { fill: 'forwards', easing: 'steps(8)' }).onfinish = () => drop(dark)
  }
}

const [LEAD, HOLD, OUT] = [110, 250, 260]
/** It comes down beside the lanes, reaches the line between the two sides, and forks: a branch to every card that is struck. */
function lightning(hits: Hit[]) {
  const ends = hits.map(({ element }) => onCanvas(middle(element)))
  const { left, width } = fieldBox()
  const half = find('.middle-line')
  const line = half ? onCanvas(middle(half))[1] : ends[0][1]
  const gap = (hits[0].element.offsetWidth * 1.3) / pixel()
  const across = ends.reduce((sum, [x]) => sum + x, 0) / ends.length
  const way = across * pixel() > left + width / 2 ? 1 : -1
  const fork: Spot = ends.length > 1
    ? [(ends[0][0] + ends[1][0]) / 2 + (Math.abs(ends[0][0] - ends[1][0]) < 4 ? gap * 0.5 * way : 0), line]
    : [ends[0][0] + gap * 0.45 * way, (ends[0][1] + line) / 2]
  const sky: Spot = [fork[0] + way * gap * (0.5 + Math.random() * 0.5), -4]
  const twigs = (path: Path, n: number): Path[] =>
    Array.from({ length: n }, () => {
      const [x, y] = path[1 + Math.floor(Math.random() * Math.max(1, path.length - 2))]
      const [angle, far] = [Math.random() * Math.PI * 2, 8 + Math.random() * 16]
      return jagged([x, y], [x + Math.cos(angle) * far, y + Math.sin(angle) * far], 4)
    })
  const make = () => {
    const trunk = jagged(sky, fork, 9)
    const branches = ends.map((end) => jagged(fork, end, 6))
    return { trunk, branches, twigs: [...twigs(trunk, 5), ...branches.flatMap((branch) => twigs(branch, 2))] }
  }
  let now = make()
  let last = 0
  const whole = LEAD + HOLD + OUT
  shot(whole, (cx, k) => {
    const ms = k * whole
    if (ms < LEAD) {
      const grown = ms / LEAD
      drawBolt(cx, now.trunk, 0, 0.6, Math.min(1, grown * 1.6))
      if (grown > 0.6) for (const branch of now.branches) drawBolt(cx, branch, 0, 0.6, (grown - 0.6) / 0.4)
      return
    }
    const step = Math.floor((ms - LEAD) / 62)
    if (step !== last && ms < LEAD + HOLD) [last, now] = [step, make()]
    const left = ms < LEAD + HOLD ? 1 : 1 - (ms - LEAD - HOLD) / OUT
    cx.globalAlpha = left > 0.66 ? 1 : left > 0.33 ? 0.7 : 0.4
    for (const twig of now.twigs) drawBolt(cx, twig, 0, 0.6)
    drawBolt(cx, now.trunk, left * 4, 1.5)
    for (const branch of now.branches) drawBolt(cx, branch, left * 3, 1.3)
    cx.globalAlpha = 1
  })
}

/** Every kind of weather puts the table as it now stands itself, by calling `land`. */
type Show = (t: Telling, hits: Hit[], land: () => void, entry: Weather) => Promise<void>

const storms: Show = async (t, hits, land) => {
  const calm = await aim(t, hits)
  lightning(hits)
  await nap(LEAD)
  sound.thunder()
  sound.boom(1)
  shake(9)
  light('#dfe8ff', 0.5, 300)
  calm()
  const wide = hits[0].element.offsetWidth
  hits.forEach(({ element, seat }, i) => {
    const at = middle(element)
    const way = t.sideOf(seat) === 'you' ? 1 : -1
    ring(at, '#ffffff', 66, 4)
    later(70, () => ring(at, '#7f9cff', 110, 3))
    burst(at, { n: 54, colors: ['#ffffff', '#cfdcff', '#6f8cff', '#ffe27a'], speed: 5, up: 0.8, life: 40, size: 3, spread: wide * 0.3 })
    burst(at, { n: 20, colors: ['#3a3f52', '#23283a'], speed: 3, up: 1, g: 0.2, life: 44, size: 4, spread: wide * 0.5 })
    dress(element, { 'z-index': '20' })
    move(
      element,
      [
        { filter: 'brightness(9) saturate(0)', transform: 'scale(.92)' },
        { filter: 'brightness(9) saturate(0)', transform: 'scale(.92)', offset: 0.12 },
        { filter: 'brightness(2.6)', transform: `translateY(${way * wide * 0.16}px) rotate(${(i ? -1 : 1) * 7}deg) scale(1.12)`, offset: 0.32 },
        { filter: 'brightness(1.4)', transform: `translateY(${-way * wide * 0.03}px) rotate(${i ? 2 : -2}deg) scale(.97)`, offset: 0.68 },
        { filter: 'none', transform: 'none' },
      ],
      620,
      { easing: 'ease-out' },
    )
  })
  for (const element of stage.element!.querySelectorAll('.lane')) {
    if (!hits.some((hit) => hit.element === element)) move(element, [{ translate: '0 0' }, { translate: `0 ${-1.3 * stage.u}px`, offset: 0.3 }, { translate: '0 0' }], 320, { easing: 'ease-out' })
  }
  await nap(HOLD + 160)
  land()
  hits.forEach(tellChange)
  await nap(640)
}

const EMBERS = ['#fff6d8', '#ffb02e', '#ff5a1c', '#8a1a06']
const fire: Show = async (t, hits, land) => {
  const [burnt, lit] = [hits.filter(({ attack, defense }) => attack || defense), hits.filter(({ attack, defense }) => !attack && !defense)]
  const after = lit.map(({ seat, lane }) => ({ seat, lane, held: t.to.players[seat].lanes[lane] }))
  land()
  // Those that catch fire only now do so one after another.
  for (const { seat, lane, held } of after) if (held) t.lane(seat, lane, { ...held, burning: false })
  if (burnt.length > 0) {
    sound.whoosh()
    for (const hit of burnt) {
      puffOf(hit.element, ['#ffb02e', '#ff5a1c', '#fff6d8'], 16, { up: 2 })
      tellChange(hit)
    }
    await nap(620)
  }
  for (const [i, { seat, lane, held }] of after.entries()) {
    t.lane(seat, lane, held)
    sound.flare()
    sound.whoosh()
    puffOf(lit[i].element, EMBERS, 46, { speed: 3.6, up: 2.2 })
    kick(lit[i].element, 1.12, 260)
    await nap(150)
  }
  if (lit.length > 0) await nap(420)
}

const ice: Show = async (t, hits, land) => {
  sound.gust()
  for (const { seat, lane, element } of hits) {
    const far = 0.4 * stage.u
    move(element, [{ translate: '0 0' }, { translate: `${far}px 0` }, { translate: `${-far}px 0` }, { translate: '0 0' }], 90, { iterations: 3 })
    await nap(230)
    const held = t.to.players[seat].lanes[lane]
    if (held) t.lane(seat, lane, held)
    sound.clack(8)
    sound.star(6, 8)
    ring(middle(element), '#c8f0ff', 58, 4)
    puffOf(element, ['#ffffff', '#a4e2fb', '#4aa4ec'], 40, { speed: 3 })
    kick(element, 1.1, 240)
    await nap(160)
  }
  land()
  await nap(260)
}

const nothingness: Show = async (_, hits, land) => {
  sound.omen()
  for (const { element } of hits) {
    move(
      element,
      [
        { filter: 'none', transform: 'none' },
        { filter: 'invert(1) hue-rotate(90deg)', transform: 'skewX(9deg) scale(.95,1.05)', offset: 0.3 },
        { filter: 'hue-rotate(200deg) saturate(2)', transform: 'skewX(-7deg) scale(1.05,.97)', offset: 0.6 },
        { filter: 'none', transform: 'none' },
      ],
      330,
      { easing: 'steps(6)' },
    )
    puffOf(element, ['#b480f0', '#5a2ca0', '#ffffff'], 12, { g: -0.02 })
  }
  await nap(230)
  land()
  await nap(300)
}

/** A card is blown out of its lane into the hand, and one from the hand lands in its place. */
const wind: Show = async (t, hits, land, { changed = [] }) => {
  sound.gust()
  sound.wind()
  blow()
  await nap(320)
  await Promise.all(
    hits.map(async ({ seat, lane, element }) => {
      const side = t.sideOf(seat)
      const mine = t.isMine(seat)
      const was = changed.find((one) => one.seat === seat && one.lane === lane)?.from ?? null
      const from = mine ? handPose(t) : theirHand(side)
      const box = element.getBoundingClientRect()
      if (level()) {
        const hand = mine ? null : (theirCards(side).at(-1) ?? portraitOf(side))
        const [x, y] = hand ? middle(hand) : [window.innerWidth / 2, window.innerHeight - box.width * 0.4]
        const face = (mine || t.scene().players[seat].lanes[lane]?.card ? pictureOf(was, side) : pictureOf(null, side)).cloneNode() as HTMLElement
        const flying = hold(face)
        flying.className = 'blown-card'
        flying.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
        dress(cardIn(element), { visibility: 'hidden' })
        const [dx, dy] = [x - box.left - box.width / 2, y - box.top - box.height / 2]
        move(
          flying,
          [
            { transform: 'none' },
            { transform: `translate(${-box.width * 0.1}px,${-box.height * 0.14}px) rotate(-14deg) scale(.7,1.06)`, offset: 0.2 },
            { transform: `translate(${dx * 0.4}px,${dy * 0.3 - box.height * 0.4}px) rotate(200deg) scale(-.8,.9)`, offset: 0.6 },
            { transform: `translate(${dx}px,${dy}px) rotate(380deg) scale(.6)` },
          ],
          620,
          { easing: 'ease-in' },
        ).onfinish = () => drop(flying)
        await nap(420)
      }
      land()
      settle(element)
      await putDown(laneOf(side, lane), from, sideColor(side))
      if (mine) await entrance(t, [lane])
    }),
  )
}

const SHOWS: Record<string, Show> = { storm: storms, fiery: fire, icy: ice, void: nothingness, windy: wind }
/** What the Battlefield does as a turn begins. */
export async function weather(t: Telling, entry: Weather) {
  t.change({ say: '', actions: [], pending: null })
  t.show(t.outcome())
  const hits = entry.struck.map((one): Hit => ({ ...one, element: laneOf(t.sideOf(one.seat), one.lane) }))
  const land = () => {
    t.done(entry)
    t.show(t.outcome())
  }
  if (!level()) {
    sound.magic()
    t.change({ say: itemText(entry.item).name })
    land()
    hits.forEach(tellChange)
    return nap(900)
  }
  const show = SHOWS[entry.item]
  if (show) return show(t, hits, land, entry)
  for (const { element } of hits) kick(element, 1.12, 240)
  land()
  hits.forEach(tellChange)
  await nap(640)
}

const SMOKE = ['#5a525e', '#7e7480', '#a89cac', '#2e2833']
/** The cards of one side change places in the smoke. Yours go where they really go. Of theirs nobody can tell. */
export async function smokeSwap(t: Telling, entry: Extract<LogEntry, { type: 'shuffled' }>) {
  const { seat } = entry
  const side = t.sideOf(seat)
  t.change({ say: '', actions: [], pending: null })
  t.show(t.outcome())
  const before = t.scene().players[seat].lanes
  const lanes = before.flatMap((held, lane) => (held ? [lane] : []))
  const after = t.to.players[seat].lanes
  const elements = lanes.map((lane) => laneOf(side, lane))
  sound.puff(4)
  sound.riffle(0)
  if (level() && lanes.length > 1) {
    const free = new Set(lanes)
    /** Where each of them goes. */
    const ends = lanes.map((lane) => {
      const card = before[lane]!.card
      const end = card && [...free].find((to) => JSON.stringify(after[to]?.card) === JSON.stringify(card))
      if (end === null || end === undefined) return null
      free.delete(end)
      return end
    })
    const rest = [...free]
    const turned = [...rest.slice(1), ...rest.slice(0, 1)]
    const xs = new Map(lanes.map((lane, i) => [lane, middle(elements[i])[0]]))
    elements.forEach((element, i) => {
      const far = xs.get(ends[i] ?? turned.shift()!)! - xs.get(lanes[i])!
      puffOf(element, SMOKE, 34, { speed: 1.6, up: 0.8, g: -0.02, life: 56, size: 5 })
      dress(element, { 'z-index': '9' })
      move(
        element,
        [
          { transform: 'none', filter: 'none' },
          { transform: `translate(${far * 0.5}px,${[-16, 12, -9, 14, -12][i % 5]}%) scale(.84)`, filter: 'brightness(.45) grayscale(1)', offset: 0.5 },
          { transform: `translate(${far}px,0)`, filter: 'none' },
        ],
        430,
        { easing: 'ease-in-out', fill: 'forwards' },
      )
    })
    await nap(430)
  }
  t.done(entry)
  t.show(t.outcome())
  for (const element of elements) settle(element)
  await nap(level() ? 120 : 500)
}

/** On a Holy field the first cards turn face up. `open` puts them on the table that way. */
export async function rise(t: Telling, open: () => void) {
  const sides = [0, 1].flatMap((seat) => (t.to.players[seat].ground && !t.isMine(seat) ? [seat] : []))
  const cards = sides.flatMap((seat) => t.to.players[seat].lanes.flatMap((held, lane) => (held?.card ? [laneOf(t.sideOf(seat), lane)] : [])))
  if (cards.length === 0) return open()
  sound.magic()
  sound.star(5, 9)
  open()
  cards.forEach((element, i) => {
    dress(cardIn(element), { visibility: 'hidden' })
    later(i * 120, () => {
      settle(element)
      flip(element, true)
      ring(middle(element), '#ffe9a8', 60, 3)
      puffOf(element, ['#fff6d8', '#ffd35a', '#bd9a4c'], 26)
    })
  })
  await nap(300 + cards.length * 120)
}

/** Aroma finds the rival card with the most defense, and marks it. Nobody waits for it. */
export function sniff(from: HTMLElement | null, to: HTMLElement | null, isNew: boolean) {
  if (!from || !to || !level()) return
  const [start, end] = [middle(from), middle(to)]
  for (let i = 0; i < 9; i++) later(i * 45, () => comet(start, end, i % 2 ? '#c04ae0' : '#7a2a9a', 420))
  later(420, () => {
    sound.click(0.5)
    ring(end, '#c04ae0', isNew ? 56 : 34, 3)
    puffOf(to, ['#c04ae0', '#7a2a9a', '#e6b0ff'], isNew ? 30 : 12, { speed: 1.8, g: -0.02, life: 46 })
    kick(to, 1.06, 220)
  })
}
