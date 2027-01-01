import type { PlayingCard } from '../../../engine/cards'
import type { LogEntry } from '../../../games/warot/log'
import type { Lane as LaneNumber, TarotId } from '../../../games/warot/state'
import type { SeenCard } from '../../../games/warot/view'
import { go, takeOut, type Loose } from '../../feel/cards'
import { float, popTop, poseOf, putDown, shake, topOf, type Pose } from '../../feel/moves'
import { onCards, playNotes } from '../../feel/onCards'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, drop, frames, later, level, mix, move, nap, prop, settle, soft, speed } from '../../feel/run'
import { behind, bolt, flame, pictureSize, pictureSource } from '../../feel/shapes'
import { inSecret, sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { Lane, Side } from '../tableData'
import { flip, unflip } from './clash'
import { drawCrescent, drawMoon, drawScales, drawSun, drawWhirlpool, drawWreath, hellfire } from './drawing'
import { FACE_DOWN, inFan, laneOf, light, lineOf, sideColor, ownedTarot, pictureOf, pileOf, sparks, theirHand, type Telling } from './telling'

/* What each Tarot looks like as it does something. For the other player only the Tarot lights up, unless everyone may see it. */

const RAINBOW = ['#ff4f5e', '#ff9b3d', '#ffd35a', '#7be08a', '#58b8ff', '#b06cff', '#ff7fd0']
const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`)
/** Over the middle of a card. */
const over = (element: Element, down = 0.45): Spot => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return [left + width / 2, top + height * down]
}
const table = () => stage.element!.querySelector('.battlefield')!.getBoundingClientRect()

// ---------- As a round begins ----------

/** The World: a wreath round the table, and a fourth lane. */
export async function world(side: Side) {
  light(side, 'world')
  if (side === 'them') return nap(260)
  sound.world(false)
  if (!level()) return
  drawWreath(table())
  for (const column of stage.element?.querySelectorAll('.lane-column.added') ?? []) {
    move(column, [{ filter: 'brightness(3) saturate(2)', opacity: 0 }, { filter: 'brightness(1)', opacity: 1 }], 900, { easing: 'steps(9)' })
  }
  await nap(860)
}

/** The Tower strikes a lane, and everyone sees which. */
export async function tower(t: Telling, seat: number, lane: Lane) {
  const side = t.sideOf(seat)
  light(side, 'tower')
  t.player(seat, () => ({ tower: lane }))
  const struck = find(`[data-struck="${side}"]`)
  sound.thunder()
  if (!struck) return
  const at = middle(struck)
  if (level()) {
    bolt(at)
    move(struck, [{ filter: 'brightness(4)' }, { filter: 'brightness(1)' }], 620, { easing: 'steps(8)' })
  }
  shake(5)
  burst(at, { n: 60, colors: ['#fff6d8', '#f2b632', '#fd003e'], speed: 4.2, up: 1.4, life: 40, size: 3, spread: struck.offsetWidth })
  ring(at, '#fff6d8', 60, 3)
  float(over(struck), '+2 attack', 'attack', 1.05)
  await nap(560)
}

/** The Magician's pink fire, and one mana of each color. */
export async function magician(t: Telling, seat: number) {
  const side = t.sideOf(seat)
  const at = light(side, 'magician')
  const tarot = ownedTarot(side, 'magician')
  if (at && tarot && level()) {
    sound.fire()
    const { offsetHeight: high, offsetWidth: wide } = tarot
    const stop = flame(() => burst([at[0], at[1] + high * 0.3], { n: 5, colors: ['#ff4f9a', '#ea96ad', WHITE, '#8f1748'], speed: 1.2, up: 1.6, g: -0.03, life: 24, size: 3, spread: wide * 0.8 }))
    later(620, stop)
    await nap(300)
  }
  t.gain(seat, 'red', at)
  await nap(200)
  t.gain(seat, 'blue', at)
  await nap(level() ? 480 : 0)
}

/** The Sun or the Moon picks one of your cards. `reveal` puts its mark on the card. */
export async function marked(id: 'sun' | 'moon', card: HTMLElement | null, reveal: () => void) {
  light('you', id)
  if (!card || !level()) return reveal()
  const at = over(card, 0.3)
  const { innerWidth: width, innerHeight: height } = window
  const from: Spot = [width * (at[0] < width / 2 ? 0.68 : 0.32), height * 0.34]
  if (id === 'moon') {
    sound.moon(0)
    const end = behind((cx, seconds) => drawMoon(cx, seconds, from, at))
    await nap(820)
    sound.moon(2)
    reveal()
    ring(at, '#8fa9ff', 40, 3)
    burst(at, { n: 26, colors: ['#8fa9ff', '#dfe8ff', '#1b2040'], speed: 2, up: 0.6, life: 34 })
    await nap(420)
    end()
    return nap(120)
  }
  sound.flare()
  drawSun(from, at)
  await nap(1110)
  reveal()
  sound.crownlet(4)
  shake(1.6)
  ring(at, '#ffd35a', 52, 4)
  burst(at, { n: 46, colors: ['#ffd35a', '#fff6d8', '#fc6313'], speed: 3.4, up: 1, life: 36, size: 3 })
  await nap(260)
}

// ---------- As your cards come into play ----------

/** The Tarots that greet a card, in this order. */
const GREETERS = ['empress', 'emperor', 'strength', 'lovers'] as const
/** The round Strength has roared in, so that it does so only once. */
let roared = ''
export const calmLion = () => void (roared = '')

const changeBy = (held: SeenCard | null, id: TarotId) => held?.numbers?.changes.find(({ from }) => from.by === 'tarot' && from.id === id)

/** Your Tarots that change a card as it is put down. Only you see this, and maybe only you may hear it: it would give a face-down card away. */
export const entrance = (t: Telling, entered: Lane[]) => inSecret(() => greet(t, entered))
async function greet({ to }: Telling, entered: Lane[]) {
  if (!level()) return
  const { lanes, tower: struck } = to.players[to.you]
  for (const id of GREETERS) {
    const changed = lanes.flatMap((held, lane) => {
      const change = changeBy(held, id)
      return change ? [{ lane, by: change.attack || change.defense }] : []
    })
    // The Lovers join a new card with the ones like it. The others only greet the new cards.
    const on = id === 'lovers' && changed.some(({ lane }) => entered.includes(lane)) ? changed : changed.filter(({ lane }) => entered.includes(lane))
    if (on.length === 0) continue
    const cards = on.map(({ lane }) => laneOf('you', lane))
    const at = light('you', id)
    if (id === 'strength') {
      const now = `${to.round}`
      if (roared === now) {
        for (const card of cards) sparks(at, middle(card), ['#fdc81c', '#ff8a18'])
        await nap(380)
        continue
      }
      roared = now
    }
    sparks(at, middle(cards[0]), [lineOf(id), '#fff'])
    await nap(230)
    await onCards[id]({ cards, changes: on.map(({ by }) => by), others: [] })
    if (id !== 'lovers') cards.forEach((card, i) => float(over(card), signed(on[i].by), on[i].by > 0 ? 'fx' : 'bad', 0.95))
    sound.pop(5)
    await nap(240)
  }
  if (struck !== null && entered.includes(struck) && changeBy(lanes[struck], 'tower')) {
    const card = laneOf('you', struck)
    sound.thunder()
    bolt(middle(card))
    burst(middle(card), { n: 22, colors: ['#fff6d8', '#fdca01', '#fd003e'], speed: 2.6, up: 1, life: 26, spread: card.offsetWidth })
    float(over(card), '+2 attack', 'attack', 0.95)
    await nap(300)
  }
}

/** The Hermit's lantern, when a card of yours is the last one standing. */
export async function lantern({ from, to }: Telling) {
  // Nobody sees it on cards that lie face down.
  if (to.watching) return
  const before = from.players[from.you].lanes.some((held) => changeBy(held, 'hermit'))
  const lane = to.players[to.you].lanes.findIndex((held) => changeBy(held, 'hermit'))
  if (before || lane < 0 || !level()) return
  light('you', 'hermit')
  await nap(160)
  await onCards.hermit({ cards: [laneOf('you', lane)], changes: [1], others: [] })
  await nap(320)
}

// ---------- Small ones ----------

/** The High Priestess gives mana as a turn begins. */
export async function priestess(t: Telling, seat: number, color: 'red' | 'blue' | 'white') {
  const side = t.sideOf(seat)
  const at = light(side, 'high-priestess')
  if (at && level()) {
    sound.rune(color === 'red' ? 0 : 1)
    drawCrescent(at, ownedTarot(side, 'high-priestess')!.offsetWidth, color)
  }
  t.gain(seat, color, at)
  await nap(level() ? 480 : 0)
}

/** The Hanged Man swings right round. */
export function hang(side: Side) {
  const tarot = ownedTarot(side, 'hanged-man')
  if (!tarot || !level()) return
  sound.swing(0.3)
  move(tarot, [{ rotate: '0deg' }, { rotate: '196deg', offset: 0.4 }, { rotate: '174deg', offset: 0.55 }, { rotate: '180deg', offset: 0.7 }, { rotate: '360deg' }], 900, { easing: 'ease-in-out' })
  ring(middle(tarot), '#059de6', tarot.offsetWidth / 2, 2)
}

/** The Fool rolls his number in puffs of color. */
export async function rollDice(card: HTMLElement, value: number) {
  if (!level()) return float(over(card, 0.28), signed(value), value < 0 ? 'bad' : 'fx')
  const at = over(card, 0.28)
  const number = prop('float luck')
  number.style.cssText = `left:${at[0]}px;top:${at[1]}px;transform:translate(-50%,-50%);font-size:${4.2 * parseFloat(stage.element?.style.getPropertyValue('--f') || '10')}px`
  for (let i = 0; i < 9; i++) {
    number.textContent = signed(Math.floor(Math.random() * 7) - 3)
    number.style.color = RAINBOW[i % 7]
    sound.click(i / 9)
    burst(at, { n: 5, colors: RAINBOW, speed: 1.6, up: 0.6, g: -0.01, life: 26, size: 4, spread: card.offsetWidth * 0.4 })
    await nap(26 + i * 5)
  }
  const color = value < 0 ? '#ff6a58' : value ? '#ffd35a' : WHITE
  number.textContent = signed(value)
  number.style.color = color
  if (value < 0) sound.sag()
  else sound.crownlet(value + 1)
  ring(at, color, 30, 2)
  move(number, [{ scale: 1 }, { scale: 1.5, offset: 0.3 }, { scale: 1 }], 200)
  await nap(330)
  drop(number)
}

export function scales(side: Side) {
  light(side, 'justice')
  if (!level()) return
  sound.scales()
  const { left, top, width, height } = table()
  drawScales([left + width / 2, top + height * 0.3], width * 0.2)
}

/** The Star: two cards at once. */
export function star(side: Side) {
  const at = light(side, 'star')
  if (!at || !level()) return
  sound.comet()
  const pile = topOf(pileOf(side, 'deck'))
  if (pile) sparks([at[0], at[1] - 40 * stage.u * 0.3], pile.middle, ['#feb212', '#fff6d8'], 8)
}

// ---------- Cards that change places or leave ----------

/** How often the cards change places for show. */
const SHUFFLES = 5
/** The Chariot rolls along the row. The cards turn face down and change places again and again, so that nobody can follow them. */
export async function chariot(t: Telling, seat: number) {
  const side = t.sideOf(seat)
  light(side, 'chariot')
  t.change({ say: '', pending: null, actions: [] })
  const places = t.from.players[seat].lanes.flatMap((held, lane) => (held ? [lane] : []))
  const elements = places.map((lane) => laneOf(side, lane))
  const faceUp = () => places.flatMap((lane, i) => (t.scene().players[seat].lanes[lane]?.card ? [elements[i]] : []))
  if (level()) {
    await onCards.chariot({ cards: elements, changes: elements.map(() => 0), others: [] })
    const open = faceUp()
    for (const element of open) flip(element, false)
    if (open.length > 0) {
      sound.flick()
      await nap(115)
    }
    t.player(seat, ({ lanes }) => ({ lanes: lanes.map((held) => held && FACE_DOWN) }))
    for (const element of open) {
      unflip(element)
      flip(element, true)
    }
    if (open.length > 0) await nap(120)

    // What really happened is in the outcome. These moves are only for show, and say nothing about it.
    const xs = elements.map((element) => middle(element)[0])
    let at = places.map((_, i) => i)
    for (let round = 0; round < SHUFFLES; round++) {
      let to = shuffled(places.length)
      if (to.every((place, i) => place === at[i])) to = at.map((place) => (place + 1) % places.length)
      const ms = 190 - round * 16
      sound.whoosh()
      elements.forEach((element, i) => {
        const [a, b] = [xs[at[i]] - xs[i], xs[to[i]] - xs[i]]
        dress(element, { 'z-index': b > a ? '8' : '7' })
        move(
          element,
          frames((k) => {
            const high = Math.sin(Math.PI * k)
            return { transform: `translate(${mix(a, b, soft(k))}px,${b === a ? 0 : high * (b > a ? -3 : 3) * stage.u}px) rotate(${high * Math.sign(b - a) * 6}deg)` }
          }),
          ms,
          { fill: 'forwards' },
        )
      })
      at = to
      await nap(ms + 8)
    }
  }
  t.show(t.outcome())
  for (const element of elements) settle(element)
  sound.land(0.7)
  const open = faceUp()
  if (level()) for (const element of open) flip(element, true)
  await nap(open.length > 0 ? 150 : 80)
}
/** The numbers up to `count`, in any order. */
const shuffled = (count: number) => Array.from({ length: count }, (_, i) => ({ i, by: Math.random() })).sort((a, b) => a.by - b.by).map(({ i }) => i)

/** The Necromancer: a card in play and the top of its discard pile change places. */
export async function raise(t: Telling, { seat, lane, out }: Extract<LogEntry, { type: 'swap' }>) {
  const side = t.sideOf(seat)
  const element = laneOf(side, lane)
  t.change({ say: '', actions: [] })
  const at = middle(element)
  const pile = topOf(pileOf(side, 'lost'))
  sound.omen()
  burst(at, { n: 40, colors: ['#ff5a4a', '#5c080c', WHITE], speed: 2.4, up: 1.8, g: -0.01, life: 42, size: 3, spread: element.offsetWidth })
  ring(at, '#ff5a4a', 46, 3)
  await nap(420)
  const from: Pose = pile ? { x: pile.middle[0], y: pile.middle[1], wide: pile.wide, lean: 0, tall: 1.4 } : theirHand(side)
  if (pile && level()) {
    const gone = takeOut(pictureOf(out.card, side), { x: at[0], y: at[1], wide: element.offsetWidth })
    begin(go(gone, pile.middle, { wide: pile.wide, ms: 300, arc: 5 }).then(() => (drop(gone.box), popTop(pileOf(side, 'lost')))))
  }
  t.change({ players: t.to.players })
  await putDown(element, from, sideColor(side))
  await nap(120)
}

/** The Mine is armed. The other player is told nothing. */
export async function arm(lane: LaneNumber) {
  const element = laneOf('you', lane)
  const at = middle(element)
  sound.click(1)
  ring(at, '#ff5a4a', 40, 3)
  burst(at, { n: 20, colors: ['#ff5a4a', '#ffd9a0', '#5c080c'], speed: 2.2, up: 0.6, life: 26, spread: element.offsetWidth * 0.5 })
  await nap(160)
  sound.thud(1, 0.6)
  await nap(200)
}

/** The Devil takes a card out of a hand and burns it in green fire, for red mana. */
export async function sacrifice(t: Telling, { seat, card, mana }: Extract<LogEntry, { type: 'sacrifice' }>) {
  const side = t.sideOf(seat)
  light(side, 'devil')
  const now = new Set(t.to.hand.map(({ key }) => key))
  const gone = t.isMine(seat) ? inFan().find((element) => !now.has(element.dataset.card!)) : undefined
  const pose = gone ? poseOf(gone) : theirHand(side)
  const from: Spot = [pose.x, pose.y]
  t.change({ say: '', actions: [], pending: null })
  if (level()) {
    const { u } = stage
    const wide = Math.max(pose.wide, 11 * u)
    const burning = takeOut(pictureOf(card.card, side), { x: from[0], y: from[1], wide: pose.wide, lean: pose.lean }, { x: from[0], y: from[1], wide })
    if (gone) dress(gone, { visibility: 'hidden' })
    await go(burning, [from[0], from[1] + (side === 'you' ? -13 : 13) * u], { wide, ms: 240 })
    hellfire(burning.box, 900)
    sound.blaze()
    move(
      burning.box,
      [{ filter: 'none' }, { filter: 'brightness(1.3) sepia(.7) hue-rotate(-25deg) saturate(3)', offset: 0.35 }, { filter: 'brightness(.15)', opacity: 1, offset: 0.8 }, { filter: 'brightness(0)', opacity: 0 }],
      900,
      { fill: 'forwards', easing: 'steps(14)' },
    )
    await nap(620)
    later(300, () => drop(burning.box))
  } else sound.burnt(1)
  t.change({ hand: t.to.hand })
  t.player(seat, () => ({ cardsInHand: t.to.players[seat].cardsInHand }))
  t.bury(seat, card.card)
  popTop(pileOf(side, 'lost'))
  for (const [i, color] of mana.entries()) {
    if (i > 0) await nap(120)
    t.gain(seat, color, from)
  }
  await nap(level() ? 480 : 0)
}

// ---------- After a lost round ----------

/** A card in the middle of the screen, big enough to look at. */
function onShow(card: PlayingCard | null, side: Side): { card: Loose; at: Spot; wide: number } {
  const at: Spot = [window.innerWidth / 2, window.innerHeight * 0.45]
  const wide = 16 * stage.u * (stage.shape === 'computer' ? 1 : 0.8)
  const loose = takeOut(pictureOf(card, side), { x: at[0], y: at[1], wide })
  loose.box.style.zIndex = '71'
  move(loose.box, [{ opacity: 0 }, { opacity: 1 }], 200)
  return { card: loose, at, wide }
}

/** Temperance: a card sinks into a whirlpool, and is back in the deck. */
export async function tide(side: Side, card: PlayingCard | null) {
  light(side, 'temperance')
  if (side === 'them') return nap(300)
  if (!level()) return
  const { card: sinking, at } = onShow(card, side)
  const since = performance.now()
  let shut = 0
  const now = () => ((performance.now() - since) * speed()) / 1000
  const end = behind((cx, seconds) => drawWhirlpool(cx, seconds, at, shut ? Math.min(1, (seconds - shut) / 0.5) : 0))
  sound.wave()
  await nap(360)
  move(
    sinking.box,
    frames((k) => {
      const m = k * k
      return { rotate: `${m * 560}deg`, scale: `${1 - 0.94 * m}`, filter: `brightness(${1 + m}) sepia(${m}) hue-rotate(${-60 * m}deg) saturate(${1 + 3 * m})` }
    }, 26),
    760,
    { fill: 'forwards' },
  )
  await nap(700)
  shut = now()
  sound.drain()
  drop(sinking.box)
  burst(at, { n: 30, colors: ['#e0387e', '#fea715', '#ffd1e6'], speed: 3, up: 1.4, g: 0.09, life: 40, size: 3 })
  await nap(380)
  end()
  const deck = topOf(pileOf(side, 'deck'))
  if (deck) {
    ring(deck.middle, '#ff7fb0', 30, 2)
    sound.settle(4)
  }
  await nap(200)
}

/** Judgement: the horn sounds, and hands come up from below and drag a card down with them. */
export async function pullDown(side: Side, chosen: PlayingCard | null) {
  light(side, 'judgement')
  if (!level()) return
  const { card, at, wide } = onShow(chosen, side)
  await nap(200)
  sound.horn()
  playNotes([at[0], at[1] - wide * 0.6], 8)
  await nap(620)
  const [w, h] = pictureSize('hand-open')
  const across = wide * 0.62
  const hands = [-1, 1].map((way) => {
    const hand = prop('fly-hand', document.body, 'img') as HTMLImageElement
    hand.src = pictureSource('hand-open')
    hand.style.cssText = `width:${across}px;height:${(across * h) / w}px;left:${at[0] + way * wide * 0.34 - across / 2}px;top:${at[1] + wide * 0.12}px;${way > 0 ? 'transform:scaleX(-1)' : ''}`
    move(hand, [{ translate: `0 ${window.innerHeight * 0.7}px` }, { translate: `0 ${-wide * 0.1}px`, offset: 0.8 }, { translate: '0 0' }], 380, { easing: 'steps(10)' })
    return hand
  })
  sound.rumble()
  await nap(400)
  for (const hand of hands) hand.src = pictureSource('hand-shut')
  sound.grab()
  shake(1.4)
  await nap(160)
  sound.drag()
  for (const each of [card.box, ...hands]) {
    move(each, frames((k) => ({ translate: `${(Math.random() - 0.5) * 4}px ${window.innerHeight * 0.8 * k ** 2.2}px` })), 620, { fill: 'forwards' })
  }
  await nap(560)
  sound.crack(2)
  shake(2.4)
  await nap(120)
  drop(card.box, ...hands)
}
