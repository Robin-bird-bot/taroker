import type { PlayingCard } from '../../../engine/cards'
import { addMana, NO_MANA, spend, type Cost } from '../../../games/warot/mana'
import type { Color, Mana, TarotId } from '../../../games/warot/state'
import type { SeenCard, SeenPlayer } from '../../../games/warot/view'
import { TAROTS } from '../../../data'
import { kick, poseOf, type Pose } from '../../feel/moves'
import { burst, ring, shot } from '../../feel/particles'
import { later, level, move, soft } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { Lane, Side, Spot as LanePlace, WarotScene } from '../tableData'

/** You are purple, Ash is orange. */
export const LINES: Record<Side, string> = { you: '#b98aff', them: '#e8843c' }

export const laneOf = (side: Side, lane: LanePlace) => find(`[data-key="${side}-${lane}"]`)!
export const pileOf = (side: Side, kind: 'deck' | 'lost') => find(`[data-pile="${side}-${kind}"]`)
/** The part of a lane that holds the card, which turns over and shakes on its own. */
export const cardIn = (lane: HTMLElement) => lane.querySelector<HTMLElement>('.lane-tap')!
/** What the other player's cards come from: the last card in their hand, or their portrait where no hand shows. */
export const theirHand = (): Pose => {
  const from = theirCards().at(-1) ?? find('.rival-portrait')!
  const pose = poseOf(from)
  return { ...pose, y: Math.max(pose.y, 0) }
}
export const theirCards = () => [...(stage.element?.querySelectorAll<HTMLElement>('.rival-card') ?? [])]
export const inFan = () =>
  [...(stage.element?.querySelectorAll<HTMLElement>('.fan-area:not(.burn) .fan-card') ?? [])].sort((a, b) => Number(a.dataset.place) - Number(b.dataset.place))
/** Halfway between the two rows. */
export function tableMiddle(): Spot {
  const spots = [...(stage.element?.querySelectorAll('.lane:not(.sent)') ?? [])].map(middle)
  const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

/** One show in progress. The table is put together step by step from the view before a move and the one after it. */
export type Telling = ReturnType<typeof tell>
export function tell(from: WarotScene, to: WarotScene, set: (scene: WarotScene) => void) {
  let scene: WarotScene = from
  let isOver = false
  /** Everyone's mana, up to what has been shown. */
  let purses: Mana[] = from.players.map(({ mana }) => mana)
  const sideOf = (seat: number): Side => (seat === to.you ? 'you' : 'them')
  const show = (next: WarotScene) => {
    // The table has moved on: mana that is still in the air changes nothing any more.
    if (isOver) return
    scene = next
    set(next)
  }
  const withPlayer = (seat: number, change: (player: SeenPlayer) => Partial<SeenPlayer>): WarotScene => ({
    ...scene,
    players: scene.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
  })
  const withPurses = (view: WarotScene): WarotScene => ({ ...view, players: view.players.map((player, seat) => ({ ...player, mana: purses[seat] })) })
  return {
    from,
    to,
    sideOf,
    scene: () => scene,
    end: () => void (isOver = true),
    /** Puts something else on the table. */
    show,
    change: (change: Partial<WarotScene>) => show({ ...scene, ...change }),
    player: (seat: number, change: (player: SeenPlayer) => Partial<SeenPlayer>) => show(withPlayer(seat, change)),
    lane: (seat: number, lane: Lane, held: SeenCard | null) => show(withPlayer(seat, ({ lanes }) => ({ lanes: lanes.map((old, i) => (i === lane ? held : old)) }))),
    /** A card reaches the discard pile. */
    bury: (seat: number, card: PlayingCard | null) => show(withPlayer(seat, ({ lost }) => ({ lost: [...lost, card] }))),
    shield: (seat: number, lane: Lane, value: number) => show({ ...scene, shields: { ...scene.shields, [`${seat}-${lane}`]: value } }),
    /** How things now stand, apart from mana that is still to come. */
    outcome: (more: Partial<WarotScene> = {}): WarotScene => ({ ...withPurses(to), say: '', actions: [], pending: null, ...more }),
    pay: (seat: number, cost: Cost = {}) => {
      purses = purses.map((mana, i) => (i === seat ? spend(mana, cost) : mana))
      show(withPurses(scene))
    },
    /** Nobody has any mana as a round begins. */
    emptyPurses: () => void (purses = purses.map(() => NO_MANA)),
    /** Mana flies to someone's bar from wherever it was earned. */
    gain(seat: number, color: Color, at: Spot | null) {
      const mana = addMana(purses[seat], color)
      purses = purses.map((held, i) => (i === seat ? mana : held))
      const land = () => {
        show(withPlayer(seat, () => ({ mana })))
        const held = mana.red + mana.blue + mana.white
        const orb = find(`[data-mana="${sideOf(seat)}"]`)?.querySelectorAll('img')[held - 1]
        kick(orb ?? null, 1.5, 260)
        return held
      }
      const bar = find(`[data-mana="${sideOf(seat)}"]`)
      if (!at || !bar || !level()) return void land()
      const to = middle(bar)
      for (let i = 0; i < 5; i++) later(i * 34, () => spark(at, to, MANA_COLORS[color][i % 2]))
      later(430, () => {
        sound.mana(color, land())
        burst(to, { n: 8, colors: MANA_COLORS[color], speed: 1.3, up: 0.4, life: 18 })
      })
    },
  }
}
const MANA_COLORS: Record<Color, string[]> = { red: ['#ff5a4a', '#ffb4a0'], blue: ['#4a90ff', '#b4d6ff'], white: ['#fff', '#d9d2ec'] }

/** A bright little thing flies in a curve from one place to another. */
export function spark(from: Spot, to: Spot, color: string) {
  const [[x0, y0], [x1, y1]] = [onCanvas(from), onCanvas(to)]
  const bent = (Math.random() - 0.5) * 60
  shot(400, (cx, k) => {
    for (let i = 0; i < 6; i++) {
      const q = Math.max(0, soft(k) - i * 0.03)
      const high = Math.sin(Math.PI * q)
      dot(cx, x0 + (x1 - x0) * q + bent * high, y0 + (y1 - y0) * q - 22 * high, Math.max(1, 4 - i * 0.6), i ? color : '#fff')
    }
  })
}
export const sparks = (from: Spot | null, to: Spot | null, colors: string[], n = 6) => {
  if (from && to && level()) for (let i = 0; i < n; i++) later(i * 26, () => spark(from, to, colors[i % colors.length]))
}

const FRAMES = new Map(TAROTS.warot.map(({ id, colors }) => [id, colors.line ?? '#f2b632']))
export const lineOf = (id: TarotId) => FRAMES.get(id) ?? '#f2b632'
/** A Tarot beside the table. */
export const ownedTarot = (side: Side, id: TarotId) => find(`.shelf.${side} [data-owned="${id}"]`)
/** A Tarot lights up. Gives back where it is. */
export function light(side: Side, id: TarotId): Spot | null {
  const tarot = ownedTarot(side, id)
  if (!tarot) return null
  const at = middle(tarot)
  if (level()) {
    move(tarot, [{ filter: 'brightness(1)', scale: 1 }, { filter: 'brightness(1.9)', scale: 1.16, offset: 0.3 }, { filter: 'brightness(1)', scale: 1 }], 460, { easing: 'ease-out' })
    ring(at, lineOf(id), tarot.offsetWidth / 2, 2)
    sound.glow()
  }
  return at
}
