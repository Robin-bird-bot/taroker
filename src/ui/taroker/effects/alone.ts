import { isJoker, SUITS } from '../../../engine/cards'
import { keyOf, type TableCard } from '../../../games/taroker/cards'
import type { TarotId } from '../../../games/taroker/state'
import { aimOff, aimTo } from '../../feel/arrow'
import { canvasSize, fitCanvas, paint, pixel } from '../../feel/canvas'
import { backOfCard, backOfTarot, burnUp, faceOfCard, go, intoFan, ontoPile, takeOut, turnUp, type Loose } from '../../feel/cards'
import { kick, poseOf, popTop, shake } from '../../feel/moves'
import { burst, MARKS, ring, shot, spark, WHITE } from '../../feel/particles'
import { alive, begin, drop, frames, later, level, mix, move, nap, prop, soft, speed } from '../../feel/run'
import { behind, bolt, darken, dot, fadeOut, flame, halo, line, noise, onCanvas, slash } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { TarokerScene } from '../tableData'
import { rankWord } from '../words'
import { BLUES, circleTime, endCircle, magicCircle, startCircle } from './magicCircle'
import { THEIRS, YOURS, type Entry } from './strike'
import { center, drawPlace, fanCard, pile, portrait, rows, seatPlace, shownWide, takeChoice, tarotFace, withPlayer, without, type SetScene } from './table'

/*
 * Tarots that are played by themselves. Yours is lifted out of your hand to the middle of the table. A rival's
 * rises from their portrait, and any card you may not see stays face down. When a Tarot asks you to pick, its first
 * half ends with the cards lying where the table then lets you pick them, and its second half takes them from there.
 */

interface Show {
  scene: TarokerScene
  to: TarokerScene
  set: SetScene
  seat: number
  isYou: boolean
}
interface Lifted extends Show {
  /** The Tarot, in the middle of the table. */
  card: Loose
}
/** The first half. Gives back what the table then shows. */
type Played = (show: Lifted) => Promise<TarokerScene>
/** The second half, once something has been picked. */
type Answered = (show: Show & { entry: Entry<'chose'> }) => Promise<TarokerScene>

const RAINBOW = ['#ff4f9a', '#f2b632', '#7fd6c2', '#6aa7ff', '#b98aff', '#ff7f32', '#7ee06a']
const PINK = ['#ff4f9a', '#ea96ad', WHITE, '#8f1748']
const SUN = ['#fc6313', '#f2b632', '#fff6d8']
const isPhone = () => stage.shape !== 'computer'

/** The Tarot goes, in a puff of its own colours. */
async function leave({ box, at }: Loose, colors: string[]) {
  burst([at.x, at.y], { n: 26, colors, speed: 2.6, up: 0.8, life: 34, spread: at.wide * 0.8 })
  move(box, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.15 }], 170, { easing: 'steps(5)', fill: 'forwards' })
  await nap(175)
  drop(box)
}
/** A small square flies in a curve and leaves sparks behind. */
async function flyMark([x, y]: Spot, [toX, toY]: Spot, color: string) {
  const mark = prop('fly-mark')
  mark.style.cssText = `left:${x}px;top:${y}px;background:${color}`
  const high = -14 * stage.u
  move(mark, frames((k) => {
    const m = soft(k)
    return { transform: `translate(${mix(0, toX - x, m)}px,${2 * m * (1 - m) * high + m * m * (toY - y)}px) rotate(${45 + k * 360}deg)` }
  }), 420, { fill: 'forwards' })
  for (let i = 0; i < 8; i++) {
    burst(middle(mark), { n: 2, colors: [color, WHITE], speed: 0.6, up: 0, life: 18 })
    await nap(50)
  }
  drop(mark)
}
/** Puts cards on the table to be picked from. The table itself shows them from now on. */
function handOver({ scene, to, set }: Show, light: { off: () => void }, cards: Loose[]): TarokerScene {
  const next = { ...scene, pending: to.pending }
  set(next)
  light.off()
  drop(...cards.map(({ box }) => box))
  return next
}
/** The dark behind a show, with a way to end it slowly or at once. */
function night(isThere = false) {
  const lighten = darken(isThere)
  return { light: lighten, off: () => drop(...[...document.querySelectorAll<HTMLElement>('.scene')]) }
}
/** A loose card goes to a player, and is gone. */
async function toSeat(card: Loose, seat: number, delay = 0) {
  const { x, y, wide } = seatPlace(seat)
  await go(card, [x, y], { wide: wide * 0.6, ms: 340, arc: 3, delay })
  kick(portrait(seat), 1.08)
  sound.settle(1)
  drop(card.box)
}
/** Cards a player held, by who held them and how many. */
const lostBy = (from: TarokerScene, to: TarokerScene, except: number) =>
  from.players.flatMap((player, seat) => Array.from({ length: seat === except ? 0 : Math.max(0, player.cardsInHand - to.players[seat].cardsInHand) }, () => seat))
/** Copies of cards in your fan, where they are now. */
const fromFan = (cards: TableCard[]) =>
  cards.flatMap((card) => {
    const element = fanCard(keyOf(card))
    return element ? [{ card, loose: () => takeOut(faceOfCard(card), poseOf(element)) }] : []
  })

/** You are asked for a rank: one card of each comes up out of your hand. */
const askRank: Played = async (show) => {
  const { to, isYou } = show
  if (!isYou || to.pending?.type !== 'rank') return to
  const dark = night()
  const { ranks } = to.pending
  const cards = [...ranks].reverse().flatMap((rank) => to.hand.find((card) => !isJoker(card) && card.rank === rank) ?? [])
  const { wide, at } = rows(cards.length)
  const flying = cards.map((card, i) => {
    const element = fanCard(keyOf(card))
    const loose = takeOut(faceOfCard(card), element ? poseOf(element) : { x: center()[0], y: window.innerHeight, wide })
    void go(loose, at[i], { wide, ms: 300, delay: i * 35, arc: 2 }).catch(() => {})
    return loose
  })
  await nap(330 + cards.length * 35)
  return handOver(show, dark, flying)
}

const PLAYED: Partial<Record<TarotId, Played>> = {
  // A puff of coloured smoke, and a Joker is standing where the Fool was.
  async fool({ card, scene, to, set, seat, isYou }) {
    const { x, y, wide } = card.at
    await nap(120)
    sound.poof()
    shake(1.4)
    for (let i = 0; i < 3; i++) burst([x, y], { n: [90, 80, 60][i], colors: RAINBOW, speed: 0.8 + i * 0.8, up: 0.5, g: -0.016, life: 74 - i * 10, size: [13, 9, 6][i], spread: wide * (1.35 - i * 0.2) })
    burst([x, y], { n: 30, colors: RAINBOW, speed: 4.2, up: 1.2, mark: 'any', life: 48 })
    RAINBOW.slice(0, 3).forEach((color, i) => ring([x, y], color, 34 + i * 20, 2))
    drop(card.box)
    await nap(230)
    const mine = isYou ? to.hand.find((held) => !scene.hand.some((other) => keyOf(other) === keyOf(held))) : undefined
    const joker = takeOut(mine ? faceOfCard(mine) : backOfCard(), { x, y, wide })
    move(joker.box, [{ scale: 0.3, rotate: '-24deg', opacity: 0 }, { scale: 1.16, rotate: '8deg', opacity: 1, offset: 0.6 }, { scale: 1, rotate: '0deg', opacity: 1 }], 420, { easing: 'ease-out' })
    await nap(260)
    sound.joker()
    await nap(420)
    if (!mine) {
      await toSeat(joker, seat)
      return to
    }
    const next = { ...scene, hand: to.hand }
    set(next)
    await intoFan(joker, fanCard(keyOf(mine)), 4)
    return next
  },

  // A scythe sweeps across and leaves one more discard turn behind.
  async death({ card, to, set, seat, isYou }) {
    const { x, y, wide } = card.at
    await nap(160)
    sound.scythe()
    slash('#d9f5e4', '#3f9a4a')
    shake(1.6)
    await nap(170)
    move(
      card.box,
      [
        { clipPath: 'polygon(0 0,100% 0,100% 100%,0 100%)' },
        { clipPath: 'polygon(0 0,100% 0,100% 30%,0 72%)', opacity: 0.9 },
        { clipPath: 'polygon(0 0,100% 0,100% 0,0 0)', opacity: 0 },
      ],
      360,
      { easing: 'steps(7)', fill: 'forwards' },
    )
    burst([x, y], { n: 40, colors: ['#0b0d0a', '#3f9a4a', '#d9f5e4'], speed: 2.8, up: 0.6, life: 42, size: 4, spread: wide })
    await nap(300)
    drop(card.box)
    const goal = isYou ? find('[data-spot="discard"]') : portrait(seat)
    if (goal) await flyMark([x, y], middle(goal), '#7ee06a')
    set(to)
    sound.coin()
    kick(goal, 1.12, 260)
    if (goal) ring(middle(goal), '#7ee06a', 34)
    return to
  },

  // Lightning strikes the draw pile, and two cards are thrown out of it.
  async tower({ card, scene, seat, isYou }) {
    const goal = isYou ? pile('draw') : portrait(seat)
    await nap(160)
    const at = goal ? middle(goal) : center()
    sound.thunder()
    bolt(at)
    shake(5)
    burst(at, { n: 60, colors: ['#fff6d8', '#f2b632', '#fd003e'], speed: 4.2, up: 2, life: 40, size: 3 })
    ring(at, '#fff6d8', 60, 3)
    const { u } = stage
    if (goal) move(goal, [{ translate: '0 0' }, { translate: `${1.2 * u}px ${-1.6 * u}px` }, { translate: `${-u}px 0` }, { translate: '0 0' }], 260)
    await nap(190)
    begin(leave(card, ['#fd003e', '#fff6d8', '#000000']))
    await nap(170)
    // The two cards are drawn like any others.
    return scene
  },

  // The wheel spins and clicks to a stop. The turn is over.
  async 'wheel-of-fortune'({ card, scene }) {
    const dark = night()
    await nap(120)
    begin(leave(card, ['#ed9c06', '#2780f6', WHITE]))
    const [x, y] = center()
    const wide = { computer: 44, sideways: 27, upright: 36 }[stage.shape] * stage.u
    const wheel = prop('fortune')
    wheel.style.cssText = `width:${wide}px;height:${wide}px;left:${x - wide / 2}px;top:${y - wide / 2}px`
    const face = drawWheel()
    const pointer = document.createElement('i')
    wheel.append(face, pointer)
    move(wheel, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 280)
    const long = 1700
    const turned = 1125 + Math.random() * 180
    const slowing = (k: number) => 1 - (1 - k) ** 2.6
    move(face, frames((k) => ({ transform: `rotate(${turned * slowing(k)}deg)` }), 60), long, { fill: 'forwards' })
    // A click each time a line passes the pointer.
    const since = performance.now()
    let heard = 0
    for (let k = 0; k < 1; ) {
      k = Math.min(1, ((performance.now() - since) * speed()) / long)
      const passed = Math.floor((turned * slowing(k)) / 45)
      if (passed !== heard) {
        heard = passed
        sound.click(1 - k)
        pointer.animate([{ rotate: '-22deg' }, { rotate: '0deg' }], 90)
      }
      const before = performance.now()
      await nap(16)
      // Skipped: the wait is over at once.
      if (performance.now() - before < 2) break
    }
    sound.crownlet(4)
    ring([x, y], '#f2b632', (wide / pixel()) * 0.62, 3)
    burst([x, y - wide / 2], { n: 30, colors: ['#f2b632', '#2780f6', WHITE], speed: 3, up: 1, life: 36, size: 3 })
    await nap(360)
    dark.light()
    move(wheel, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.3) rotate(120deg)', opacity: 0 }], 240, { fill: 'forwards' })
    await nap(240)
    drop(wheel)
    return scene
  },

  // Four cards circle a pink fire and lie down to be picked from.
  async magician(show) {
    const { card, to, isYou } = show
    const dark = night()
    const [x, y] = center()
    sound.fire()
    const { wide: shown } = card.at
    const out = flame(() => burst([x, y + shown * 0.53], { n: 6, colors: PINK, speed: 0.9, up: 2.1, g: -0.03, life: 32, size: 7, spread: shown * 0.8 }))
    await nap(160)
    begin(leave(card, PINK))
    const count = isYou && to.pending?.type === 'cards' ? to.pending.cards.length : 4
    const { wide, at } = rows(count)
    const start = isYou ? drawPlace() : seatPlace(show.seat)
    const cards = Array.from({ length: count }, () => takeOut(backOfCard(), start, { x, y, wide }))
    const round = (i: number, k: number) => {
      const angle = (i / count + k) * Math.PI * 2
      return { x: x + Math.cos(angle) * wide * (isPhone() ? 1.7 : 2.1), y: y + Math.sin(angle) * wide * 0.62, near: 0.62 + 0.2 * Math.sin(angle) }
    }
    cards.forEach((each, i) => {
      const { x: toX, y: toY, near } = round(i, 0)
      sound.draw(i)
      void go(each, [toX, toY], { wide: wide * near, ms: 300, delay: i * 60, arc: 6 }).catch(() => {})
    })
    await nap(500)
    sound.swirl()
    cards.forEach((each, i) => {
      const path = (k: number) => {
        const { x: atX, y: atY, near } = round(i, 1.5 * k * (0.6 + 0.4 * k))
        return { transform: `translate(${atX - x}px,${atY - y}px) scale(${near})`, zIndex: `${Math.round(68 + near * 3)}` }
      }
      move(each.box, frames(path, 40), 1050)
      const { x: endX, y: endY, near } = round(i, 1.5)
      each.at = { x: endX, y: endY, wide: wide * near, lean: 0 }
      Object.assign(each.box.style, path(1))
    })
    await nap(1050)
    if (!isYou || to.pending?.type !== 'cards') {
      out()
      dark.light()
      await Promise.all(cards.map((each, i) => toSeat(each, show.seat, i * 40)))
      return to
    }
    const { cards: faces } = to.pending
    await Promise.all(cards.map((each, i) => go(each, at[i], { wide, ms: 240 })))
    for (const [i, each] of cards.entries()) {
      begin(turnUp(each, faceOfCard(faces[i])))
      await nap(75)
    }
    await nap(200)
    out()
    return handOver(show, dark, cards)
  },

  // Her crescent rises, a circle of magic turns around it, and three cards take shape out of the light.
  async 'high-priestess'(show) {
    const { card, to, isYou } = show
    const dark = night()
    await nap(140)
    sound.omen()
    begin(leave(card, ['#1053b2', '#1395e0', '#f5d2ae', '#ffffff']))
    const cards = isYou && to.pending?.type === 'cards' ? to.pending.cards : []
    const { wide, at } = rows(Math.max(1, cards.length), 3)
    startCircle()
    const end = behind((cx) => magicCircle(cx, { ...circleSpot(), wide }, circleTime()))
    await nap(620)
    if (cards.length === 0) {
      await nap(700)
      end()
      endCircle()
      dark.light()
      return to
    }
    const p = pixel()
    const w = wide / p
    const shown = cards.map((each, i) => {
      const loose = takeOut(faceOfCard(each), { x: at[i][0], y: at[i][1], wide })
      loose.box.style.visibility = 'hidden'
      return loose
    })
    // Motes spiral in, and the card is there.
    for (const [i, { box }] of shown.entries()) {
      const [x, y] = onCanvas(at[i])
      shot(430, (cx, k) => {
        for (let n = 0; n < 46; n++) {
          const angle = n * 2.4 + k * 5
          const far = w * 1.25 * (1 - k) ** 1.3 * (0.45 + 0.55 * ((n * 0.37) % 1))
          dot(cx, x + Math.cos(angle) * far, y + Math.sin(angle) * (far + w * 0.28 * k), n % 3 ? 2 : 3, BLUES[n % 3])
        }
      })
      sound.rune(i)
      later(400, () => {
        box.style.visibility = ''
        move(
          box,
          [
            { filter: 'brightness(6) saturate(0)', clipPath: 'inset(50% 0 50% 0)', scale: 1.1 },
            { filter: 'brightness(3) sepia(1) hue-rotate(170deg) saturate(4)', clipPath: 'inset(0)', scale: 1.06, offset: 0.45 },
            { filter: 'none', clipPath: 'inset(0)', scale: 1 },
          ],
          320,
          { easing: 'steps(8)' },
        )
        burst(at[i], { n: 20, colors: BLUES, speed: 2.2, up: 0.6, life: 30, spread: wide * 0.7 })
        ring(at[i], '#7fd0ff', w * 1.1, 2)
      })
      await nap(230)
    }
    await nap(560)
    // The table draws the circle from here on, while you pick.
    const next = handOver(show, dark, shown)
    end(true)
    return next
  },

  justice: async (show) => {
    await nap(120)
    begin(leave(show.card, ['#fedfb6', '#000000', WHITE]))
    return askRank(show)
  },
  sun: async (show) => {
    await nap(120)
    begin(leave(show.card, SUN))
    return askRank(show)
  },

  // One long wave of the angel's water pours in, sweeps under and curls into a whirlpool, and two Tarots take shape in it.
  async temperance({ card, scene, to, set, seat, isYou }) {
    const dark = night()
    await nap(120)
    sound.wave()
    begin(leave(card, ['#fea715', '#e0387e', '#ffd1e6']))
    const [x, y] = center()
    const wide = { computer: 15, sideways: 10, upright: 12.5 }[stage.shape] * stage.u
    const apart = wide * (stage.shape === 'upright' ? 0.72 : 0.78)
    const water = pour([x, y], wide)
    await nap(1330)
    const drawn = isYou ? to.tarots.filter((id) => !scene.tarots.includes(id)) : null
    const count = drawn?.length ?? Math.max(0, to.players[seat].tarotsInHand - scene.players[seat].tarotsInHand + 1)
    const cards = Array.from({ length: Math.min(2, count) }, (_, i) => takeOut(backOfTarot(), { x: x + (count > 1 ? (i ? 1 : -1) * apart : 0), y, wide }))
    // The cards are carried round by the water, growing out of the middle, and come to rest side by side.
    sound.magic()
    cards.forEach(({ box, at }, i) => {
      const side = (i ? 0 : Math.PI) + 5.2
      const far = Math.abs(at.x - x)
      move(
        box,
        frames((k) => {
          const m = soft(k)
          const angle = side - 5.2 * m
          const r = far * Math.min(1, 0.25 + m)
          return {
            opacity: Math.min(1, k * 3.2),
            translate: `${x + Math.cos(angle) * r - at.x}px ${-Math.sin(angle) * r * 0.8}px`,
            rotate: `${-(1 - m) * 420}deg`,
            scale: 0.1 + 0.9 * m,
            filter: `brightness(${(1 + (1 - m) * 1.4).toFixed(2)}) sepia(${(1 - m).toFixed(2)}) hue-rotate(${Math.round(-60 * (1 - m))}deg) saturate(${(1 + 3 * (1 - m)).toFixed(2)})`,
          }
        }, 30),
        820,
        { fill: 'backwards' },
      )
    })
    await nap(640)
    water.drain()
    sound.drain()
    await nap(330)
    cards.forEach((each, i) => {
      burst(middle(each.box), { n: 30, colors: ['#e0387e', '#fea715', '#ffd1e6'], speed: 3, up: 1.4, g: 0.09, life: 40, size: 3, spread: wide * 0.6 })
      if (drawn) begin(turnUp(each, tarotFace(drawn[i])))
    })
    await nap(drawn ? 760 : 200)
    water.end()
    dark.light()
    if (!drawn) {
      await Promise.all(cards.map((each, i) => toSeat(each, seat, i * 90)))
      return to
    }
    const next = { ...scene, tarots: to.tarots }
    set(next)
    await Promise.all(cards.map((each, i) => intoFan(each, fanCard(drawn[i]), 3 + i)))
    return next
  },
}

/** Where the High Priestess's circle turns: around her cards. */
export const circleSpot = () => {
  const [x, y] = rows(1, 3).at[0]
  return { x, y }
}

// ---------- The second halves ----------

const ANSWERED: Partial<Record<TarotId, Answered>> = {
  // One is kept, the others burn.
  async magician({ scene, to, set, seat, isYou, entry }) {
    if (!isYou) {
      const cards = await showBacks(seat, entry.cards + 1)
      await Promise.all(cards.map((card, i) => (i ? burnUp(card, PINK, i) : toSeat(card, seat, 200))))
      return to
    }
    const picks = takeChoice()
    const dark = night(true)
    const kept = to.hand.find((held) => !scene.hand.some((other) => keyOf(other) === keyOf(held)))
    let next: TarokerScene = { ...scene, pending: null }
    set(next)
    dark.light()
    picks.forEach(({ id, card }, i) => id !== (kept && keyOf(kept)) && begin(burnUp(card, PINK, i)))
    await nap(200)
    next = withPlayer({ ...next, hand: to.hand, discards: to.discards }, seat, () => ({ cardsToDraw: to.players[seat].cardsToDraw }))
    set(next)
    popTop(pile('discard'))
    const mine = picks.find(({ id }) => id === (kept && keyOf(kept)))
    if (mine && kept) await intoFan(mine.card, fanCard(keyOf(kept)))
    return next
  },

  // Those crossed out are thrown on the discard pile. The rest go back on the draw pile.
  async 'high-priestess'({ scene, to, set, seat, isYou, entry }) {
    if (!isYou) {
      const cards = await showBacks(seat, entry.cards)
      await Promise.all(cards.map((card, i) => burnUp(card, BLUES, i)))
      return to
    }
    const picks = takeChoice()
    const dark = night(true)
    const { wide } = rows(1, 3)
    const spot = circleSpot()
    const end = behind((cx) => magicCircle(cx, { ...spot, wide }, circleTime()))
    set({ ...scene, pending: null })
    end()
    later(260, endCircle)
    dark.light()
    let thrown = 0
    await Promise.all(
      picks.map(({ card, isOut }, i) => {
        if (isOut) return ontoPile(card, pile('discard'), thrown++)
        begin(turnUp(card, backOfCard()))
        return ontoPile(card, pile('draw'), i, false)
      }),
    )
    return to
  },

  // Those crossed out burn. The rest turn back over and go home.
  async 'hanged-man'({ scene, to, set, seat, isYou, entry }) {
    const owner = entry.at ?? seat
    const colors = ['#9e2004', '#f8bb03', WHITE]
    if (isYou) {
      const picks = takeChoice()
      const dark = night(true)
      set({ ...scene, pending: null })
      dark.light()
      await Promise.all(
        picks.map(({ card, isOut }, i) => {
          if (isOut) return burnUp(card, colors, i)
          begin(turnUp(card, backOfCard()))
          return toSeat(card, owner)
        }),
      )
      return to
    }
    if (owner !== to.you) {
      const cards = await showBacks(owner, entry.cards)
      await Promise.all(cards.map((card, i) => burnUp(card, colors, i)))
      return to
    }
    // They were yours, so you see which ones on your discard pile.
    let next: TarokerScene = scene
    for (const [i, card] of to.discards.slice(scene.discards.length).entries()) {
      const flying = takeOut(faceOfCard(card), drawPlace())
      next = withPlayer(next, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
      set(next)
      await ontoPile(flying, pile('discard'), i)
      next = { ...next, discards: [...next.discards, card] }
      set(next)
      kick(pile('discard'), 1.07, 120)
    }
    return next
  },

  // Scales tip as everyone else's cards of that rank slide over.
  async justice({ scene, to, set, seat, isYou, entry }) {
    const rank = entry.rank!
    const picks = isYou ? takeChoice() : []
    const picked = picks.find(({ id }) => id.startsWith(`${id.split('-')[0]}-${rank}`) && id.split('-')[1].split('@')[0] === rank)
    const dark = night(isYou)
    set({ ...scene, pending: null })
    for (const { card } of picks) if (card !== picked?.card) begin(fadeOut(card.box, 160))
    const wide = { computer: 9, sideways: 6.4, upright: 8 }[stage.shape] * stage.u
    const scales = weigh(wide)
    const asked = said(rankWord(rank, 2))
    const first = picked?.card ?? takeOut(backOfCard(), seatPlace(seat))
    await go(first, scales.pan(-1), { wide, ms: 300 })
    scales.put(first, -1, 0)
    sound.tap()
    scales.lean(-0.16)
    await nap(260)

    const givers = lostBy(scene, to, seat)
    const mine = fromFan(without(scene.hand, to.hand))
    const got = isYou ? to.hand.filter((held) => !scene.hand.some((other) => keyOf(other) === keyOf(held))) : []
    // Yours leave your hand as they fly.
    if (mine.length > 0) set({ ...scene, pending: null, hand: to.hand })
    const apart = Math.min(wide * 0.42, (scales.arm * 0.62) / Math.max(1, givers.length - 1))
    const flying: Loose[] = []
    for (const [n, giver] of givers.entries()) {
      const yours = giver === to.you ? mine.shift() : undefined
      const card = yours ? yours.loose() : takeOut(backOfCard(), { ...seatPlace(giver), wide: wide * 0.6 })
      flying.push(card)
      const aside = (n - (givers.length - 1) / 2) * apart
      sound.whoosh()
      scales.lean(Math.min(0.42, -0.16 + (n + 1) * 0.17))
      const [x, y] = scales.pan(1)
      void go(card, [x + aside, y], { wide, ms: 300, arc: 3 }).then(
        () => {
          scales.put(card, 1, aside)
          sound.tap()
          if (got[n]) begin(turnUp(card, faceOfCard(got[n])))
        },
        () => {},
      )
      await nap(200)
    }
    await nap(givers.length ? 620 : 420)
    if (givers.length === 0) sound.sag()
    scales.stop()
    drop(asked)
    dark.light()
    begin(fadeOut(first.box, 160))
    if (!isYou) {
      await Promise.all(flying.map((card, i) => toSeat(card, seat, i * 60)))
      return to
    }
    const next = { ...to, turn: scene.turn }
    set(next)
    await Promise.all(flying.map((card, i) => (got[i] ? intoFan(card, fanCard(keyOf(got[i])), i) : fadeOut(card.box, 160))))
    return next
  },

  // A flare burns one rank out of every hand.
  async sun({ scene, to, set, isYou, entry }) {
    const rank = entry.rank!
    const picks = isYou ? takeChoice() : []
    const picked = picks.find(({ id }) => id.split('-')[1]?.split('@')[0] === rank)
    const dark = night(isYou)
    set({ ...scene, pending: null })
    for (const { card } of picks) if (card !== picked?.card) begin(fadeOut(card.box, 160))
    const asked = said(rankWord(rank, 2))
    const at = center()
    if (picked) void go(picked.card, at, { ms: 220 }).catch(() => {})
    await nap(200)
    sound.flare()
    flare(at, ({ computer: 17, sideways: 12, upright: 12 }[stage.shape] * stage.u) / pixel())
    shake(1.4)
    await nap(260)
    if (picked) begin(burnUp(picked.card, SUN))
    // Yours rise out of your hand and burn. The others' stay face down: you only learn how many there were.
    const mine = without(scene.hand, to.hand)
    const { u } = stage
    fromFan(mine).forEach(({ loose }, i) => {
      const card = loose()
      void go(card, [card.at.x, card.at.y - 9 * u], { lean: card.at.lean, ms: 240 }).then(() => begin(burnUp(card, SUN, i)), () => {})
    })
    set({ ...scene, pending: null, hand: to.hand })
    scene.players.forEach((_, other) => {
      if (other === to.you) return
      const count = lostBy(scene, to, -1).filter((from) => from === other).length
      const { x, y } = seatPlace(other)
      for (let n = 0; n < count; n++) {
        const card = takeOut(backOfCard(), { x, y, wide: 2 * u }, { x, y, wide: 7 * u })
        void go(card, [x + (n - (count - 1) / 2) * 5 * u, y + 11 * u], { wide: 7 * u, ms: 280, delay: n * 60 }).then(() => begin(burnUp(card, SUN, n)), () => {})
      }
    })
    await nap(1150)
    drop(asked)
    dark.light()
    set(to)
    if (mine.length > 0) popTop(pile('discard'))
    return to
  },
}

/** A few face-down cards come out of a player's portrait. */
async function showBacks(seat: number, count: number) {
  const place = seatPlace(seat)
  const { u } = stage
  const wide = 7 * u
  const cards = Array.from({ length: count }, () => takeOut(backOfCard(), { ...place, wide: 2 * u }, { x: place.x, y: place.y, wide }))
  await Promise.all(cards.map((card, i) => go(card, [Math.max(wide, Math.min(window.innerWidth - wide, place.x + (i - (count - 1) / 2) * 5 * u)), place.y + 11 * u], { wide, ms: 280, delay: i * 60 })))
  await nap(count ? 160 : 260)
  return cards
}
/** A word over the show: the rank that was asked for. */
function said(text: string) {
  const word = prop('asked')
  word.textContent = text
  const felt = find('.table-top')?.getBoundingClientRect()
  word.style.top = `${(felt?.top ?? 0) + { computer: 2.4, sideways: 0.6, upright: 2.4 }[stage.shape] * stage.u}px`
  word.style.fontSize = `${{ computer: 3.4, sideways: 4.2, upright: 5 }[stage.shape] * stage.u}px`
  move(word, [{ opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1 }], 200, { easing: 'steps(6)' })
  return word
}

/** Justice's scales. Cards put on a pan move with it. */
function weigh(wide: number) {
  fitCanvas()
  const p = pixel()
  const [centerX, centerY] = onCanvas(center())
  const arm = ({ computer: 21, sideways: 16, upright: 15 }[stage.shape] * stage.u) / p
  const top = centerY - arm * 0.62
  let tilt = 0
  let goal = 0
  let on = true
  const going = alive()
  const lying: { card: Loose; side: number; aside: number }[] = []
  const end = (side: number): Spot => [centerX + side * Math.cos(tilt) * arm, top + side * Math.sin(tilt) * arm]
  const pan = (side: number): Spot => [end(side)[0] * p, (end(side)[1] + arm * 0.5) * p - wide * 0.72]
  paint((cx, _, step) => {
    if (!on || !going()) return false
    tilt += (goal - tilt) * (1 - 0.88 ** step)
    for (const { card, side, aside } of lying) {
      const [x, y] = pan(side)
      card.box.style.translate = `${x + aside - card.at.x}px ${y - card.at.y}px`
    }
    for (const [extra, color] of [[2, '#0a0810'], [0, '#f2b632']] as const) {
      line(cx, centerX, top - 6, centerX, top + arm * 1.35, 2 + extra, color)
      line(cx, centerX - 9, top + arm * 1.35, centerX + 9, top + arm * 1.35, 3 + extra, color)
      line(cx, ...end(-1), ...end(1), 2 + extra, color)
      dot(cx, centerX, top - 6, 5 + extra, color)
      for (const [x, y] of [end(-1), end(1)]) {
        const down = arm * 0.5
        for (const side of [-1, 1]) line(cx, x, y, x + side * arm * 0.36, y + down, 0.6 + extra, extra ? color : '#fbe6b8')
        line(cx, x - arm * 0.42, y + down, x + arm * 0.42, y + down, 3 + extra, color)
      }
    }
    return true
  })
  sound.scales()
  return {
    arm: arm * p,
    pan,
    lean: (to: number) => void (goal = to),
    put: (card: Loose, side: number, aside: number) => void lying.push({ card, side, aside }),
    /** The scales go. The cards stay where they are, ready to fly off. */
    stop() {
      on = false
      for (const { card } of lying) {
        const [x = 0, y = 0] = card.box.style.translate.split(' ').map(parseFloat)
        card.box.style.translate = ''
        card.at = { ...card.at, x: card.at.x + (x || 0), y: card.at.y + (y || 0) }
        card.box.style.transform = `translate(${card.at.x - card.home.x}px,${card.at.y - card.home.y}px) scale(${card.at.wide / card.home.wide})`
      }
    },
  }
}

/** A sun with turning rays. `radius` is in the canvas's pixels. */
function flare(at: Spot, radius: number) {
  fitCanvas()
  const [x, y] = onCanvas(at)
  shot(1500, (cx, k) => {
    const r = radius * Math.min(1, k * 4) * (k > 0.8 ? (1 - k) * 5 : 1)
    const turn = k * 1.7
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + turn
      const long = r * (1.5 + 0.28 * Math.sin(turn * 7 + i * 2.4))
      for (let d = r * 0.96; d < long; d += 1.5) dot(cx, x + Math.cos(angle) * d, y + Math.sin(angle) * d, Math.max(1, ((long - d) / Math.max(1, r)) * 9), i % 2 ? '#fc6313' : '#f2b632')
    }
    for (let i = 0; i < 150; i++) {
      const angle = (i / 150) * Math.PI * 2
      dot(cx, x + Math.cos(angle) * r, y + Math.sin(angle) * r, 3, '#fff6d8')
    }
  })
}

/** Fortune's wheel: eight fields with the four suits, twice. */
function drawWheel() {
  const size = 81
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const cx = canvas.getContext('2d')!
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const far = Math.hypot(i - 40, j - 40)
      if (far > 40.3) continue
      const eighths = ((Math.atan2(j - 40, i - 40) + Math.PI * 2) / (Math.PI * 2)) * 8
      const [field, part] = [Math.floor(eighths), eighths % 1]
      const spoke = Math.min(part, 1 - part) * far * 0.785 < 1.1
      cx.fillStyle = far > 38.6 ? '#5a3203' : far > 34 ? '#f2b632' : far > 32.6 || far < 4 ? '#5a3203' : far < 8 ? '#f2b632' : spoke ? '#5a3203' : field % 2 ? '#2780f6' : '#fbe6b8'
      cx.fillRect(i, j, 1, 1)
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2
    const [x, y] = [Math.round(40 + Math.cos(angle) * 22), Math.round(40 + Math.sin(angle) * 22)]
    cx.fillStyle = i % 2 ? '#fbe6b8' : '#1b4fa3'
    MARKS[SUITS[i % 4]].forEach((row, j) => [...row].forEach((mark, k) => mark === '#' && cx.fillRect(x + (k - 2) * 2, y + (j - 2) * 2, 2, 2)))
    const rim = (i / 8) * Math.PI * 2
    cx.fillStyle = '#c51108'
    cx.fillRect(Math.round(40 + Math.cos(rim) * 36.4) - 1, Math.round(40 + Math.sin(rim) * 36.4) - 1, 3, 3)
  }
  return canvas
}

/** Temperance's water: a wave that comes in from the side and winds up into a whirlpool. */
function pour(at: Spot, cardWide: number) {
  fitCanvas()
  const [x, y] = onCanvas(at)
  const w = cardWide / pixel()
  const { width, height } = canvasSize()
  const radius = Math.min(w * 1.75, width * 0.44, height * 0.4)
  const curve = [[-width * 0.5 - 24, -height * 0.46], [-width * 0.42, height * 0.5], [radius * 0.86, radius * 2.3], [radius * 0.86, 0]]
  /** Along the wave, which ends in a spiral. */
  const path = (k: number): Spot => {
    if (k < 0.6) {
      const q = k / 0.6
      const m = 1 - q
      const along = (d: 0 | 1) => m ** 3 * curve[0][d] + 3 * m * m * q * curve[1][d] + 3 * m * q * q * curve[2][d] + q ** 3 * curve[3][d]
      return [along(0), along(1)]
    }
    const q = (k - 0.6) / 0.4
    const r = radius * 0.86 * (1 - q * 0.8)
    return [Math.cos(q * 5.4) * r, -Math.sin(q * 5.4) * r]
  }
  let now = 0
  let drained = 0
  const end = behind((cx, seconds) => {
    now = seconds
    const left = drained ? Math.max(0, 1 - (seconds - drained) / 0.6) : 1
    const pool = Math.min(1, Math.max(0, (seconds - 0.72) / 0.55)) * left
    if (pool > 0) {
      // Rings of broken streaks, the inner ones quicker.
      const r = radius * (0.35 + 0.65 * pool) * left
      const reach = Math.ceil(r) + 4
      for (let j = -reach; j <= reach; j += 2) {
        for (let i = -reach; i <= reach; i += 2) {
          const far = Math.hypot(i, j)
          const angle = Math.atan2(j, i)
          const edge = r * (0.95 + 0.03 * Math.sin(angle * 5 + seconds * 6) + 0.03 * Math.sin(angle * 9 - seconds * 5))
          if (far > edge) continue
          const lane = Math.floor((far + Math.sin(angle * 2 + seconds * 3) * 1.6) / Math.max(3, radius / 22))
          const [a, b] = [noise(lane + 3), noise(lane * 7 + 1)]
          const streaks = 1 + (lane > 3 ? 1 : 0) + (lane > 8 ? 1 : 0)
          const turn = ((((angle + seconds * (2.2 + 6 / (lane + 2)) + a * Math.PI * 2 + (far / radius) * 2) / (Math.PI * 2)) * streaks) % 1 + 1) % 1
          cx.fillStyle = far > edge - 2.5 ? '#ffd1e6' : turn < 0.1 + b * 0.24 ? (a < 0.62 ? '#fea715' : '#ff7fb0') : turn > 0.94 - a * 0.3 ? '#a81f5e' : '#e0387e'
          cx.fillRect(Math.round((x + i) / 2) * 2, Math.round((y + j) / 2) * 2, 2, 2)
        }
      }
      halo(cx, x, y, r * 0.5, '#ffd1e6', 0.35 * pool)
    }
    // Long streaks run along the wave, with spray off its crest.
    const head = Math.min(1, seconds / 1.15)
    const tail = Math.max(0, (seconds - 1) / 0.6)
    for (let k = tail; k < head; k += 0.0022) {
      const [wx, wy] = path(k)
      const [nextX, nextY] = path(k + 0.003)
      const long = Math.hypot(nextX - wx, nextY - wy) || 1
      const [sideX, sideY] = [-(nextY - wy) / long, (nextX - wx) / long]
      const thick = w * (k < 0.6 ? 0.34 + 0.1 * Math.sin(k * 11 + 1) : 0.4 * (1 - (k - 0.6) * 2)) * Math.min(1, (head - k) * 8 + 0.05) * Math.min(1, (k - tail) * 8 + (tail ? 0.05 : 1))
      if (thick < 1) continue
      for (let j = 0; j <= 9; j++) {
        const across = (j / 9) * 2 - 1
        const lane = noise(j + 2)
        const streak = (((k * (3.2 + lane * 2.6) - seconds * (1.5 + lane) + lane * 5) % 1) + 1) % 1
        const isEdge = j === 0 || j === 9
        const color = isEdge ? (streak < 0.75 ? '#ffd1e6' : '#ff7fb0') : streak < 0.3 ? '#fea715' : streak < 0.38 ? '#ffc861' : streak > 0.82 ? '#a81f5e' : '#e0387e'
        dot(cx, x + wx + sideX * across * thick, y + wy + sideY * across * thick, Math.max(2, (thick * 2) / 9 + 1), color)
      }
    }
    if (head < 1) {
      const [wx, wy] = path(head)
      for (let i = 0; i < 4; i++) {
        spark(x + wx + (Math.random() - 0.5) * w * 0.5, y + wy + (Math.random() - 0.5) * w * 0.5, (Math.random() - 0.5) * 2.4, -Math.random() * 2.2, {
          g: 0.1, life: 22 + Math.random() * 16, color: ['#ffd1e6', '#e0387e', '#fea715'][i % 3], size: i % 2 ? 2 : 3,
        })
      }
    }
  })
  return { end, drain: () => void (drained = now || 9) }
}

// ---------- The Hanged Man, aimed at a player ----------

async function hang(from: TarokerScene, to: TarokerScene, set: SetScene, seat: number, owner: number): Promise<TarokerScene> {
  const isYou = seat === to.you
  const element = isYou ? fanCard('hanged-man') : null
  const start = element ? poseOf(element) : seatPlace(seat)
  const scene: TarokerScene = { ...from, log: to.log, note: undefined, tarots: to.tarots }
  set(scene)
  const place = seatPlace(owner)
  const { u } = stage
  const color = isYou ? YOURS : THEIRS
  aimTo([start.x, start.y], [place.x, place.y], color)
  await nap(isYou ? 160 : 620)
  const card = takeOut(tarotFace('hanged-man', false), start, { x: place.x, y: place.y, wide: 6 * u })
  sound.flick()
  await go(card, [place.x, place.y], { wide: 6 * u, ms: 360, arc: 7 })
  aimOff()
  const picture = portrait(owner)
  if (picture) tap(picture, color)
  begin(nap(120).then(() => fadeOut(card.box, 160)))
  const show = { scene, to, set, seat, isYou }
  if (!isYou || to.pending?.type !== 'cards') {
    await nap(300)
    return to
  }

  // The top of their draw pile hangs upside down, then swings upright.
  const dark = night()
  const { cards } = to.pending
  const { wide, at } = rows(cards.length)
  const hanging = cards.map((_, i) => {
    const each = takeOut(backOfCard(), { x: place.x, y: place.y, wide: place.wide * 0.5, lean: 180 }, { x: at[i][0], y: at[i][1], wide })
    void go(each, at[i], { wide, lean: 180, ms: 360, delay: i * 70, arc: 3 }).catch(() => {})
    later(i * 70, () => sound.draw(i))
    return each
  })
  await nap(460 + cards.length * 70)
  sound.swing(0.35)
  hanging.forEach((each, i) => {
    void go(each, at[i], { lean: 0, ms: 420, arc: 5 }).catch(() => {})
    later(170, () => begin(turnUp(each, faceOfCard(cards[i]))))
  })
  await nap(560)
  return handOver(show, dark, hanging)
}
function tap(on: Element, color: string) {
  sound.tap()
  burst(middle(on), { n: 10, colors: [WHITE, color], speed: 1.6, up: 0.4, life: 20 })
  move(on, [{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '4deg' }, { rotate: '0deg' }], 260)
}

// ---------- What the table calls ----------

/** A Tarot played by itself, or at a player, up to where something has to be picked. */
export async function playAlone(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, tarot, at }: Entry<'tarot'>): Promise<TarokerScene> {
  if (!level()) {
    sound.tap()
    set(to)
    await nap(300)
    return to
  }
  if (at !== undefined) return hang(from, to, set, seat, at)
  const isYou = seat === to.you
  const element = isYou ? fanCard(tarot) : null
  const start = element ? poseOf(element) : seatPlace(seat)
  const scene: TarokerScene = { ...from, log: to.log, note: undefined, tarots: isYou ? from.tarots.filter((id) => id !== tarot) : from.tarots }
  set(scene)
  const [x, y] = center()
  const wide = shownWide()
  const card = takeOut(tarotFace(tarot), start, { x, y, wide })
  sound.whoosh()
  await go(card, [x, y], { wide, ms: 380, arc: 5 })
  sound.glow()
  // Yours you know. A rival's stays up long enough to read.
  if (!isYou) await nap(900)
  return PLAYED[tarot]!({ scene, to, set, seat, isYou, card })
}

/** What came of something that was picked. */
export async function showAnswer(from: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'chose'>): Promise<TarokerScene> {
  if (!level()) {
    set(to)
    await nap(300)
    return to
  }
  const scene: TarokerScene = { ...from, log: to.log, note: undefined }
  const isYou = entry.seat === to.you
  // Yours stay on the table until the show has taken them over.
  if (!isYou) set({ ...scene, pending: null })
  return ANSWERED[entry.tarot]!({ scene, to, set, seat: entry.seat, isYou, entry })
}
