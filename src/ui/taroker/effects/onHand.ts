import { isJoker, type Suit } from '../../../engine/cards'
import type { HandScore } from '../../../games/taroker/scoring'
import type { TarotId } from '../../../games/taroker/state'
import { canvasSize, fitCanvas } from '../../feel/canvas'
import { float, kick, shake } from '../../feel/moves'
import { burst, ring, shot, spark, WHITE } from '../../feel/particles'
import { begin, dress, drop, frames, isSkipping, later, mix, move, nap, prop, undress } from '../../feel/run'
import { behind, comet, dot, fadeOut, halo, noise, onCanvas, picture, pictureSize, pictureSource, within } from '../../feel/shapes'
import { changed, HELLFIRE, onCards, pick, playNotes, smoke, spanOf, type ChangedCards } from '../../feel/onCards'
import { RAGGED } from '../../feel/sky'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { themeOf } from '../../../games/taroker/themes'
import { themeShow } from './themeShow'

/*
 * What each Tarot that goes on a hand looks like. The same animation plays in the middle of the screen, when the
 * Tarot is played along with a hand, and on the table, when it is put on one that is already there. The numbers all
 * come from the rules.
 */

/** A hand that a Tarot is changing. */
export interface ChangedHand extends ChangedCards {
  suits: (Suit | null)[]
  /** What the hand as a whole gains or loses. */
  hand: number
  /** The Tarot itself, once it lies beside the hand. */
  tarot: HTMLElement | null
  /** The cards that lie under this Tarot. */
  burned: HTMLElement[]
  /** Rolls the hand's number to its new one. It is only rolled once. */
  count: (ms?: number) => Promise<void>
}
type Effect = (hand: ChangedHand) => Promise<void>

export const suitsOf = (hand: HandScore) => hand.cards.map(({ card }) => (isJoker(card) ? null : card.suit))
/** A hand's number rolls from one to another. */
export async function countTo(score: HTMLElement, from: number, to: number, ms = 210) {
  const text = score.firstChild
  if (!text || from === to) return nap(60)
  for (let i = 1; i <= 6; i++) {
    text.nodeValue = `${Math.round(from + ((to - from) * i) / 6)}`
    sound.tick(to < from ? 6 - i : i + 4)
    await nap(ms / 6)
  }
}

const EFFECTS: Partial<Record<TarotId, Effect>> = {
  ...onCards,

  // Rays of light come down on the Swords.
  async hierophant(hand) {
    sound.choir()
    for (const { card } of changed(hand)) {
      shot(760, (cx, k) => {
        const { x, y: bottom, w } = within(card, 0.5, 1)
        const open = Math.min(1, k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1)
        for (const [wide, bright, color] of [[1.1, 0.16, '#fed6a6'], [0.72, 0.24, '#ffe9c4'], [0.34, 0.4, '#fff8e4']] as const) {
          cx.globalAlpha = bright * (open > 0.5 ? 1 : 0.5)
          cx.fillStyle = color
          const width = Math.round(w * wide * open)
          cx.fillRect(Math.round(x - width / 2), 0, width, Math.round(bottom))
        }
        cx.globalAlpha = 1
        for (let n = 0; n < 7; n++) dot(cx, x + Math.sin(n * 3.1) * w * 0.45, bottom * ((n * 0.19 + k * 0.8) % 1), 2, '#fff8e4')
      })
      later(240, () => burst(middle(card), { n: 10, colors: ['#fff8e4', '#f47e1a'], speed: 1.6, up: 0.6, life: 24 }))
    }
    await nap(480)
  },

  // Comets land on the Wands.
  async star(hand) {
    const { u } = stage
    for (const { card } of changed(hand)) {
      const [x, y] = middle(card)
      sound.comet()
      comet([x + 34 * u, y - 52 * u], [x, y], '#feb212', 250)
      later(250, () => {
        burst([x, y], { n: 16, colors: ['#feb212', '#fff6d8', '#7ee06a'], speed: 2.4, up: 0.8, life: 28 })
        ring([x, y], '#feb212', 24)
      })
      await nap(120)
    }
    await nap(180)
  },

  // Light from The World, which is what changes these cards wherever they lie.
  async world(hand) {
    sound.world(true)
    for (const { card } of changed(hand)) {
      ring(middle(card), '#ee9c07', 30)
      burst(middle(card), { n: 14, colors: ['#8d19ee', '#ee9c07', WHITE], speed: 2, up: 0.6, life: 28 })
    }
    await nap(180)
  },

  // Far off over the other side of the table the moon comes up. Its light falls across to the hand, which goes colder for each suit in it.
  async moon({ cards, suits, hand, count }) {
    const { width, height } = (fitCanvas(), canvasSize())
    const box = spanOf(cards)
    const [toX, toY] = onCanvas([box.x, box.y])
    const [w, h] = onCanvas([box.width, box.height])
    const size = Math.max(1, Math.round((Math.min(width, height * 1.4) * 0.17) / 77))
    const radius = 38 * size
    const [x, y] = clearSky(toX, radius)
    const inHand = [...new Set(suits.filter((suit) => suit !== null))]
    let step = 0
    let glow = 0
    let isOver = false
    const night = prop('night')
    move(night, [{ opacity: 0 }, { opacity: 1 }], 420, { easing: 'steps(7)' })
    const end = behind((cx, seconds) => {
      const risen = Math.min(1, seconds / 0.55)
      const now = y + (1 - risen) ** 2 * radius * 1.4
      glow += ((0.42 + (step / Math.max(1, inHand.length)) * 0.58) * (isOver ? 0 : 1) - glow) * 0.12
      const pulse = 1 + 0.03 * Math.sin(seconds * 4)
      halo(cx, x, now, radius * (5 + 1.6 * glow) * pulse, '#6f8ff0', 0.5 * glow + 0.05)
      halo(cx, x, now, radius * 2.5 * pulse, '#fbdcae', 0.5 * glow + 0.05)
      // Moonlight: a wide shaft from the moon to the hand.
      const long = Math.hypot(toX - x, toY - now)
      const [ux, uy] = [(toX - x) / long, (toY - now) / long]
      const reach = Math.min(1, Math.max(0, (seconds - 0.35) / 0.4))
      const wide = Math.max(w, h) * 0.62
      cx.globalAlpha = 0.34
      for (let d = radius * 0.7; d < long * reach; d += 2) {
        const half = mix(radius * 0.55, wide, d / long)
        const bright = (0.3 + 0.2 * Math.sin(seconds * 3 - (d / long) * 7)) * glow * 3.4
        for (let side = -half; side <= half; side += 2) {
          const near = 1 - Math.abs(side) / half
          const [px, py] = [Math.round((x + ux * d - uy * side) / 2), Math.round((now + uy * d + ux * side) / 2)]
          if (near * bright <= RAGGED[(px & 3) + ((py & 3) << 2)]) continue
          cx.fillStyle = near > 0.55 ? '#dfe8ff' : '#8fa9ff'
          cx.fillRect(px * 2, py * 2, 2, 2)
        }
      }
      halo(cx, toX, toY, wide * 1.35, '#8fa9ff', 0.5 * glow * reach)
      for (let i = 0; i < 18; i++) {
        const far = radius * (1.5 + ((i * 0.37) % 1) * 2.6)
        if (Math.sin(seconds * 5 + i * 2) > -0.3) dot(cx, x + Math.cos(i * 2.4) * far, now + Math.sin(i * 2.4) * far * 0.8, i % 4 ? 1 : 2, i % 3 ? '#fbdcae' : '#fda000')
      }
      picture(cx, 'moon', x, now, size, Math.min(1, risen * 1.5))
    })
    sound.moon(0)
    await nap(880)
    // Each suit costs the same, unless the hand has nothing left to lose.
    let left = -hand
    for (const suit of inHand) {
      step++
      sound.moon(step)
      const lost = Math.min(left, 2)
      left -= lost
      let isFirst = true
      cards.forEach((card, i) => {
        dress(card, { filter: `brightness(${1 - step * 0.13}) saturate(${1 - step * 0.17}) hue-rotate(${step * 6}deg)` })
        if (suits[i] !== suit) return
        const at = middle(card)
        if (isFirst && lost) float(at, `-${lost}`, 'bad', 0.85)
        isFirst = false
        burst(at, { n: 9, colors: ['#8fa9ff', '#dfe8ff'], speed: 1.3, up: 0.2, mark: suit, life: 30 })
      })
      await nap(280)
    }
    await count()
    await nap(160)
    isOver = true
    begin(fadeOut(night, 300))
    end()
    undress(...cards)
  },

  // The face cards are thrown on, and the whole hand goes up in green and yellow fire.
  async devil({ cards, burned, hand, count }) {
    fitCanvas()
    const { u } = stage
    const all = [...cards, ...burned]
    const box = spanOf(all)
    const [left, bottom] = onCanvas([box.left, box.bottom])
    const [right] = onCanvas([box.right, 0])
    const [, card] = onCanvas([0, box.height])
    const size = card > 70 ? 2 : 1
    const across = Math.ceil((right - left + 10) / size)
    const long = 1750
    sound.blaze()
    shake(1.6)
    shot(long, (cx, k) => {
      const seconds = (k * long) / 1000
      const up = k < 0.76 ? 1 - (1 - Math.min(1, k * 4.2)) ** 2 : Math.max(0, 1 - (k - 0.76) / 0.24)
      const tall = (card * 1.5 * up) / size
      if (tall < 2) return
      for (let i = 0; i < across; i++) {
        const x = i * size
        const edge = Math.min(1, (Math.min(i, across - 1 - i) * size) / 7)
        const tip = tall * edge * (0.52 + 0.75 * smoke(x / 9, seconds * 2.6))
        for (let j = 0; j < Math.min((card * 2) / size, tip); j++) {
          const y = j * size
          const sway = Math.sin(y * 0.11 - seconds * 9 + x * 0.05) * y * 0.07
          const grain = smoke((x + sway) / 5, y / 11 - seconds * 5.5 + 9) * 0.62 + smoke((x + sway) / 2.6 + 40, y / 6 - seconds * 8 + 9) * 0.38
          const heat = 1.12 - (j / tip) * 1.02 + (grain - 0.5) * 1.25
          if (heat < 0.14) continue
          cx.globalAlpha = heat < 0.34 ? 0.8 : 0.93
          cx.fillStyle = HELLFIRE[Math.min(7, Math.max(0, Math.floor(heat * 6)))]
          cx.fillRect(Math.round(left - 5 + x), Math.round(bottom + 2 - y - size), size, size)
        }
      }
      cx.globalAlpha = 1
      if (k < 0.8 && Math.random() < 0.6) {
        spark(mix(left, right, Math.random()), bottom - card * (0.5 + Math.random() * 0.7), (Math.random() - 0.5) * 0.7, -0.8 - Math.random() * 1.3, { g: -0.012, life: 34 + Math.random() * 20, color: pick(HELLFIRE, 2 + Math.floor(Math.random() * 5)) })
      }
    })
    for (const each of all) {
      move(
        each,
        [
          { filter: 'none', translate: '0 0' },
          { filter: 'brightness(1.3) sepia(.6) hue-rotate(-25deg) saturate(2.4)', translate: `0 ${-0.3 * u}px`, offset: 0.3 },
          { filter: 'brightness(.42) sepia(.8) saturate(1.8)', translate: '0 0', offset: 0.75 },
          { filter: burned.includes(each) ? 'brightness(.5) sepia(.6) hue-rotate(-40deg) saturate(2.4)' : 'none', translate: '0 0' },
        ],
        long + 260,
        { easing: 'steps(24)' },
      )
    }
    await nap(620)
    sound.burnt(2)
    if (hand) float([box.x, box.top + box.height * 0.35], `${hand}`, 'bad', 1.35)
    await count(620)
    await nap(520)
    burst([box.x, box.top + box.height * 0.4], { n: 22, colors: ['#3a3440', '#5d5666', '#23400a'], speed: 0.9, up: 1.3, g: -0.02, life: 46, size: 4, spread: box.width })
    await nap(260)
  },

  // A horn sounds. The table tears open under each card, and hands reach up out of the holes and pull the points out.
  async judgement({ cards, tarot, hand, count }) {
    if (tarot) {
      playNotes(middle(tarot), 9)
      move(tarot, [{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '4deg' }, { rotate: '0deg' }], 520)
    }
    sound.horn()
    shake(0.7)
    await nap(640)

    const boxes = cards.map((card) => card.getBoundingClientRect())
    const box = spanOf(cards)
    const wide = box.card
    const [handWide, handHigh] = pictureSize('hand-open')
    const [w, h] = [wide * 1.12, (wide * 1.12 * handHigh) / handWide]
    const cell = w / handWide
    // It lies in the table, so the hand's name and number stay readable in front of it.
    const board = cards[0].closest<HTMLElement>('.hand')
    const layer = prop('grab', board)
    const { left: boardLeft = 0, top: boardTop = 0 } = board?.getBoundingClientRect() ?? {}
    sound.rumble()
    const holes: HTMLElement[] = []
    const hands = boxes.map((card, i) => {
      const side = i % 2
      const next = boxes[i + 1]?.left ?? card.right
      const hole = tear(Math.round(handWide * 1.12), Math.round(handWide * 0.5), i + 1)
      const x = (card.left + Math.min(card.right, next + wide * 0.35)) / 2 - w * 0.56
      const y = card.bottom + wide * (0.54 + side * 0.16)
      hole.canvas.style.cssText = `left:${x - boardLeft}px;top:${y - boardTop}px;width:${hole.canvas.width * cell}px`
      layer.append(hole.canvas)
      holes.push(hole.canvas)
      move(hole.canvas, [{ transform: 'scale(.1,.06)', opacity: 0 }, { transform: 'scale(1,.12)', opacity: 1, offset: 0.45 }, { transform: 'none', opacity: 1 }], 240, { delay: i * 45, fill: 'backwards', easing: 'steps(7)' })
      later(i * 45 + 90, () => burst(middle(hole.canvas), { n: 9, colors: ['#35477f', '#5f74b8', '#05060d'], speed: 1.8, up: 1, life: 24, spread: w * 0.8 }))
      // The hand comes out of the hole: whatever is below its near edge cannot be seen.
      const slot = document.createElement('div')
      const reach = 1000
      const lip = hole.near.map((edge, j) => `${j * cell}px ${reach + edge * cell}px`).reverse()
      const right = hole.canvas.width * cell
      slot.style.cssText = `left:${x - boardLeft}px;top:${y - boardTop - reach}px;width:${right}px;height:${reach + hole.canvas.height * cell}px;clip-path:polygon(-60px 0,${right + 60}px 0,${right + 60}px ${reach + hole.near.at(-1)! * cell}px,${lip.join()},-60px ${reach + hole.near[0] * cell}px)`
      const arm = document.createElement('img')
      arm.src = pictureSource('hand-open')
      arm.alt = ''
      arm.style.cssText = `width:${w}px;left:${right / 2 - w * (side ? 0.6 : 0.4)}px;top:${reach + card.bottom - y - wide * (0.84 - side * 0.09)}px${side ? ';scale:-1 1' : ''}`
      slot.append(arm)
      layer.append(slot)
      move(arm, [{ translate: `0 ${h * 1.2}px` }, { translate: `0 ${-wide * 0.14}px`, offset: 0.8 }, { translate: '0 0' }], 340, { delay: 150 + i * 45, fill: 'backwards', easing: 'steps(9)' })
      return arm
    })
    await nap(480 + cards.length * 45)

    // They close, strain, and drag the points out.
    for (const arm of hands) arm.src = pictureSource('hand-shut')
    sound.grab()
    shake(0.8)
    await nap(90)
    const far = wide * 0.2
    const pulled = [...cards, ...hands].map((each) =>
      move(each, frames((k) => ({ translate: `${(Math.random() - 0.5) * k * wide * 0.05}px ${far * (k < 0.55 ? k * 0.7 : 0.385 + (k - 0.55) * 1.37)}px` }), 16), 470, { fill: 'forwards' }),
    )
    sound.drag()
    await Promise.all([count(470), nap(470)])
    sound.crack(1)
    shake(1.6)
    if (hand) float([box.x, box.top + box.height * 0.35], `${hand}`, 'bad', 1.35)
    burst([box.x, box.bottom], { n: 18, colors: ['#f9aa00', '#fddcc4', '#1c96c0'], speed: 2, up: 0.8, life: 26, spread: box.width })
    for (const arm of hands) move(arm, [{ translate: `0 ${far}px` }, { translate: `0 ${h * 1.2}px` }], 260, { easing: 'steps(7)', fill: 'forwards' })
    holes.forEach((hole, i) => move(hole, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1,.1)', opacity: 1, offset: 0.7 }, { transform: 'scale(.2,.05)', opacity: 0 }], 260, { delay: 190 + i * 20, fill: 'forwards', easing: 'steps(6)' }))
    cards.forEach((card, i) => {
      pulled[i].cancel()
      move(card, [{ translate: `0 ${far}px` }, { translate: `0 ${-far * 0.35}px`, offset: 0.5 }, { translate: '0 0' }], 210)
    })
    await nap(480)
    drop(layer)
  },
}

/** The themed Tarots share the show of their theme. */
const themed = (tarot: TarotId): Effect => async ({ cards }) => {
  const theme = themeOf(tarot)
  const box = spanOf(cards)
  if (!theme) return sound.magic()
  themeShow(theme, [box.x, box.y], Math.min(box.width, box.height * 1.4))
  await nap(520)
}

/** Plays a Tarot's animation on a hand. The number has been counted by the time it is over. */
export async function playOnHand(tarot: TarotId, hand: ChangedHand) {
  const { cards, changes, count } = hand
  if (!isSkipping()) {
    await (EFFECTS[tarot] ?? themed(tarot))(hand)
    // These change the hand as a whole, and count it themselves.
    if (tarot === 'moon' || tarot === 'devil' || tarot === 'judgement') return
  }
  showEach(cards, changes)
  if (changes.some((change) => change < 0)) sound.sag()
  await count()
}
/** Each card that changed jumps and says by how much. */
export function showEach(cards: HTMLElement[], changes: number[]) {
  cards.forEach((card, i) => {
    const change = changes[i]
    if (!change) return
    const { bottom, width } = card.getBoundingClientRect()
    const [x, y] = middle(card)
    kick(card, 1.12)
    float([x, y], change > 0 ? `+${change}` : `${change}`, change > 0 ? 'fx' : 'bad', 0.85)
    if (change < 0) burst([x, bottom], { n: 6, colors: ['#ff6a58', '#7a0b0b'], speed: 1.4, up: 0, life: 20, spread: width })
  })
}

/** A spot for the moon across the table from a hand, where it covers as few played hands as it can. */
function clearSky(handX: number, radius: number): [number, number] {
  const { width } = canvasSize()
  const felt = within(find('.table-top') ?? document.body, 0, 0)
  const side = handX < width / 2 ? 1 : -1
  const taken = [...(stage.element?.querySelectorAll('.hand-cards') ?? [])].map((hand) => within(hand, 0, 0))
  const spots = [0.17, 0.36, 0.6, 0.8].flatMap((down) =>
    [0.36, 0.24].map((across) => {
      const x = Math.max(radius + 3, Math.min(width - radius - 3, width / 2 + side * width * across))
      const y = Math.max(radius + 4, felt.y + felt.h * down)
      const covers = taken.reduce(
        (sum, { x: left, y: top, w, h }) =>
          sum + Math.max(0, Math.min(left + w, x + radius) - Math.max(left, x - radius)) * Math.max(0, Math.min(top + h, y + radius) - Math.max(top, y - radius)),
        0,
      )
      return { x, y, cost: (covers / radius ** 2) * 4 + down - across }
    }),
  )
  const { x, y } = spots.reduce((best, spot) => (spot.cost < best.cost ? spot : best))
  return [x, y]
}

/** A torn hole in the table, seen from above. `near` is where its nearer edge is, along its width. */
function tear(w: number, h: number, seed: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const cx = canvas.getContext('2d')!
  const middleLine = Math.floor(h * 0.5)
  const rough = (i: number) => noise(seed * 0.72 + i * 0.102 + 3)
  const [far, near]: [number[], number[]] = [[], []]
  for (let i = 0; i < w; i++) {
    const wide = Math.sin(Math.PI * Math.min(1, Math.max(0, ((i + 0.5) / w - 0.06) / 0.88))) ** 0.6
    const edge = (n: number) => (wide ? (rough((i >> 1) + n) - 0.5) * 3.4 : 0)
    far.push(Math.round(middleLine - wide * h * 0.36 + edge(0)))
    near.push(Math.round(middleLine + wide * h * 0.36 + edge(60)))
  }
  const fill = (color: string, x: number, y: number, high = 1) => {
    cx.fillStyle = color
    cx.fillRect(x, y, 1, high)
  }
  for (let i = 0; i < w; i++) {
    const [a, b] = [far[i], near[i]]
    if (b - a < 2) {
      fill('#05060d', i, middleLine)
      continue
    }
    fill('#05060d', i, a, b - a)
    fill('#0d1226', i, a, 2)
    fill('#2b3a6e', i, a - 1)
    fill('#5f74b8', i, b)
    fill('#35477f', i, b + 1)
  }
  // Cracks running off it.
  for (const [way, along] of [[-1, 0.2], [1, 0.8], [-1, 0.55], [1, 0.38]]) {
    let x = Math.round(w * along)
    let y = way < 0 ? far[x] - 1 : near[x] + 1
    for (let i = 0; i < h * 0.26; i++) {
      fill('#05060d', x, y)
      y += way
      x += rough(x + i * 7) > 0.5 ? 1 : -1
    }
  }
  return { canvas, near }
}
