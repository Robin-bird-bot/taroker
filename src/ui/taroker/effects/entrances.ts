import { ritualOf, type RitualId } from '../../../games/taroker/state'
import { LINEN_WRAPS, wrapsOf } from '../../../games/taroker/rituals'
import { pixel } from '../../feel/canvas'
import { shake } from '../../feel/moves'
import { burst, ring, shot, WHITE } from '../../feel/particles'
import { alive, begin, bend, drop, frames, later, level, move, nap, prop, soft } from '../../feel/run'
import { dot, fadeOut, flame, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, stage, type Spot } from '../../feel/stage'
import { ritualCard } from '../words'
import { glowOf, propAt } from './items'
import { inFan } from './table'

/*
 * How each kind of Ritual comes into play. The item leaves its place for a moment, shows what it is, and lies there
 * again. `x` and `y` are the middle of its place and `wide` its size, in screen pixels.
 */
type Entrance = (id: RitualId, spot: Spot, wide: number) => Promise<void>

const STONE = ['#7e8fc0', '#43517f', '#a9b7dd']
/** The ranks a Tome is about. */
const RANKS: Partial<Record<RitualId, string[]>> = {
  75: ['3', '5', '7', '9'], 77: ['2', '4', '6', '8'], 79: ['A', 'K', 'Q'], 80: ['A', 'K', 'Q'], 82: ['9', '10'], 84: ['K'],
  236: ['1'], 238: ['A', '10', 'J'], 239: ['J', 'Q', 'K'], 240: ['3'], 244: ['2', '3', '4'],
}
const itemAt = (id: RitualId, wide: number, x: number, y: number) => propAt(ritualCard(id).art, wide, x, y, 'an-item')
const leave = (element: HTMLElement) => begin(fadeOut(element, 140))

/** The bottle lifts, tips over and is drunk in three gulps. Its colour runs down into your cards. */
const potion: Entrance = async (id, [x, y], wide) => {
  const color = glowOf(id)
  const { u } = stage
  const item = itemAt(id, wide, x, y)
  const up = -wide * 0.55
  move(item, frames((k) => {
    const m = soft(Math.min(1, k * 1.3))
    return { transform: `translate(0,${up * m}px) scale(${1 + 0.45 * m}) rotate(${-128 * soft(Math.max(0, (k - 0.45) / 0.55))}deg)` }
  }), 430, { fill: 'forwards' })
  sound.flick()
  await nap(430)
  const [endX, endY]: Spot = [window.innerWidth / 2, window.innerHeight - 6 * u]
  const [mouthX, mouthY] = [x - wide * 0.35, y + up]
  const drips = level() === 2 ? 7 : 3
  for (let i = 0; i < 3; i++) {
    sound.gulp(i)
    move(item, [{ filter: `grayscale(${i * 0.3}) brightness(1.6)`, scale: 1.08 }, { filter: `grayscale(${(i + 1) * 0.3}) brightness(${1 - 0.07 * i})`, scale: 1 }], 150, { fill: 'forwards' })
    for (let j = 0; j < drips; j++) {
      const toX = endX + (Math.random() - 0.5) * 50 * u
      const byX = (mouthX + toX) / 2 + (Math.random() - 0.5) * 14 * u
      const byY = Math.min(mouthY, endY) - (4 + Math.random() * 9) * u
      const size = j % 3 ? 3 : 5
      later(j * 26, () => shot(480, (cx, k) => {
        for (let q = 0; q < 4; q++) {
          const z = Math.max(0, k - q * 0.03)
          dot(cx, ...onCanvas([bend(mouthX, byX, toX, z), bend(mouthY, byY, endY, z)]), size - q, q ? color : WHITE)
        }
      }))
    }
    await nap(170)
  }
  move(item, [{ transform: `translate(0,${up}px) scale(1.45) rotate(-128deg)` }, { transform: 'none' }], 220, { fill: 'forwards', easing: 'ease-in' })
  await nap(200)
  sound.magic()
  ring([endX, endY], color, 70, 3)
  burst([endX, endY], { n: 46, colors: [color, WHITE], speed: 2.6, up: 1.6, life: 36, spread: 50 * u })
  inFan().forEach((card, i) => move(card, [{ filter: 'brightness(1.9)' }, { filter: 'none' }], 380, { delay: i * 24 }))
  await nap(230)
  drop(item)
}

/** The book rises and falls open, its pages turn, and the ranks it is about lift off the paper. */
const tome: Entrance = async (id, [x, y], wide) => {
  const color = glowOf(id)
  const item = itemAt(id, wide, x, y)
  const up = -wide * 0.5
  const top = y + up
  move(item, [{ transform: 'none' }, { transform: `translate(0,${up}px) scale(1.25)`, offset: 0.65 }, { transform: `translate(0,${up}px) scale(0,1.3)` }], 330, { fill: 'forwards', easing: 'ease-in-out' })
  sound.whoosh()
  await nap(330)
  const book = propAt('rituals/book.png', wide * 1.2, x, top)
  move(book, [{ transform: 'scale(0,1.15)' }, { transform: 'scale(1.08,.96)', offset: 0.7 }, { transform: 'none' }], 220)
  sound.thud(2, 0.6)
  shake(0.8)
  ring([x, top], color, (wide / pixel()) * 0.9, 2)
  const pages = [0, 1, 2, 3].map((i) => {
    const page = prop('book-page')
    page.style.cssText = `width:${wide * 0.5}px;height:${wide * 0.58}px;left:${x}px;top:${top - wide * 0.36}px`
    move(
      page,
      [
        { transform: 'scaleX(1)' },
        { transform: 'scaleX(0) skewY(-16deg)', offset: 0.5, background: '#ffffff' },
        { transform: 'scaleX(-1)', opacity: 1, offset: 0.98 },
        { transform: 'scaleX(-1)', opacity: 0 },
      ],
      240,
      { delay: 60 + i * 95, fill: 'both' },
    )
    later(60 + i * 95, () => sound.page(i))
    return page
  })
  const out = flame(() => burst([x, top - wide * 0.1], { n: 4, colors: [color, WHITE], speed: 1, up: 2, g: -0.02, life: 30, spread: wide }))
  await nap(320)
  const ranks = RANKS[id] ?? ['?']
  const lifted = ranks.map((text, i) => {
    const rank = prop('lifted-rank')
    rank.textContent = text
    rank.style.cssText = `left:${x + (i - (ranks.length - 1) / 2) * wide * 0.62}px;top:${top}px;font-size:${wide * 0.72}px;color:${color}`
    move(
      rank,
      [
        { transform: 'translate(-50%,-30%) scale(.3)', opacity: 0 },
        { transform: 'translate(-50%,-105%) scale(1)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%,-115%) scale(1)', opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-170%) scale(1.2)', opacity: 0 },
      ],
      760,
      { fill: 'both' },
    ).onfinish = () => drop(rank)
    return rank
  })
  sound.glow()
  await nap(560)
  out()
  drop(...pages)
  move(book, [{ transform: 'none' }, { transform: 'scale(0,1.1)' }], 120, { fill: 'forwards' })
  await nap(120)
  sound.thud(0, 0.7)
  drop(book)
  move(item, [{ transform: `translate(0,${up}px) scale(0,1.3)` }, { transform: `translate(0,${up}px) scale(1.2)`, offset: 0.45 }, { transform: 'none' }], 260, { fill: 'forwards' })
  await nap(240)
  drop(item, ...lifted)
}

/** It falls out of the dark, slams down and cracks the stone. */
const relic: Entrance = async (id, [x, y], wide) => {
  const color = glowOf(id)
  const item = itemAt(id, wide, x, y)
  sound.swing(0.9)
  move(item, [{ transform: `translate(0,${-window.innerHeight * 0.8}px) scale(2.3) rotate(-10deg)` }, { transform: 'scale(1.7)' }], 300, { easing: 'cubic-bezier(.7,0,1,.6)', fill: 'forwards' })
  await nap(295)
  sound.stone()
  shake(5)
  move(item, [{ transform: 'scale(1.95,1.4)' }, { transform: 'scale(1.55,1.8)', offset: 0.4 }, { transform: 'scale(1.7)' }], 190, { fill: 'forwards' })
  const floor: Spot = [x, y + wide * 0.6]
  burst(floor, { n: 46, colors: STONE, speed: 4, up: 0.7, life: 36, size: 3, spread: wide })
  burst(floor, { n: 20, colors: [color, '#ffdca0'], speed: 2.4, up: 1.6, life: 40, spread: wide })
  ring(floor, '#a9b7dd', (wide / pixel()) * 1.3, 3)
  const stone = find('.altar-stone')
  if (stone) move(stone, [{ translate: '0 0' }, { translate: `0 ${0.9 * stage.u}px` }, { translate: '0 0' }], 170)
  // Cracks run out from under it.
  const [startX, startY] = onCanvas(floor)
  shot(620, (cx, k) => {
    for (let j = 0; j < 6; j++) {
      const way = j * 1.05 + 0.4
      let [px, py] = [startX, startY]
      for (let i = 0; i < Math.min(14, k * 44); i++) {
        const angle = way + Math.sin(i * 2.3 + j) * 0.7
        px += Math.cos(angle) * 2.4
        py += Math.sin(angle) * 0.9
        dot(cx, px, py, k > 0.75 ? 1 : 2, i % 4 ? '#0a0b16' : '#ffdca0')
      }
    }
  })
  await nap(330)
  move(item, [{ transform: 'scale(1.7)' }, { transform: 'none' }], 190, { fill: 'forwards', easing: 'ease-in' })
  await nap(190)
  sound.land(0.8)
  drop(item)
}

/** A colour at half its brightness. */
const darker = (color: string) => `#${[1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) / 2).toString(16).padStart(2, '0')).join('')}`

/** Hot wax drips and pools, and a brass stamp leaves the seal in it. */
const bounty: Entrance = async (id, [x, y], wide) => {
  const color = glowOf(id)
  const edge = darker(color)
  const [startX, startY] = onCanvas([x, y])
  const radius = (wide / pixel()) * 0.44
  let isWax = true
  let pool = 0
  shot(1000, (cx) => {
    if (!isWax || !pool) return
    for (let down = -radius * 1.3; down < radius * 1.3; down += 2) {
      for (let across = -radius * 1.3; across < radius * 1.3; across += 2) {
        const angle = Math.atan2(down, across)
        const far = Math.hypot(across, down) / (radius * pool * (1 + 0.09 * Math.sin(3 * angle + id) + 0.06 * Math.sin(5 * angle + id * 2)))
        if (far >= 1) continue
        const shines = far > 0.6 && far < 0.76 && angle > -2.7 && angle < -1.7
        dot(cx, startX + across, startY + down, 2, far > 0.86 ? edge : shines ? '#fbe6d0' : color)
      }
    }
  })
  for (let i = 0; i < 4; i++) {
    const aside = (i % 2 ? 1 : -1) * radius * 0.1 * i
    shot(210, (cx, k) => {
      const fallen = k * k
      for (let q = 0; q < 7; q++) dot(cx, startX + aside, startY - (wide / pixel()) * 1.5 * (1 - fallen) - q * 3 * fallen, 8 - q, q === 1 ? '#fbe6d0' : color)
    })
    await nap(120)
    pool = 0.4 + i * 0.2
    sound.gulp(3 - i)
    burst([x + aside * pixel(), y], { n: 7, colors: [color, '#ffb060'], speed: 1.5, up: 1.2, life: 18, spread: wide * 0.2 })
  }
  const size = wide * 1.15
  const stamp = propAt('rituals/stamp.png', size, x, y - size * 0.42)
  sound.swing(0.5)
  move(
    stamp,
    [
      { transform: `translate(0,${-wide * 2.4}px) rotate(-16deg) scale(1.5)`, opacity: 0 },
      { transform: `translate(0,${-wide * 0.9}px) rotate(-7deg) scale(1.3)`, opacity: 1, offset: 0.6 },
      { transform: 'none', opacity: 1 },
    ],
    330,
    { easing: 'cubic-bezier(.6,0,1,.7)', fill: 'forwards' },
  )
  await nap(322)
  isWax = false
  const item = itemAt(id, wide, x, y)
  stamp.before(item)
  sound.slam(0.7)
  shake(3)
  ring([x, y], color, (wide / pixel()) * 1.1, 3)
  burst([x, y + wide * 0.12], { n: 26, colors: [color, '#ff9a4a', '#ffd9a0'], speed: 2.6, up: 0.7, life: 24, spread: wide * 0.7 })
  move(
    item,
    [
      { transform: 'scale(1.45)', filter: 'brightness(2.3) saturate(1.6)' },
      { transform: 'scale(1.35)', filter: 'brightness(1.8) saturate(1.5)', offset: 0.4 },
      { transform: 'scale(1.35)', filter: 'none' },
    ],
    760,
    { fill: 'forwards' },
  )
  move(stamp, [{ transform: 'scale(1.08,.86)' }, { transform: 'none', offset: 0.35 }, { transform: 'rotate(4deg)', offset: 0.6 }, { transform: 'rotate(-3deg)' }], 240, { fill: 'forwards' })
  await nap(250)
  sound.flick()
  move(
    stamp,
    [
      { transform: 'rotate(-3deg)', opacity: 1 },
      { transform: `translate(${wide * 0.2}px,${-wide * 1.1}px) rotate(12deg)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${wide * 0.3}px,${-wide * 1.5}px) rotate(16deg)`, opacity: 0 },
    ],
    260,
    { fill: 'forwards', easing: 'ease-out' },
  )
  const smoke = flame(() => burst([x, y - wide * 0.2], { n: 2, colors: ['#cbb9a8', '#8f8494'], speed: 0.4, up: 1.5, g: -0.02, life: 30, spread: wide * 0.6 }))
  await nap(430)
  smoke()
  drop(stamp)
  move(item, [{ transform: 'scale(1.35)' }, { transform: 'none' }], 170, { fill: 'forwards', easing: 'ease-in' })
  await nap(170)
  sound.land(0.7)
  drop(item)
}

/** White hot, it burns itself into the stone inside a ring of runes, and cools. */
const sigil: Entrance = async (id, [x, y], wide) => {
  const color = glowOf(id)
  const item = itemAt(id, wide, x, y)
  sound.scorch(0)
  sound.fire()
  move(
    item,
    [
      { transform: 'scale(2.4)', opacity: 0, filter: 'brightness(0) invert(1)' },
      { transform: 'scale(1.6)', opacity: 1, filter: 'brightness(0) invert(1)', offset: 0.3 },
      { transform: 'scale(1.62)', opacity: 1, filter: 'brightness(4) saturate(2)', offset: 0.6 },
      { transform: 'scale(1.6)', opacity: 1, filter: 'brightness(1.5) saturate(1.5)' },
    ],
    760,
    { fill: 'forwards' },
  )
  const out = flame(() => {
    burst([x, y + wide * 0.2], { n: 7, colors: [color, '#ff7f32', '#fff2a8'], speed: 1.1, up: 2.4, g: -0.03, life: 34, size: 4, spread: wide * 1.1 })
    shake(0.7)
  })
  const [cx0, cy0] = onCanvas([x, y + wide * 0.5])
  const radius = (wide / pixel()) * 1.25
  shot(900, (cx, k) => {
    const drawn = Math.min(1, k * 2.2)
    const isCool = k > 0.7
    for (let i = 0; i < 90 * drawn; i++) {
      const angle = (i / 90) * Math.PI * 2 - Math.PI / 2
      const ink = isCool ? (i % 3 ? '#5a1a10' : '#2a1016') : i / 90 > drawn - 0.08 ? '#ffffff' : color
      for (const far of [1, 0.82]) dot(cx, cx0 + Math.cos(angle) * radius * far, cy0 + Math.sin(angle) * radius * 0.34 * far, far === 1 ? 2 : 1, ink)
    }
    for (let i = 0; i < 12 * drawn; i++) {
      const angle = (i / 12) * Math.PI * 2
      dot(cx, cx0 + Math.cos(angle) * radius * 0.91, cy0 + Math.sin(angle) * radius * 0.31, 2, isCool ? '#5a1a10' : '#fff2a8')
    }
  })
  await nap(620)
  out()
  sound.slam(1)
  shake(3)
  ring([x, y], color, (wide / pixel()) * 1.6, 3)
  burst([x, y], { n: 40, colors: [color, WHITE], speed: 3.2, up: 1, life: 34, size: 3 })
  await nap(200)
  move(item, [{ transform: 'scale(1.6)', filter: 'brightness(1.5) saturate(1.5)' }, { transform: 'none', filter: 'none' }], 210, { fill: 'forwards', easing: 'ease-in' })
  await nap(210)
  sound.stone()
  drop(item)
}

/** They wind themselves around the Relic. */
const wraps: Entrance = async (id, [x, y], wide) => {
  const item = itemAt(id, wide, x, y)
  sound.whoosh()
  move(item, frames((k) => ({
    transform: `translate(${Math.cos(k * 12.5) * wide * 0.75 * (1 - k)}px,${(k - 0.5) * wide * 0.6}px) scale(${1.5 - k * 0.6}) rotate(${k * 500}deg)`,
    opacity: k > 0.9 ? (1 - k) * 10 : 1,
  }), 26), 620, { fill: 'forwards' })
  for (let i = 0; i < 4; i++) {
    sound.page(i)
    await nap(150)
  }
  drop(item)
  ring([x, y], '#d8c39a', wide / pixel(), 2)
}
/** It digs three times. */
const shovel: Entrance = async (id, [x, y], wide) => {
  const item = itemAt(id, wide * 1.05, x, y - wide * 0.7)
  for (let i = 0; i < 3; i++) {
    move(
      item,
      [
        { transform: 'rotate(-22deg)' },
        { transform: `translate(${-wide * 0.15}px,${wide * 0.5}px) rotate(6deg)`, offset: 0.45 },
        { transform: `translate(${wide * 0.1}px,${-wide * 0.1}px) rotate(38deg)` },
      ],
      240,
      { fill: 'forwards' },
    )
    await nap(105)
    sound.dig()
    shake(1)
    burst([x, y + wide * 0.4], { n: 22, colors: ['#6b4528', '#8a5c36', '#3a2616'], speed: 3, up: 2.2, life: 34, size: 3, spread: wide * 0.7 })
    await nap(140)
  }
  leave(item)
  await nap(120)
}
/** It unrolls, and a red X marks the place. */
const map: Entrance = async (id, [x, y], wide) => {
  const item = itemAt(id, wide * 1.3, x, y - wide * 0.2)
  sound.page(1)
  move(item, [{ clipPath: 'inset(0 0 82% 0)', transform: 'scale(1.1)' }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }], 320, { fill: 'forwards', easing: 'steps(9)' })
  await nap(340)
  const [px, py] = onCanvas([x + wide * 0.24, y - wide * 0.42])
  shot(520, (cx, k) => {
    for (let i = 0; i < Math.min(9, k * 16); i++) {
      dot(cx, px - 4 + i, py - 4 + i, 2, '#d8261c')
      if (k > 0.4) dot(cx, px + 4 - i, py - 4 + i, 2, '#d8261c')
    }
  })
  sound.tap()
  await nap(420)
  sound.magic()
  leave(item)
  await nap(120)
}

const BY_TYPE = { potion, tome, relic, bounty, sigil }
const SPECIALTIES: Partial<Record<RitualId, Entrance>> = { [LINEN_WRAPS]: wraps, 72: shovel, 73: map }

export interface Entering {
  id: RitualId
  with?: RitualId
  via?: RitualId
  wrapped?: true | RitualId
}
/** Everything about one Ritual, one after another: what found it, itself, what is wrapped around it, what it brings along. */
export async function enter({ id, with: attached, via, wrapped }: Entering, spot: Spot, wide: number, item: { hide: () => void; show: () => void }) {
  if (!level()) {
    sound.magic()
    return nap(120)
  }
  const going = alive()
  const play = (each: RitualId, size: number) => {
    const { type } = ritualCard(each)
    return (type === 'specialty' ? SPECIALTIES[ritualOf(each)]! : BY_TYPE[type])(each, spot, size)
  }
  if (via && ritualCard(via).type === 'specialty') await play(via, wide)
  item.hide()
  try {
    if (ritualCard(id).type !== 'specialty') await play(id, wide)
  } finally {
    if (going()) item.show()
  }
  for (const wrap of wrapsOf({ wrapped })) await play(wrap, wide)
  if (attached) await play(attached, wide * 0.86)
  await nap(90)
}
