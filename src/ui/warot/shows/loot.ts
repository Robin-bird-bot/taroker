import { kick, shake } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { alive, drop, lasting, level, move, nap, prop, skippable, STOPPED } from '../../feel/run'
import { secret, sound } from '../../feel/sound'
import { middle, stage } from '../../feel/stage'
import { flying, gemLook, rarityOf } from '../auction/gems'
import { art } from '../pieces/art'
import '../../feel/loot.css'

/*
 * The gems for your rounds, on the day of an auction: a bag for those you won, a chest for those you lost. Only yours. What
 * the others got stays in their pouches. From design/feel/warot-auction.js.
 */

const SIZES = { computer: { wide: 38, gem: 8.4, lands: 0.92 }, sideways: { wide: 22, gem: 5.6, lands: 0.98 }, upright: { wide: 30, gem: 6.6, lands: 0.92 } }
const KINDS = {
  bag: { name: 'bag', opens: 0.82, dust: 3 },
  chest: { name: 'chest', opens: 0.62, dust: 5 },
}

/** `had`: how many gems you had before, and `color` is that of your pouch. */
export async function loot(paid: { won: number[]; lost: number[] }, had: number, color: string) {
  const boxes = ([['bag', paid.won], ['chest', paid.lost]] as const).filter(([, gems]) => gems.length > 0).map(([kind, gems]) => ({ ...KINDS[kind], gems }))
  if (boxes.length === 0 || !level()) return
  const isOn = alive()
  const layer = prop('loot')
  try {
    // A click jumps to the end of it.
    await skippable(() => show(layer, boxes, had, color, isOn))
  } finally {
    drop(layer)
  }
}

async function show(layer: HTMLElement, boxes: ((typeof KINDS)['bag'] & { gems: number[] })[], had: number, color: string, isOn: () => boolean) {
  const { u, shape } = stage
  const size = SIZES[shape]
  const table = stage.element?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
  const wide = size.wide * (boxes.length > 1 ? 0.78 : 1) * u
  const tall = (wide * 64) / 72
  const center = table.left + table.width / 2
  const floor = table.top + table.height * size.lands
  const gemSize = size.gem * u
  const xOf = (i: number) => center + (i - (boxes.length - 1) / 2) * wide * 1.18
  const hasChest = boxes.some(({ name }) => name === 'chest')

  const dark = prop('loot-dark', layer)
  const purse = prop('loot-purse', layer)
  purse.style.fontSize = `${4 * u}px`
  const count = document.createElement('b')
  count.textContent = String(had)
  purse.append(flying(color), count)
  move(dark, [{ opacity: 0 }, { opacity: 1 }], 220, { easing: 'steps(5)' })
  const all = boxes.map(({ name }, i) => {
    const box = prop('loot-box', layer)
    box.style.cssText = `width:${wide}px;height:${tall}px;left:${xOf(i) - wide / 2}px;top:${floor - tall}px`
    const picture = Object.assign(new Image(), { src: art(`loot/${name}-shut`), className: 'px' })
    box.append(picture)
    return { box, picture }
  })

  // It lands heavily and rocks: something wants out.
  sound.whoosh()
  all.forEach(({ box }, i) =>
    move(box, [{ transform: `translateY(${-floor}px)` }, { transform: 'none', offset: 0.62 }, { transform: 'translateY(3%) scale(1.14, .84)', offset: 0.74 }, { transform: 'translateY(-3%) scale(.95, 1.06)', offset: 0.88 }, { transform: 'none' }], 460, { delay: i * 90, fill: 'backwards', easing: 'steps(18)' }),
  )
  await nap(285)
  sound.thud(hasChest ? 9 : 5)
  shake(hasChest ? 5 : 3)
  all.forEach((_, i) => burst([xOf(i), floor], { n: 26, colors: ['#8d7a6a', '#5a4a42', '#c9a08c'], speed: 2.8, up: 0.5, life: 26, spread: wide * 0.8 }))
  await nap(260)
  for (const way of [-1, 1]) {
    for (const { box } of all) move(box, [{ transform: 'none' }, { transform: `rotate(${way * 4.5}deg) translateY(-3%)`, offset: 0.3 }, { transform: `rotate(${way * -4}deg)`, offset: 0.65 }, { transform: 'none' }], 190, { easing: 'steps(7)' })
    sound.clack(way > 0 ? 3 : 0)
    sound.coin()
    await nap(230)
  }

  // Open: light, and one gem after another in an arc, to a row above it.
  all.forEach(({ box, picture }, i) => {
    const { name, opens } = boxes[i]
    picture.src = art(`loot/${name}-open`)
    const y = floor - tall * opens
    burst([xOf(i), y], { n: 44, colors: ['#ffe88a', '#f2b632', '#fff6d8'], speed: 3.6, up: 1.8, life: 36, spread: wide * 0.5 })
    ring([xOf(i), y], '#ffd35a', 60, 4)
    move(box, [{ transform: 'scale(1.16, .86)' }, { transform: 'scale(.95, 1.08)', offset: 0.5 }, { transform: 'none' }], 260, { easing: 'steps(8)' })
  })
  if (hasChest) sound.slam(0.5)
  else sound.pop(3)
  sound.magic()
  shake(2)
  const gems = boxes.flatMap(({ gems: own, opens }, i) => own.map((gem) => ({ gem, x: xOf(i), y: floor - tall * opens })))
  const step = gemSize * 1.35
  const perRow = Math.min(gems.length, Math.floor((window.innerWidth * 0.86) / step))
  const rows = Math.ceil(gems.length / perRow)
  const isMany = gems.length > 6
  const lying: { element: HTMLElement; x: number; y: number }[] = []
  for (const [i, { gem, x: fromX, y: fromY }] of gems.entries()) {
    const row = Math.floor(i / perRow)
    const inRow = row === rows - 1 ? gems.length - row * perRow : perRow
    const x = center + ((i % perRow) - (inRow - 1) / 2) * step
    const y = floor - tall - gemSize * (shape === 'sideways' ? 0.95 : 1) - (rows - 1 - row) * gemSize * 1.5
    const element = prop('loot-gem', layer)
    element.style.cssText = `width:${gemSize}px;left:${x - gemSize / 2}px;top:${y - gemSize / 2}px;font-size:${2.6 * u}px;color:${gemLook(gem).color}`
    const worth = document.createElement('b')
    worth.textContent = String(gem)
    element.append(flying(gem), worth)
    lying.push({ element, x, y })
    const arc = Array.from({ length: 9 }, (_, z) => {
      const k = z / 8
      return { transform: `translate(${(fromX - x) * (1 - k)}px, ${(fromY - y) * (1 - k) - Math.sin(Math.PI * k) * tall * 0.42}px) scale(${0.35 + 0.65 * Math.min(1, k * 1.2)}) rotate(${(1 - k) * (i % 2 ? 200 : -200)}deg)` }
    })
    move(element, arc, 360, { fill: 'backwards' })
    const rarity = rarityOf(gem)
    setTimeout(() => {
      if (!isOn() || !element.isConnected) return
      sound.coin()
      sound.pick(secret(2 + rarity * 2, 4))
      kick(element, 1.2 + rarity * 0.06, 190)
      burst([x, y], { n: 8 + rarity * 8, colors: [gemLook(gem).color, WHITE], speed: 1.8 + rarity * 0.5, up: 0.8, life: 22 })
      ring([x, y], gemLook(gem).color, 18 + rarity * 12, rarity > 2 ? 3 : 2)
      if (rarity === 3) shake(1.6)
    }, lasting(360))
    await nap(isMany ? 95 : 165)
  }
  await nap(1380)

  // And into your pouch.
  const [toX, toY] = middle(purse.firstElementChild!)
  const gap = isMany ? 35 : 70
  lying.forEach(({ element, x, y }, i) => {
    move(element, [{ transform: 'none' }, { transform: `translate(${(toX - x) * 0.35}px, ${(toY - y) * 0.2 - gemSize}px) scale(1.05)`, offset: 0.4 }, { transform: `translate(${toX - x}px, ${toY - y}px) scale(.4)` }], 330, { delay: i * gap, fill: 'both', easing: 'steps(12)' })
  })
  await nap(330)
  for (const [i, { element }] of lying.entries()) {
    if (!isOn()) throw STOPPED
    drop(element)
    count.textContent = String(had + i + 1)
    kick(purse, 1.2, 110)
    sound.tick(i)
    await nap(gap)
  }
  sound.land(0.7)
  await nap(200)
  move(layer, [{ opacity: 1 }, { opacity: 0 }], 180, { fill: 'forwards', easing: 'steps(5)' })
  await nap(180)
}
