import { isJoker, type PlayingCard, type Rank } from '../../../engine/cards'
import type { LogEntry, Shown } from '../../../games/warot/log'
import { addMana, canPay, NO_MANA, spend, type Cost } from '../../../games/warot/mana'
import type { Change, Numbers } from '../../../games/warot/numbers'
import { costOf } from '../../../games/warot/tasks'
import type { Color, Mana, PerkId, TarotId } from '../../../games/warot/state'
import type { HeldCard, SeenCard, SeenPlayer } from '../../../games/warot/view'
import { PERKS, TAROTS } from '../../../data'
import { float, kick, poseOf, type Pose } from '../../feel/moves'
import { backOfCard, faceOfCard } from '../../feel/cards'
import { burst, ring, shot, SUIT_COLORS } from '../../feel/particles'
import { later, level, move, soft } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { colorOf, mySeat, personAt } from '../../table/people'
import type { Lane, Side, Spot as LanePlace, WarotScene } from '../tableData'

/** The colour of the player on that side. */
const seatOf = (side: Side) => (side === 'you' ? mySeat() : 1 - mySeat())
export const sideColor = (side: Side) => colorOf(seatOf(side))
/** A picture of a card that belongs to that side, or of its back while nobody may know which it is. */
export const pictureOf = (card: PlayingCard | null, side: Side) => (card ? faceOfCard(card, 'warot') : backOfCard(personAt(seatOf(side)).color))

export const laneOf = (side: Side, lane: LanePlace) => find(`[data-key="${side}-${lane}"]`)!
export const pileOf = (side: Side, kind: 'deck' | 'lost') => find(`[data-pile="${side}-${kind}"]`)
/** The part of a lane that holds the card, which turns over and shakes on its own. */
export const cardIn = (lane: HTMLElement) => lane.querySelector<HTMLElement>('.lane-tap')!
/** What the cards of somebody else come from: the last card in their hand, or their portrait where no hand shows. If you only watch, both are somebody else. */
export const theirHand = (side: Side = 'them'): Pose => {
  const from = theirCards(side).at(-1) ?? portraitOf(side)!
  const pose = poseOf(from)
  return { ...pose, y: Math.min(Math.max(pose.y, 0), window.innerHeight) }
}
export const theirCards = (side: Side = 'them') => [...(stage.element?.querySelectorAll<HTMLElement>(`.rival.${side} .rival-card`) ?? [])]
/** Null for your own side, where there is none. */
export const portraitOf = (side: Side) => find(`.rival.${side} .rival-portrait`)
export const inFan = () =>
  [...(stage.element?.querySelectorAll<HTMLElement>('.fan-area:not(.burn) .fan-card') ?? [])].sort((a, b) => Number(a.dataset.place) - Number(b.dataset.place))
/** Halfway between the two rows. */
export function tableMiddle(): Spot {
  const spots = [...(stage.element?.querySelectorAll('.lane:not(.sent)') ?? [])].map(middle)
  const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

/** The other player only learns that a perk was used. The mana that is gone says what it cost. */
const SECRET_COSTS: Cost[] = (['lamb', 'organize', 'commander', 'devouring'] as const).map(costOf)
/** Everything someone earned, in the order it happened. */
const earned = (news: LogEntry[], seat: number): Color[] =>
  news.flatMap((entry): Color[] => {
    if (entry.type === 'mana') return entry.seat === seat ? entry.colors : []
    if (entry.type === 'sacrifice') return entry.seat === seat ? entry.mana : []
    return entry.type === 'fight' || entry.type === 'reaped' || entry.type === 'blast' || entry.type === 'felled' ? entry.mana.filter((gained) => gained.seat === seat).map(({ color }) => color) : []
  })

export const FACE_DOWN: SeenCard = {
  card: null, numbers: null, perks: [], open: false, glowing: false, taunting: false, bomb: false, hidden: false, armed: false, lamb: false, was: null, two: null, shield: 0, shieldFrom: null,
  wounds: 0, frozen: 0, burning: false, scented: false, charged: false, raging: false, silent: false, shownBy: null,
}
/** A card in your hand before the Sun or the Moon has shown which one it picked. Of some ranks an orb shows every card, which has been seen already. */
export const unmarked = (held: HeldCard, lit: Rank[] = []): HeldCard =>
  (held.open && (isJoker(held.card) || !lit.includes(held.card.rank))) || held.hidden ? { ...held, open: false, hidden: false, numbers: null } : held

/** A card of theirs as it lies there for someone who cannot see it. */
const closed = (held: SeenCard): SeenCard => ({ ...held, card: null, numbers: null, perks: [], open: false, glowing: false, shownBy: null })

/** What happens by itself at the end of a turn: the smoke and the weather. The cards stay as they were until it is shown. */
type Nature = Extract<LogEntry, { type: 'weather' | 'shuffled' }>
const isNature = (entry: LogEntry): entry is Nature => entry.type === 'weather' || (entry.type === 'shuffled' && entry.by !== undefined)
const isSame = (a: PlayingCard | null, b: PlayingCard | null) => JSON.stringify(a) === JSON.stringify(b)
/** The numbers of a card without what a War item has just done to them. */
function withoutItem(now: Numbers | null, old: Numbers | null, item: string): Numbers | null {
  if (!now) return null
  const isFrom = ({ from }: Change) => from.by === 'item' && from.id === item
  const changes = [...now.changes.filter((change) => !isFrom(change)), ...(old?.changes.filter(isFrom) ?? [])]
  const sum = (which: 'attack' | 'defense') => changes.reduce((total, change) => total + change[which], now.start)
  return { start: now.start, attack: sum('attack'), defense: sum('defense'), changes }
}

/** Whatever kills cards. */
type Blow = Extract<LogEntry, { type: 'fight' | 'reaped' | 'bomb' | 'blast' | 'felled' }>
const isBlow = (entry: LogEntry): entry is Blow => ['fight', 'reaped', 'bomb', 'blast', 'felled'].includes(entry.type)
export const isEnded = ({ phase }: WarotScene) => phase === 'roundEnd' || phase === 'gameOver'
const keyOf = (seat: number, lane: Lane) => `${seat}-${lane}`

/** One show in progress. The table is put together step by step from the view before a move and the one after it. */
export type Telling = ReturnType<typeof tell>
export function tell(from: WarotScene, to: WarotScene, set: (scene: WarotScene) => void) {
  const news = to.log.slice(from.log.length)
  let scene: WarotScene = from
  let isOver = false
  /** Everyone's mana, up to what has been shown. */
  let purses: Mana[] = from.players.map(({ mana }) => mana)
  const sideOf = (seat: number): Side => (seat === to.you ? 'you' : 'them')
  const isMine = (seat: number) => seat === to.you && !to.watching
  const show = (next: WarotScene) => {
    // The table has moved on: mana that is still in the air changes nothing any more.
    if (isOver) return
    scene = next
    set(next)
  }
  const withPlayer = (view: WarotScene, seat: number, change: (player: SeenPlayer) => Partial<SeenPlayer>): WarotScene => ({
    ...view,
    players: view.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
  })
  const withLane = (view: WarotScene, seat: number, lane: Lane, held: SeenCard | null) =>
    withPlayer(view, seat, ({ lanes }) => ({ lanes: lanes.map((old, i) => (i === lane ? held : old)) }))
  const withPurses = (view: WarotScene): WarotScene => ({ ...view, players: view.players.map((player, seat) => ({ ...player, mana: purses[seat] })) })

  /** A card that was in a lane at some moment between the two views, as it could be seen there. */
  const inBetween = (seat: number, lane: Lane, card: PlayingCard | null, numbers: Numbers | null = null): SeenCard => {
    const old = from.players[seat].lanes[lane] ?? (isMine(seat) ? from.hand.find((held) => JSON.stringify(held.card) === JSON.stringify(card)) : null) ?? FACE_DOWN
    return isMine(seat) || old.card ? { ...old, card, numbers: numbers ?? old.numbers } : old
  }
  /** What a spell left in the lanes: another card, or none at all where the wind blew it away. */
  const castOn = (view: WarotScene, { spell, hits, changed = [] }: Extract<LogEntry, { type: 'cast' }>) => {
    const blown = spell === 'windbolt' ? hits : []
    const gone = blown.reduce((now, { seat, lane }) => withLane(now, seat, lane, null), view)
    return changed.reduce((now, { seat, lane, to: card }) => (lane === null ? now : withLane(now, seat, lane, inBetween(seat, lane, card))), gone)
  }
  /** Once a round is over the lanes are empty. Until that is shown, they are as they were. */
  const last = !isEnded(to)
    ? to
    : news.reduce(
        (view, entry) => {
          if (entry.type === 'play') return withLane({ ...view, hand: view.hand.filter(({ key }) => to.hand.some((held) => held.key === key) || !isMine(entry.seat)) }, entry.seat, entry.lane, inBetween(entry.seat, entry.lane, entry.card))
          if (entry.type === 'perk' && entry.perk?.id === 'backup' && entry.lane !== null) return withLane(view, entry.seat, entry.lane, inBetween(entry.seat, entry.lane, entry.cards[0].card))
          if (entry.type === 'ability' && entry.ability === 'two') return withLane(view, entry.seat, entry.lane, inBetween(entry.seat, entry.lane, entry.became ?? null))
          if (entry.type === 'cast') return castOn(view, entry)
          return view
        },
        { ...to, hand: from.hand, players: from.players },
      )
  /** Fights and blasts that still have to be shown. The cards they take stay where they are until then. */
  const waiting = new Set(news.filter(isBlow))
  const beforeBlows = (view: WarotScene): WarotScene => {
    let next = view
    for (const blow of [...waiting].reverse()) {
      const gone: Shown[] = blow.type === 'bomb' ? [{ seat: blow.seat, lane: blow.lane, card: blow.card.card, lost: true }] : blow.lost
      for (const { seat, lane, card, numbers, back, under } of gone) {
        if (typeof lane !== 'number') continue
        next = withLane(next, seat, lane, inBetween(seat, lane, card, numbers))
        if (isEnded(to)) continue
        if (under) next = withPlayer(next, seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
        else if (!back) next = withPlayer(next, seat, ({ lost }) => ({ lost: lost.slice(0, -1) }))
        else {
          next = withPlayer(next, seat, ({ cardsInHand }) => ({ cardsInHand: cardsInHand - 1 }))
          if (isMine(seat)) next = { ...next, hand: next.hand.slice(0, -1) }
        }
      }
    }
    return next
  }
  const unseen = new Set(news.filter(isNature))
  /** The cards as they lay before the smoke mixed them: as before this move, apart from what it did to them. */
  function beforeSmoke(view: WarotScene, smoke: Extract<Nature, { type: 'shuffled' }>): WarotScene {
    const { seat } = smoke
    const now = [...view.players[seat].lanes]
    let lanes = from.players[seat].lanes.map((held) => {
      // Your own cards can be told apart, so they are as they are now.
      const at = held?.card ? now.findIndex((other) => other && isSame(other.card, held.card)) : -1
      return at < 0 ? held : now.splice(at, 1, null)[0]
    })
    for (const entry of news.slice(0, news.indexOf(smoke))) {
      if (entry.type === 'play' && entry.seat === seat) lanes = lanes.with(entry.lane, inBetween(seat, entry.lane, entry.card))
      else if (entry.type === 'cast') ({ lanes } = castOn({ ...view, players: view.players.map((player) => ({ ...player, lanes })) }, { ...entry, hits: entry.hits.filter((hit) => hit.seat === seat), changed: entry.changed?.filter((one) => one.seat === seat) }).players[seat])
      else if (isBlow(entry) && !waiting.has(entry) && entry.type !== 'bomb') for (const dead of entry.lost) if (dead.seat === seat && typeof dead.lane === 'number') lanes = lanes.with(dead.lane, null)
    }
    return withPlayer(view, seat, () => ({ lanes }))
  }
  const beforeWeather = (view: WarotScene, { item, struck, changed = [] }: Extract<Nature, { type: 'weather' }>): WarotScene => {
    let next = view
    for (const { seat, lane } of struck) {
      const now = next.players[seat].lanes[lane]
      const old = from.players[seat].lanes[lane]
      const swapped = changed.find((one) => one.seat === seat && one.lane === lane)
      if (swapped) {
        next = withLane(next, seat, lane, old && isSame(old.card, swapped.from) ? old : inBetween(seat, lane, swapped.from))
        if (!isMine(seat)) continue
        // The card that was blown back has not reached your hand yet, and the other one is still in it.
        const had = new Set(from.hand.map(({ key }) => key))
        const has = new Set(to.hand.map(({ key }) => key))
        const gone = from.hand.find((held) => !has.has(held.key) && isSame(held.card, swapped.to))
        const came = next.hand.find((held) => !had.has(held.key) && isSame(held.card, swapped.from))
        next = { ...next, hand: [...next.hand.filter((held) => held !== came), ...(gone ? [gone] : [])] }
      } else if (now && item === 'holy') {
        // Until the light falls on it a card of theirs lies face down, and yours has not been seen.
        const isKnown = isMine(seat) || (old !== null && old.card !== null)
        const before = { ...now, open: false, glowing: false, numbers: withoutItem(now.numbers, old?.numbers ?? null, item), shownBy: old?.shownBy ?? null }
        next = withLane(next, seat, lane, isKnown ? before : closed(before))
      } else if (now) {
        const was = old && isSame(old.card, now.card) ? old : null
        next = withLane(next, seat, lane, { ...now, numbers: withoutItem(now.numbers, was?.numbers ?? null, item), frozen: was?.frozen ?? 0, burning: was?.burning ?? false, charged: was?.charged ?? false })
      }
    }
    return next
  }
  const beforeNature = (view: WarotScene): WarotScene =>
    isEnded(to) ? view : [...unseen].reverse().reduce((next, entry) => (entry.type === 'weather' ? beforeWeather(next, entry) : beforeSmoke(next, entry)), view)

  /** Shields that are new, or that something hits: they change when that is shown. Not those of cards that changed places. */
  let shields: Record<string, number> = {}
  last.players.forEach(({ lanes }, seat) => {
    if (news.some((entry) => entry.type === 'shuffled' && entry.seat === seat)) return
    lanes.forEach((held, lane) => {
      const before = from.players[seat].lanes[lane]
      if (held && before && held.shield > before.shield) shields[keyOf(seat, lane)] = before.shield
    })
  })
  for (const entry of news) {
    if (entry.type === 'bomb') for (const { lane, value } of entry.shields) shields[keyOf(1 - entry.seat, lane)] = value
    if (entry.type === 'fight' && entry.shield) shields[keyOf(entry.sides[1].seat, entry.sides[1].lane as Lane)] = entry.shield.value
  }

  /** Cards of theirs that one of your perks has found. They lie face down until they turn over, which only you see. */
  const found = new Set(
    to.players.flatMap(({ lanes }, seat) => lanes.flatMap((held, lane) => (held?.shownBy && !isSame(held.card, from.players[seat].lanes[lane]?.card ?? null) ? [keyOf(seat, lane)] : []))),
  )
  /** A card that Hunter has just left for another one. It stays open until that one turns over, and then they turn together. */
  const left = new Map(
    found.size === 0 || news.some(({ type }) => !['play', 'turn', 'mana', 'perk'].includes(type))
      ? []
      : to.players.flatMap(({ lanes }, seat) =>
          lanes.flatMap((held, lane): [string, SeenCard][] => {
            const old = from.players[seat].lanes[lane]
            return old?.shownBy && held && !held.card && !news.some((entry) => 'lane' in entry && entry.seat === seat && entry.lane === lane) ? [[keyOf(seat, lane), old]] : []
          }),
        ),
  )
  const asSpied = (held: SeenCard, key: string): SeenCard => {
    const old = left.get(key)
    if (old) return { ...held, card: old.card, numbers: old.numbers, perks: old.perks, shownBy: old.shownBy }
    return held.shownBy && found.has(key) ? closed(held) : held
  }
  const beforeFound = (view: WarotScene): WarotScene =>
    found.size === 0 ? view : { ...view, players: view.players.map((player, seat) => ({ ...player, lanes: player.lanes.map((held, lane) => held && asSpied(held, keyOf(seat, lane))) })) }

  /** How things now stand, apart from what is still to come. */
  const outcome = (more: Partial<WarotScene> = {}): WarotScene => ({ ...beforeFound(beforeNature(beforeBlows(withPurses(last)))), shields, say: '', actions: [], pending: null, ...more })
  const change = (more: Partial<WarotScene>) => show({ ...scene, ...more })
  return {
    from,
    to,
    news,
    sideOf,
    /** The cards on that side are your own, so you see them all the time. Never, if you only watch. */
    isMine,
    scene: () => scene,
    end: () => void (isOver = true),
    /** Puts something else on the table. */
    show,
    change,
    /** Turns cards up for both to see. */
    look: (cards: Shown[], more: Partial<WarotScene> = {}) => change({ pending: { type: 'look', seats: [], why: 'fight', shown: cards }, ...more }),
    player: (seat: number, make: (player: SeenPlayer) => Partial<SeenPlayer>) => show(withPlayer(scene, seat, make)),
    lane: (seat: number, lane: Lane, held: SeenCard | null) => show(withLane(scene, seat, lane, held)),
    /** A card reaches the discard pile. */
    bury: (seat: number, card: PlayingCard | null) => show(withPlayer(scene, seat, ({ lost }) => ({ lost: [...lost, card] }))),
    /** A shield changes. Without a value it is as strong as it now is. */
    shield(seat: number, lane: Lane, value?: number) {
      const { [keyOf(seat, lane)]: _, ...others } = shields
      shields = value === undefined ? others : { ...others, [keyOf(seat, lane)]: value }
      change({ shields })
    },
    /** Lanes whose shield has gone up without that having been shown. */
    risen: () => Object.keys(shields).flatMap((key) => {
      const [seat, lane] = key.split('-').map(Number)
      return (last.players[seat].lanes[lane]?.shield ?? 0) > shields[key] ? [{ seat, lane }] : []
    }),
    outcome,
    /** The cards that your perks have found turn over now, and the one they have left. Says which they are. */
    spot: () => {
      const spots = [...found, ...left.keys()].map((key) => key.split('-').map(Number)).map(([seat, lane]) => ({ seat, lane }))
      found.clear()
      left.clear()
      if (spots.length > 0) change({ players: outcome().players })
      return spots
    },
    /** This fight or blast, or what the weather did, has been shown. */
    done: (entry: LogEntry) => {
      if (isBlow(entry)) waiting.delete(entry)
      else if (isNature(entry)) unseen.delete(entry)
    },
    pay: (seat: number, cost: Cost = {}) => {
      purses = purses.map((mana, i) => (i === seat ? spend(mana, cost) : mana))
      show(withPurses(scene))
    },
    /** Mana that is gone: so much of each colour. */
    spent(seat: number, { red, blue, white }: Mana) {
      purses = purses.map((mana, i) => (i === seat ? { red: mana.red - red, blue: mana.blue - blue, white: mana.white - white } : mana))
      show(withPurses(scene))
    },
    /** Pays for something without knowing what it was: whatever makes the mana come out right. */
    paySecret(seat: number, after: LogEntry) {
      const later = earned(news.slice(news.indexOf(after)), seat)
      const fits = (cost: Cost) => JSON.stringify(later.reduce((mana, color) => addMana(mana, color, to.settings.mana), spend(purses[seat], cost))) === JSON.stringify(to.players[seat].mana)
      const cost = SECRET_COSTS.find((each) => canPay(purses[seat], each) && fits(each))
      purses = purses.map((mana, i) => (i === seat && cost ? spend(mana, cost) : mana))
      show(withPurses(scene))
    },
    /** Nobody has any mana as a round begins. */
    emptyPurses: () => void (purses = purses.map(() => NO_MANA)),
    /** Mana flies to someone's bar from wherever it was earned. */
    gain(seat: number, color: Color, at: Spot | null) {
      const mana = addMana(purses[seat], color, to.settings.mana)
      purses = purses.map((held, i) => (i === seat ? mana : held))
      const land = () => {
        show(withPlayer(scene, seat, () => ({ mana })))
        const held = mana.red + mana.blue + mana.white
        const orb = find(`[data-mana="${sideOf(seat)}"]`)?.querySelectorAll('img')[held - 1]
        kick(orb ?? null, 1.5, 260)
        return held
      }
      const bar = find(`[data-mana="${sideOf(seat)}"]`)
      if (!at || !bar || !level()) return void land()
      const goal = middle(bar)
      for (let i = 0; i < 5; i++) later(i * 34, () => spark(at, goal, MANA_COLORS[color][i % 2]))
      later(430, () => {
        sound.mana(color, land())
        burst(goal, { n: 8, colors: MANA_COLORS[color], speed: 1.3, up: 0.4, life: 18 })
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

/** Where a card was in the fan, before it left. */
export function handPose({ from, to }: Telling): Pose | null {
  const now = new Set(to.hand.map(({ key }) => key))
  const gone = from.hand.find(({ key }) => !now.has(key))
  const element = gone && find(`[data-card="${CSS.escape(gone.key)}"]`)
  return element ? poseOf(element) : null
}

const PERK_WORDS = new Map(PERKS.map((perk) => [perk.id, perk]))
/** A perk does something to a card: a ring and sparks in the colour of its suit, a flash, and its name. */
export function flare(element: HTMLElement, id: PerkId, text?: string) {
  const { suit, name } = PERK_WORDS.get(id)!
  const color = SUIT_COLORS[suit]
  const at = middle(element)
  const { top, height } = element.getBoundingClientRect()
  sound.magic()
  ring(at, color, 42, 3)
  burst(at, { n: 18, colors: [color, '#fff'], speed: 2.2, up: 0.8, life: 26, spread: element.offsetWidth * 0.6 })
  if (level()) move(cardIn(element), [{ filter: 'brightness(1.9)' }, { filter: 'none' }], 300, { easing: 'steps(6)' })
  float([at[0], top + height * 0.3], text ?? name, 'fx', 0.95)
}
