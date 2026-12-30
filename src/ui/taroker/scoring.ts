import type { HandId } from '../../games/taroker/hands'
import { stepPoints, type HandScore, type ScoreStep } from '../../games/taroker/scoring'
import { float, kick, ripple, shake, type Pose } from '../feel/moves'
import { burst, rain, ring, WHITE } from '../feel/particles'
import { dress, drop, isSkipping, level, move, nap, prop, skippable, undress } from '../feel/run'
import { sound } from '../feel/sound'
import { find, middle, stage } from '../feel/stage'
import type { TarotId } from '../../games/taroker/state'
import { countTo, playOnHand, showEach, suitsOf } from './effects/onHand'
import { flashSky, skyLight, writeName } from './effects/reveal'
import { skyCard } from './words'

/*
 * A hand being scored. The rules have already worked everything out: this only plays back the steps they give,
 * so a new card that changes scores adds a step there and needs nothing here.
 */

/** How big a fuss a hand makes, from 0 to 5, and its colour. */
const TIER: Record<HandId, number> = {
  'high-card': 0, pair: 0, 'two-pair': 1, 'three-of-a-kind': 1, straight: 1, flush: 2, 'full-house': 2,
  'four-of-a-kind': 3, 'straight-flush': 4, 'royal-flush': 5,
}
const HEAT = [WHITE, '#7fd6c2', '#f2b632', '#ff7f32', '#ff4f9a', '#ff4f9a']
export const tierOf = (hand: HandId) => TIER[hand]
export const heatOf = (hand: HandId) => HEAT[TIER[hand]]
/** How long the finish of each stays up, in milliseconds. */
const FINISH = [260, 380, 820, 1150, 1900, 2900]
export const FX = '#d9a7ff'

/** What the total says after each step. The last one is the hand's score. */
export function runningTotals(steps: ScoreStep[]): number[] {
  let total = 0
  return steps.map((step) => (total += stepPoints(step)))
}

/** One card of the show: its picture, to be copied, where it comes from, and the colour it lands in. */
export interface ShowCard {
  element: HTMLElement
  from: Pose | null
  color: string
  /** Set for a Tarot, which is taller for its width than a playing card. */
  tarot?: TarotId
}
type EffectStep = Extract<ScoreStep, { type: 'effect' }>

const SIZE = {
  computer: { card: 13, most: 86, at: 0.43, name: 6.4, by: 10.4, total: 1.6, text: 1 },
  sideways: { card: 8.6, most: 64, at: 0.45, name: 4.6, by: 7.4, total: 0.8, text: 0.8 },
  upright: { card: 9.4, most: 48, at: 0.43, name: 6, by: 9.6, total: 1.4, text: 0.8 },
}

/** Your hand, scored in the middle of the table. It ends in its place in your column, which `target` finds. */
export const scoreHandShow = (
  hand: HandScore,
  cards: ShowCard[],
  target: () => { cards: HTMLElement[]; score: HTMLElement } | null,
) => skippable(() => perform(hand, cards, target))

async function perform(hand: HandScore, cards: ShowCard[], target: Parameters<typeof scoreHandShow>[2]) {
  const table = stage.element
  if (!table || !level()) {
    sound.coin()
    return nap(120)
  }
  const { u, shape } = stage
  const size = SIZE[shape]
  const tier = TIER[hand.hand]
  const heat = HEAT[tier]
  const columns = find('.columns')
  if (columns) dress(columns, { opacity: '.13' })

  // ---- Where everything goes: the middle of the felt.
  const layer = prop('show', table)
  const box = table.getBoundingClientRect()
  const felt = find('.table-top')!.getBoundingClientRect()
  const [across, down] = [table.offsetWidth / 2, felt.top - box.top + felt.height * size.at]
  const wide = size.card * u
  const high = wide * 1.4
  const gap = cards.length < 2 ? 0 : Math.min(wide * 1.1, (size.most * u - wide) / (cards.length - 1))
  const add = (className: string, top: number) => {
    const element = document.createElement('div')
    element.className = className
    element.style.top = `${top}px`
    layer.append(element)
    return element
  }
  const rays = tier > 2 && level() > 1 ? add('rays', down) : null
  rays?.style.setProperty('--h', heat)
  const name = add('show-name', down - high / 2 - size.name * u)
  name.textContent = hand.name
  name.style.color = heat
  const total = add('show-total', down + high / 2 + size.total * u)
  total.textContent = '0'
  const places = cards.map(({ element, tarot }, i) => {
    const place = add('show-card', down - high / 2)
    // Narrower, so that it is as high as the cards beside it.
    const width = tarot ? wide * 0.8485 : wide
    place.style.cssText += `;left:${across - width / 2 + (i - (cards.length - 1) / 2) * gap}px;width:${width}px;--card-w:${width}px;z-index:${i + 2};opacity:0`
    place.append(element.cloneNode(true))
    return place
  })
  let sum = 0
  const grow = (points: number, by = 1) => {
    sum += points
    total.textContent = `${sum}`
    total.style.fontSize = `calc(${((4.6 + Math.min(Math.max(sum, 0), 90) * 0.07) * size.text).toFixed(3)} * var(--f))`
    kick(total, 1 + 0.16 * by)
  }
  grow(0, 0)

  // ---- The hand's name, and a total of nothing yet
  move(name, [{ transform: 'translateX(-50%) scale(2.1)', opacity: 0 }, { transform: 'translateX(-50%) scale(.94)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) scale(1)' }], 190, { easing: 'steps(6)' })
  sound.land(0.6)
  if (tier > 1) sound.ready(tier)
  await nap(170 + tier * 40)

  // ---- Each card flies up, thuds down, sends out a ripple and adds its points
  const points = hand.steps.flatMap((step) => (step.type === 'card' ? [step.points] : []))
  const FALL = 290
  const slamDown = async (i: number, wait: number) => {
    await nap(wait)
    const place = places[i]
    const { from, color } = cards[i]
    const [x, y] = middle(place)
    const [dx, dy] = from ? [from.x - x, from.y - y] : [0, window.innerHeight * 0.45]
    place.style.opacity = '1'
    sound.flick(0.8)
    move(
      place,
      [
        { transform: `translate(${dx}px,${dy}px) scale(${from ? from.wide / place.offsetWidth : 0.8}) rotate(${from?.lean ?? 0}deg)`, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(0,${-2.6 * u}px) scale(1.6) rotate(${i % 2 ? 3 : -3}deg)`, offset: 0.62, easing: 'cubic-bezier(.7,0,1,.7)' },
        { transform: 'none' },
      ],
      FALL,
    )
    await nap(FALL)
    move(place, [{ transform: 'scale(1.07,.93)' }, { transform: 'none' }], 110)
    ripple(place, color, 1 + i * 0.12 + tier * 0.1, layer)
    shake(0.7 + i * 0.12 + tier * 0.1)
    if (points[i] === undefined) return sound.thud(0, 0.7)
    const { top, bottom, width } = place.getBoundingClientRect()
    sound.thud(i)
    burst([x, bottom], { n: 6 + tier * 2, colors: ['#a29cb0', color], speed: 1.8, up: 0.9, life: 20, spread: width * 0.8 })
    float([x, top + u], `+${points[i]}`)
    grow(points[i], 1 + i * 0.12)
  }
  let when = 0
  await Promise.all(
    cards.map((_, i) => {
      const wait = when
      when += Math.max(150, 270 - i * 30)
      return slamDown(i, wait)
    }),
  )
  await nap(160)

  // ---- What the Constellation and the Tarots change, and the bonus, in the order the rules add them up
  const at = middle(total)
  const constellation = async (step: EffectStep, id: Parameters<typeof skyCard>[0]) => {
    const { hue, name: called } = skyCard(id)
    const light = skyLight(hue)
    flashSky()
    sound.star(4, 8)
    sound.star(6, 8)
    if (!layer.querySelector('.show-by')) {
      const by = add('show-by', down - high / 2 - size.by * u)
      writeName(by, called)
      by.style.color = light
    }
    step.cards.forEach((change, i) => {
      if (!change) return
      burst(middle(places[i]), { n: 10, colors: [light, WHITE], speed: 2, up: 0.5, life: 24 })
      ring(middle(places[i]), light, 22)
    })
    if (step.hand) {
      ring(at, light, 46)
      burst(at, { n: 20, colors: [light, WHITE], speed: 2.6, up: 1 })
    }
    showChanges(step, places, total)
    grow(stepPoints(step), 1.5)
    sound.pop(points.length)
    await nap(420)
  }
  const potion = async (step: EffectStep) => {
    showChanges(step, places, total)
    grow(stepPoints(step), 1.5)
    sound.pop(points.length)
    await nap(420)
  }
  const tarot = async (step: EffectStep, id: TarotId) => {
    const own = cards.findIndex((card) => card.tarot === id)
    const card = places[own] ?? null
    if (card) {
      sound.glow()
      kick(card, 1.28, 300)
      ring(middle(card), FX, 34)
      burst(middle(card), { n: 20, colors: [FX, WHITE], speed: 2.6, up: 1 })
    }
    await nap(170)
    const change = stepPoints(step)
    await playOnHand(id, {
      cards: places.slice(0, hand.cards.length),
      suits: suitsOf(hand),
      changes: step.cards,
      hand: step.hand,
      tarot: card,
      // Strength blows away those that lie before it. The rules have already taken them off.
      others: places.filter((_, i) => cards[i].tarot !== undefined && i < own),
      burned: [],
      count: async (ms) => {
        await countTo(total, sum, sum + change, ms)
        grow(change, 1.5)
      },
    })
    sound.pop(points.length + 1)
    await nap(320)
  }
  const bonus = async (more: number) => {
    await nap(120 + tier * 45)
    const number = add('show-bonus', parseFloat(total.style.top))
    number.textContent = `+${more}`
    number.style.color = heat
    move(number, [{ transform: 'translate(-50%,-260%) scale(3)', opacity: 0 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1 }], 170, { easing: 'cubic-bezier(.6,0,1,.6)' })
    await nap(170)
    number.remove()
    sound.slam(tier)
    shake(1.4 + tier * 0.9)
    ring(at, heat, 50 + tier * 22, 2 + tier * 0.4)
    burst(at, { n: 26 + tier * 18, colors: [heat, WHITE, '#f2b632'], speed: 3 + tier * 0.5, up: 1.6, mark: tier > 2 ? 'any' : null, life: 36 + tier * 5, size: 3 })
    grow(more, 2.4)
    float([total.getBoundingClientRect().right + (shape === 'computer' ? 4 : 3) * u, at[1] + u], `+${more}`, '', 1.4)
  }
  for (const step of hand.steps) {
    if (step.type === 'card') continue
    if (step.type === 'bonus') {
      await bonus(step.points)
      continue
    }
    await nap(100)
    if (step.by.kind === 'constellation') await constellation(step, step.by.id)
    else if (step.by.kind === 'tarot') await tarot(step, step.by.id)
    else await potion(step)
  }

  // ---- The finish grows with the hand
  total.textContent = `${hand.total}`
  total.style.color = heat
  if (tier > 3) for (const word of [total, name]) word.classList.add('hot')
  if (tier > 1) {
    rays?.classList.add('on')
    sound.win(tier)
  } else if (tier) sound.coin()
  else sound.land(0.7)
  if (tier > 3 && !isSkipping()) {
    if (level() > 1) add('flash', 0)
    rain(tier > 4 ? 2300 : 1400, ['#f2b632', '#ff4f9a', '#7fd6c2', WHITE])
  }
  if (tier > 4) {
    for (const side of [0.2, 0.8]) burst([window.innerWidth * side, at[1]], { n: 60, colors: ['#f2b632', '#ff4f9a', '#7fd6c2'], speed: 5, up: 3, mark: 'any', life: 70 })
  }
  await nap(FINISH[tier])

  // ---- It settles into its place on the table
  const end = target()
  if (end && !isSkipping()) {
    sound.whoosh()
    places.forEach((place, i) => {
      if (!end.cards[i]) return
      const [x, y] = middle(place)
      const [toX, toY] = middle(end.cards[i])
      move(place, [{ transform: 'none' }, { transform: `translate(${toX - x}px,${toY - y}px) scale(${end.cards[i].offsetWidth / place.offsetWidth})` }], 200, { easing: 'ease-in', fill: 'forwards' })
    })
    const [x, y] = middle(total)
    const [toX, toY] = middle(end.score)
    move(total, [{ translate: '0 0', scale: 1 }, { translate: `${toX - x}px ${toY - y}px`, scale: 0.45 }], 230, { easing: 'ease-in', fill: 'forwards' })
    name.style.opacity = '0'
    rays?.remove()
    await nap(230)
    sound.land(0.5)
  }
  drop(layer)
  if (columns) undress(columns)
}

const signed = (points: number) => (points > 0 ? `+${points}` : `${points}`)
/** The cards that gained or lost something jump, and say how much. */
function showChanges({ cards, hand }: EffectStep, places: HTMLElement[], total: HTMLElement) {
  showEach(places, cards)
  if (hand) float([total.getBoundingClientRect().right + 3 * stage.u, middle(total)[1]], signed(hand), hand > 0 ? 'fx' : 'bad', 1.2)
}

/** Another player's hand: quieter, in about a second, where it lies on the table. */
export async function quickShow(hand: HandScore, cards: HTMLElement[], label: HTMLElement) {
  if (!level()) {
    sound.land(0.4)
    return nap(250)
  }
  for (const each of [...cards, label]) dress(each, { opacity: '0' })
  for (const [i, card] of cards.entries()) {
    undress(card)
    move(card, [{ translate: `0 ${-3 * stage.u}px`, scale: 1.2 }, { translate: '0 0', scale: 1 }], 120, { easing: 'ease-in' })
    sound.thud(i, 0.28)
    await nap(75)
  }
  await nap(70)
  return nameHand(hand, label)
}
/** The hand's name and score, once its cards lie there. */
export async function nameHand({ hand }: HandScore, label: HTMLElement) {
  const tier = TIER[hand]
  undress(label)
  kick(label, 1.35, 220)
  sound.pop(tier * 2, 0.45)
  const [x, y] = middle(label)
  if (tier > 1) {
    burst([x, y - 4 * stage.u], { n: 10 + tier * 8, colors: [HEAT[tier], WHITE], speed: 2.4 })
    sound.slam(0)
  }
  if (tier > 3) {
    shake(2)
    sound.win(2)
  }
  await nap(160)
}

/** A player's score rolls to its new number. The table only takes the new one over once this is done. */
export async function rollScore(seat: number, from: number, to: number, isYou: boolean) {
  const score = find(`[data-seat="${seat}"] .seat-score`)
  const text = score?.firstChild
  const steps = Math.min(12, Math.abs(to - from))
  if (!score || !text || !level()) return
  for (let i = 1; i <= steps; i++) {
    text.nodeValue = `${Math.round(from + ((to - from) * i) / steps)}`
    if (isYou || i % 2) sound.tick(i)
    await nap(24)
  }
  kick(score, 1.35, 220)
}
