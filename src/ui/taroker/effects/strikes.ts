import { isJoker, type Suit } from '../../../engine/cards'
import { burdenOf } from '../../../games/taroker/burdens'
import { isBlind, keyOf, mark, type Marks, type TableCard } from '../../../games/taroker/cards'
import { float, kick, shake } from '../../feel/moves'
import { pixel } from '../../feel/canvas'
import { burst, ring, shot } from '../../feel/particles'
import { drop, hold, later, level, move, nap } from '../../feel/run'
import { RUNES } from '../../feel/runes'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { middle, stage } from '../../feel/stage'
import { yourself } from '../sight'
import { handKey } from '../spots'
import type { TarokerScene } from '../tableData'
import { signed } from '../words'
import { fanCard, onTable, type SetScene } from './table'

/*
 * What Burdens do at the start of a turn, one after another as in the rules: what was on fire burns up, the infection
 * goes on, Sanguine cards strike, curses change cards, and new fires break out. The rules have done all of it already.
 * This only compares how cards were with how they are now.
 */

const STEPS = 'steps(8)'
const layerOf = (element: HTMLElement, name: string) => element.querySelector<HTMLElement>(`.on-card[class*="burden-${name}"]`)
const amount = (card: TableCard, name: 'infected' | 'cursed' | 'bled') => card.marks?.[name] ?? 0

/** One card that something happens to, and where it is on the screen, if it is there. */
interface Struck {
  before: TableCard
  after: TableCard
  element: HTMLElement | null
  /** For a card on the table, which is drawn anew once it has a layer. */
  again?: () => HTMLElement | null
}

/** Shows everything that changed about your cards and about the hands on the table. */
export async function strikes(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const now = new Map(to.hand.map((card) => [keyOf(card), card]))
  const all = (): Struck[] =>
    scene.hand.flatMap((before) => {
      const after = now.get(keyOf(before))
      return after && !isBlind(after) ? [{ before, after, element: fanCard(keyOf(before)) }] : []
    })
  /** Puts part of what happened on the table. */
  const change = (which: Struck[], how: (struck: Struck) => TableCard) => {
    const changed = new Map(which.map((struck) => [struck.before, how(struck)]))
    scene = { ...scene, hand: scene.hand.map((card) => changed.get(card) ?? card) }
    set(scene)
  }
  const take = ({ before, after }: Struck, ...names: (keyof Marks)[]) => mark(before, Object.fromEntries(names.map((name) => [name, after.marks?.[name]])))
  const moving = level() > 0

  // What was left on fire crumbles to ash.
  const ash = all().filter(({ before, after }) => before.marks?.fire && after.marks?.burnt)
  if (ash.length > 0) {
    if (moving) await crumble(ash)
    change(ash, (card) => take(card, 'fire', 'burnt'))
    if (moving) await nap(240)
  }

  scene = await sicken(scene, to, set, all())

  // Sanguine cards drain the others beside them: once in every played hand, and every turn in the hand.
  scene = await feast(scene, to, set)
  const suit = burdenOf(yourself(to).burdens, 'corrupted')?.suit
  const touched = all().filter(({ before, after }) => amount(after, 'bled') !== amount(before, 'bled'))
  if (touched.length > 0) {
    if (moving && suit) await lash(inHand(scene.hand, suit, touched))
    const losses = touched.map(({ before, after }) => ({ key: keyOf(before), by: amount(before, 'bled') - amount(after, 'bled') }))
    change(touched, (card) => take(card, 'bled'))
    if (moving) {
      for (const { key, by } of losses) lose(fanCard(key), by)
      sound.sag()
      await nap(430)
    }
  }

  // Cursed cards burst into runes, and a different one stands there.
  const cursed = all().filter(({ before, after }) => amount(after, 'cursed') > amount(before, 'cursed'))
  for (const card of cursed) {
    const turned = { ...card.after, marks: { ...card.before.marks, cursed: card.after.marks!.cursed } }
    if (moving && card.element) await hex(card.element, () => change([card], () => turned), cursed.length > 3)
    else change([card], () => turned)
  }
  if (moving && cursed.length > 0) await nap(260)

  // New fires, last, so there is a whole turn to use them.
  const alight = all().filter(({ before, after }) => after.marks?.fire && !before.marks?.fire)
  if (alight.length > 0) {
    change(alight, (card) => take(card, 'fire'))
    if (moving) await ignite(alight.flatMap(({ before }) => fanCard(keyOf(before)) ?? []))
  }
  return scene
}

function lose(element: HTMLElement | null, by: number) {
  if (!element || !by) return
  float([middle(element)[0], element.getBoundingClientRect().top + stage.u * 2], signed(by), 'bad', 0.95)
  kick(element.firstElementChild, 1.08, 200)
}

/** The Sanguine cards in played hands have their bite. Their tentacles are faint after that. */
export async function feast(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const isFed = (before: TableCard | undefined, after: TableCard) => before?.marks?.thirst === 1 && after.marks?.thirst === 2
  const hands = to.players.flatMap(({ played }, seat) =>
    played.flatMap(({ cards }, i) => {
      const old = scene.players[seat].played[i]?.cards
      return old?.length === cards.length && cards.some(({ card }, j) => isFed(old[j].card, card)) ? [{ seat, i, old, cards }] : []
    }),
  )
  if (hands.length === 0) return scene
  const places = hands.map(({ seat, i }) => onTable(handKey(seat, i))?.cards ?? [])
  if (level() > 0) {
    await lash(
      hands.flatMap(({ old, cards }, n) =>
        cards.flatMap(({ card }, j) =>
          amount(card, 'bled') > amount(old[j].card, 'bled')
            ? [j - 1, j + 1].flatMap((k) => (cards[k] && isFed(old[k].card, cards[k].card) && places[n][k] && places[n][j] ? [{ from: places[n][k], to: places[n][j] }] : []))
            : [],
        ),
      ),
    )
    hands.forEach(({ old, cards }, n) => cards.forEach(({ card }, j) => lose(places[n][j] ?? null, amount(old[j].card, 'bled') - amount(card, 'bled'))))
    sound.sag()
  }
  // The hands keep the score they had until it is counted again.
  const next: TarokerScene = {
    ...scene,
    players: scene.players.map((player, seat) => ({ ...player, played: player.played.map((hand, i) => ({ ...hand, cards: hands.find((one) => one.seat === seat && one.i === i)?.cards ?? hand.cards })) })),
  }
  set(next)
  if (level() > 0) await nap(300)
  return next
}

/** Every sick card loses one more, and some reach the cards beside them, in your hand and in every hand on the table. */
async function sicken(scene: TarokerScene, to: TarokerScene, set: SetScene, held: Struck[]): Promise<TarokerScene> {
  const lying = scene.players.flatMap(({ played }, seat) =>
    played.map((hand, i): Struck[] => {
      const place = onTable(handKey(seat, i))
      const now = to.players[seat].played[i]?.cards ?? []
      return hand.cards.length === now.length ? hand.cards.map(({ card }, j) => ({ before: card, after: now[j].card, element: place?.cards[j] ?? null, again: () => onTable(handKey(seat, i))?.cards[j] ?? null })) : []
    }),
  )
  const isWorse = ({ before, after }: Struck) => amount(after, 'infected') > amount(before, 'infected')
  const rows = [held, ...lying]
  const worse = rows.flatMap((row) => row.filter(isWorse))
  if (worse.length === 0) return scene
  const sick = new Map(held.filter(isWorse).map(({ before, after }) => [before, mark(before, { infected: after.marks?.infected })]))
  const lies = (seat: number, i: number) => to.players[seat].played[i]?.cards
  const next: TarokerScene = {
    ...scene,
    hand: scene.hand.map((card) => sick.get(card) ?? card),
    // The hands keep the score they had until it is counted again.
    players: scene.players.map((player, seat) => ({ ...player, played: player.played.map((hand, i) => (lies(seat, i)?.length === hand.cards.length ? { ...hand, cards: lies(seat, i) } : hand)) })),
  }
  if (!level()) {
    set(next)
    return next
  }
  const older = worse.filter(({ before, element }) => amount(before, 'infected') > 0 && element?.isConnected)
  if (older.length > 0) {
    sound.ooze()
    for (const { element } of older) {
      const { top, width, height } = element!.getBoundingClientRect()
      burst(middle(element!), { n: 7, colors: ['#86a82c', '#35591a', '#c9e04a'], speed: 1.3, up: 0.2, life: 26, spread: width * 0.6 })
      float([middle(element!)[0], top + height * 0.2], '-1', 'bad', 0.8)
    }
    await nap(330)
  }
  // A new one beside one that was sick already: something jumped over.
  const jumps = rows.flatMap((row) =>
    row.flatMap((card, i) => {
      if (!isWorse(card) || amount(card.before, 'infected') > 0) return []
      const from = [row[i - 1], row[i + 1]].find((beside) => beside && amount(beside.before, 'infected') > 0)
      return from?.element && card.element ? [{ from: from.element, to: card.element }] : []
    }),
  )
  jumps.forEach((jump, i) =>
    later(i * 60, () => {
      glob(jump.from, jump.to)
      sound.gulp(i % 3)
    }),
  )
  if (jumps.length > 0) await nap(250 + jumps.length * 60)
  const fresh = worse.filter(({ before }) => amount(before, 'infected') === 0)
  set(next)
  if (fresh.length > 0) {
    sound.ooze()
    for (const { element, again } of fresh) splat(again?.() ?? element)
    await nap(360)
  }
  return next
}

/** A lump of ooze that arcs over from one card to another. */
function glob(from: Element, to: Element) {
  const [x, y] = onCanvas(middle(from))
  const [X, Y] = onCanvas(middle(to))
  const high = (9 * stage.u) / pixel()
  shot(240, (cx, k) => {
    for (let i = 0; i < 7; i++) {
      const q = Math.max(0, k - i * 0.05)
      dot(cx, x + (X - x) * q, y + (Y - y) * q - Math.sin(Math.PI * q) * high, 5 - i * 0.6, i % 2 ? '#567f22' : '#86a82c')
    }
  })
}
function splat(element: HTMLElement | null) {
  if (!element?.isConnected) return
  const ooze = layerOf(element, 'infected')
  if (ooze) move(ooze, [{ clipPath: 'circle(4% at 50% 45%)' }, { clipPath: 'circle(85% at 50% 45%)' }], 300, { easing: STEPS })
  burst(middle(element), { n: 16, colors: ['#567f22', '#86a82c', '#c9e04a', '#1c3310'], speed: 2.1, up: 0.9, life: 30, spread: element.getBoundingClientRect().width * 0.4 })
  kick(element.firstElementChild, 1.09, 200)
}

async function crumble(cards: Struck[]) {
  sound.fire()
  for (const [i, { element }] of cards.entries()) {
    if (!element) continue
    sound.burnt(i)
    move(element, [{ filter: 'brightness(2.4) sepia(.5)' }, { filter: 'brightness(.4)' }, { filter: 'none' }], 420, { easing: 'steps(7)' })
    burst(middle(element), { n: 26, colors: ['#ff9a1f', '#c21d0c', '#2a2024', '#5a4a48'], speed: 2.2, up: 1.4, g: 0.02, life: 40, spread: element.getBoundingClientRect().width * 0.8 })
    await nap(90)
  }
  await nap(130)
}

async function ignite(elements: HTMLElement[]) {
  sound.blaze()
  for (const element of elements) {
    const fire = layerOf(element, 'fiery')
    const { bottom, width, height } = element.getBoundingClientRect()
    if (fire) move(fire, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 340, { easing: STEPS })
    burst([middle(element)[0], bottom - height * 0.35], { n: 20, colors: ['#ffe27a', '#ff9a1f', '#f2560f'], speed: 1.7, up: 2.4, g: -0.02, life: 36, spread: width * 0.8 })
    await nap(80)
  }
  await nap(330)
}

interface Lash {
  from: HTMLElement
  to: HTMLElement
}
/** Which of your Sanguine cards reach which cards beside them. */
function inHand(hand: TableCard[], suit: Suit, touched: Struck[]): Lash[] {
  const isThirsty = (card: TableCard | undefined) => card !== undefined && !isBlind(card) && !isJoker(card) && card.suit === suit
  return touched.flatMap(({ before, element }) => {
    const at = hand.indexOf(before)
    return [hand[at - 1], hand[at + 1]].flatMap((beside) => {
      const from = isThirsty(beside) ? fanCard(keyOf(beside)) : null
      return from && element ? [{ from, to: element }] : []
    })
  })
}
/** A tentacle whips over from each Sanguine card to the cards beside it. */
async function lash(lashes: Lash[]) {
  const { u } = stage
  lashes.forEach(({ from, to }, i) => {
    const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()]
    const [x, y] = onCanvas([middle(from)[0], a.top + a.height * 0.42])
    const [X, Y] = onCanvas([middle(to)[0], b.top + b.height * 0.36])
    const unit = u / pixel()
    later(i * 45, () => {
      sound.whip()
      shot(330, (cx, k) => {
        const reach = k < 0.45 ? k / 0.45 : k > 0.7 ? (1 - k) / 0.3 : 1
        const arm = Array.from({ length: 34 }, (_, s) => {
          const along = (s / 33) * reach
          return [
            x + (X - x) * along,
            y + (Y - y) * along - Math.sin(Math.PI * along) * 6 * unit + Math.sin(along * 9 + k * 8) * 0.7 * unit,
            2.1 * (1 - along * 0.72) * unit,
          ] as const
        })
        for (const [px, py, w] of arm) dot(cx, px, py, w + 2, '#160205')
        for (const [px, py, w] of arm) dot(cx, px, py, w, '#6b0a14')
        for (const [px, py, w] of arm) dot(cx, px, py - w * 0.22, w * 0.5, '#a81222')
        arm.forEach(([px, py, w], s) => s % 4 === 1 && dot(cx, px, py + w * 0.25, Math.max(1, w * 0.34), '#ff3a3a'))
      })
    })
  })
  await nap(190 + Math.min(lashes.length, 8) * 45)
}

const HEX = ['#ff6ad5', '#c98aff', '#8f5bff', '#ffd0ff']
/** Runes fly out of a spot in every direction. */
export function runesOut([x, y]: readonly [number, number], wide: number) {
  const [cx0, cy0] = onCanvas([x, y])
  const far = wide / pixel()
  const runes = Array.from({ length: 15 }, (_, i) => ({ angle: (i / 15) * 6.283 + Math.random() * 0.4, out: 0.5 + Math.random() * 0.9, rows: RUNES[i % RUNES.length], color: HEX[i % 4] }))
  shot(620, (cx, k) => {
    const q = 1 - (1 - k) ** 3
    for (const { angle, out, rows, color } of runes) {
      if (k > 0.7 && Math.floor(k * 40) % 2) continue
      const px = cx0 + Math.cos(angle) * out * far * q
      const py = cy0 + Math.sin(angle) * out * far * 1.15 * q - k * 4
      cx.fillStyle = color
      rows.forEach((row, n) => [...row].forEach((dotted, i) => dotted === '#' && cx.fillRect(Math.round(px + i - row.length / 2), Math.round(py + n - 6), 1, 1)))
    }
  })
}
async function hex(element: HTMLElement, turn: () => void, isHurried: boolean) {
  const { width } = element.getBoundingClientRect()
  const flash = hold(document.createElement('i'), element)
  flash.className = 'hex-flash'
  move(flash, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)' }], 150, { easing: STEPS })
  sound.hexing()
  await nap(150)
  turn()
  const at = middle(element)
  runesOut(at, width * 1.1)
  ring(at, '#ff6ad5', 26, 3)
  burst(at, { n: 16, colors: ['#ff6ad5', '#c98aff', '#fff0ff'], speed: 2.4, up: 0.6, life: 26 })
  shake(0.8)
  move(flash, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.06)' }], 260, { easing: STEPS, fill: 'both' }).onfinish = () => drop(flash)
  kick(element.firstElementChild, 1.14, 240)
  await nap(isHurried ? 110 : 200)
}
