import type { Screen, Shape } from '../../table/screen'
import type { Side } from '../tableData'

/*
 * Where everything on Warot's table goes. All numbers are in u, from the top left corner.
 * The table holds only the battlefield. Portraits, piles, and later items and Tarots sit around it.
 */

interface Sizes {
  /** The table's edges, measured in from the screen's. */
  top: number
  bottom: number
  side: number
  /** From one lane to the next, and the most room all of them get. With a fourth lane they move closer together. */
  pitch: number
  across: number
  /** Room between the table's edge and the cards, at the opponent's side and at yours. */
  above: number
  below: number
  /** The widest a card gets, and the least space between the two rows. */
  card: number
  between: number
  /** How much further in your own row sits, so a fan at rest never touches it. */
  lift: number
  /** The line across the middle. */
  line: number
  portrait: number
  /** A card in the opponent's hand. */
  back: number
  pile: number
  /** A Tarot beside the table, and how far one is from the next: yours, and the opponent's. */
  tarot: Record<Side, [width: number, step: number]>
  /** One orb of mana, on each side. */
  orb: Record<Side, number>
  /** A spell on the other side of the table, and one that lies open. */
  tome: Record<Side, [width: number, step: number]>
  openTome: number
}
const SIZES: Record<Shape, Sizes> = {
  computer: {
    top: 16, bottom: 20, side: 25, pitch: 18.6, across: 93, above: 3.6, below: 3.6, card: 14, between: 9.6, lift: 4.6, line: 80, portrait: 16.76, back: 8, pile: 8.4,
    tarot: { you: [8.4, 9], them: [7, 7.5] }, orb: { you: 2.8, them: 2.3 }, tome: { you: [10, 10.6], them: [7, 7.5] }, openTome: 21,
  },
  sideways: {
    top: 9.8, bottom: 9.6, side: 20, pitch: 11.6, across: 66, above: 2.1, below: 2.1, card: 9.4, between: 2.6, lift: 0, line: 58, portrait: 9.95, back: 5.4, pile: 5,
    tarot: { you: [5.2, 5.7], them: [5.2, 5.7] }, orb: { you: 2.1, them: 1.8 }, tome: { you: [6.2, 6.7], them: [5, 5.5] }, openTome: 15,
  },
  upright: {
    top: 16.4, bottom: 28, side: 0.4, pitch: 14.8, across: 50.4, above: 2.6, below: 2.4, card: 13, between: 4, lift: 0, line: 44, portrait: 11.9, back: 5, pile: 5,
    tarot: { you: [4.8, 5.2], them: [4.8, 5.2] }, orb: { you: 2.8, them: 2.1 }, tome: { you: [5.5, 5.85], them: [4.6, 5] }, openTome: 17,
  },
}

/** For whoever only watches. There is no hand below, so both sides are alike and the cards are larger. */
const WATCHED: Record<Shape, Partial<Sizes>> = {
  computer: { bottom: 17, above: 2.6, below: 2.6, card: 16, between: 4, lift: 0, back: 7.4 },
  sideways: { top: 10, bottom: 10.4, above: 1.4, below: 1.4, card: 10, between: 1.6, back: 4.8 },
  upright: { top: 17, bottom: 19.5, side: 1.2, pitch: 15.6, above: 2.4, below: 2.4, card: 13.4, between: 5 },
}

/** How far the table's edges are from those of the screen, for something else that lies on it. */
export const edgesOf = (shape: Shape): Pick<Sizes, 'top' | 'bottom' | 'side'> => SIZES[shape]

export interface Box {
  left: number
  top: number
  width: number
  height?: number
}

export interface Places extends Sizes {
  /** How wide a card in play is. */
  width: number
  /** How many lanes the table is wide: as many as the player with the most has. */
  lanes: number
  lane: (side: Side, lane: number) => Box
  /** Under a lane that the Tower struck. */
  struck: (side: Side, lane: number) => Box
  /** Where the card goes that Justice sends: beside its player's lanes, or in front of them where there is no room. */
  extra: (side: Side) => Box
  /** A card in play with its middle here. */
  around: (middle: { x: number; y: number }) => Box
  /** One of the shaded columns. */
  column: (lane: number) => Box
  /** How far down the middle between the two rows is. */
  middle: number
  /** Decks and lost cards, to the right of the table. Upright, only yours, below it. */
  pileAt: (side: Side, kind: 'deck' | 'lost') => Box | null
  /** A card in the opponent's hand, behind their portrait. Null upright, where only a number shows. In a watched round, in front of both portraits. */
  backAt: (index: number, count: number, side: Side) => (Box & { angle: number }) | null
  tarots: (side: Side) => Box
  mana: (side: Side) => Box
  /** So many spells in a row. Null where there is no room for them: upright, in a round that you only watch. */
  tomes: (side: Side, slots: number) => (Box & { tome: number; gap: number }) | null
  /** The spell that lies open beside the table. */
  reading: Box
  /** Plans and orbs at work lie at the edge of the table, each on its owner's half. */
  planAt: (side: Side, index: number, count: number) => Box
  /** Banners stand on both sides of their owner. `hasPlans`: there is a sign beside the first one. */
  bannerAt: (side: Side, index: number, count: number, hasPlans: boolean) => Box & { angle: number; isBehind: boolean }
  /** What a Battlefield covers, and how far down it the two halves meet, from 0 to 1. */
  ground: Box & { height: number; split: number }
  /** Its name, and where that lies if it only covers one half. */
  groundName: (part: 'all' | 'top' | 'low') => { left: number; top: number }
  /** Cards of the other player that everybody can see, where their hand is only a number. */
  openAt: (index: number) => Box | null
}

/** How high a banner is for its width, and a plan's sign. */
const BANNER = 116 / 72
const SIGN = 0.867
/** How wide somebody's picture is for its height. */
const PERSON = 102 / 88
/** Where the buttons beside the table end, on a computer. */
const BUTTONS = 26.6
/** From the table's edge to a Battlefield: the table's own line. */
const FRAME = 0.62

/** Between two orbs, as in the stylesheet. */
const ORB_GAP = 0.35

export function placesFor({ shape, width: across, height }: Screen, lanes = 3, isWatched = false, mostMana = 4): Places {
  const size = { ...SIZES[shape], ...(isWatched && WATCHED[shape]) }
  const { top, bottom, above, below, card, between, lift, portrait, back, pile } = size
  const pitch = Math.min(size.pitch, size.across / lanes)
  const middleX = across / 2
  const start = top + above
  const end = height - bottom - below
  const width = Math.min(card, (end - start - between) / 2.8, pitch * 0.9)
  const rows = { them: start, you: end - width * 1.4 - lift }
  /** The middle of a lane. */
  const center = (lane: number) => middleX + (lane - (lanes - 1) / 2) * pitch
  const middle = (rows.them + width * 1.4 + rows.you) / 2
  // Beside the last lane, if it still lies on the table there.
  const beside = center(lanes) + width / 2 < across - size.side - 1
  const edge = Math.min(1.25, (pitch - width) / 2)
  const from = {
    computer: { you: { tarots: [115, height - 19.2], mana: [121.4, height - 23.6] }, them: { tarots: [119.6, 1.6], mana: [121.4, 15.6] } },
    sideways: { you: { tarots: [89.6, height - 12.4], mana: [89.6, height - 15.1] }, them: { tarots: [89.6, 0.8], mana: [89.6, 10.7] } },
    upright: { you: { tarots: [35.6, height - 20.6], mana: [35.6, height - 24.4] }, them: { tarots: [35.6, 1.6], mana: [35.6, 11.2] } },
  }[shape]
  if (isWatched) {
    // As at the other side, the other way up.
    const tall = 1.65 * size.tarot.them[0]
    size.tarot = { ...size.tarot, you: size.tarot.them }
    size.orb = { ...size.orb, you: size.orb.them }
    const { tarots: [left, top], mana: [orbs, under] } = from.them
    from.you = { tarots: [left, height - top - tall - 1.4], mana: [orbs, height - under - size.orb.them - 1.4] }
  }
  const at = ([left, top]: number[], width: number): Box => ({ left, top, width })
  const shelf = (side: Side) => at(from[side].tarots, size.tarot[side][1] * 2 + size.tarot[side][0])
  // More mana than usual is never wider than the Tarots beside it. On a computer it also stays off the battlefield.
  const gaps = (mostMana - 1) * ORB_GAP
  const firstOrb = (side: Side) => Math.max(shelf(side).left, shape === 'computer' ? across - size.side + 1 : 0)
  const orb = (side: Side) => Math.min(size.orb[side], (shelf(side).left + shelf(side).width - firstOrb(side) - gaps) / mostMana)
  size.orb = { you: orb('you'), them: orb('them') }
  const isUpright = shape === 'upright'
  const isComputer = shape === 'computer'
  const inner = across - 2 * size.side
  /** Open ground on the table beside the lanes, on each side. */
  const open = center(0) - width / 2 - size.side
  // Sideways three of each player lie below each other.
  const sign = isComputer ? 8.6 : isUpright ? 5.6 : Math.min(lanes > 4 ? 4.4 : 6.4, (height - bottom - middle) / 2.85)
  const signs = isComputer ? 0 : 6.6
  const table = { top: top + FRAME, height: height - top - bottom - 2 * FRAME }
  return {
    ...size,
    pitch,
    width,
    lanes,
    lane: (side, lane) => ({ left: center(lane) - width / 2, top: rows[side], width, height: width * 1.4 }),
    struck: (side, lane) => ({ left: center(lane) - width / 2 - edge, top: rows[side] - edge, width: width + 2 * edge, height: width * 1.4 + 2 * edge }),
    extra: (side) => (beside ? { left: center(lanes) - width / 2, top: rows[side], width, height: width * 1.4 } : { left: middleX - width / 2, top: middle - width * 0.7, width, height: width * 1.4 }),
    around: ({ x, y }) => ({ left: x - width / 2, top: y - width * 0.7, width, height: width * 1.4 }),
    tarots: shelf,
    mana: (side) => {
      const box = at(from[side].mana, size.orb[side] * mostMana + gaps)
      const last = shelf(side).left + shelf(side).width - box.width
      return { ...box, left: isWatched ? last : Math.min(box.left, Math.max(last, firstOrb(side))) }
    },
    tomes: (side, slots) => {
      if (isWatched && shape === 'upright') return null
      const isMine = side === 'you' && !isWatched
      const [wide, step] = size.tome[isMine ? 'you' : 'them']
      const gap = step - wide
      // Yours are as large as they can be beside your hand. With five lanes your banners stand there as well.
      const room = { computer: open < 11 ? 24.6 : 36, sideways: 23, upright: 17.2 }[shape]
      // With the Hierophant theirs are smaller upright, so that nothing beside them has to move.
      const tome = isMine ? Math.min(wide, (room - (slots - 1) * gap) / slots) : shape === 'upright' && slots > 3 ? wide * 0.74 : wide
      const left = { computer: 2.6, sideways: 1.8, upright: 1.4 }[shape]
      const own = height - { computer: isWatched ? 6.8 : 4, sideways: isWatched ? 1.2 : 0.8, upright: 13.9 }[shape] - 1.4 * tome
      // What the button for the way out leaves free.
      const theirs = { computer: isWatched ? 8.4 : 1.6, sideways: isWatched ? 6.6 : 1, upright: 2 }[shape]
      return { left, top: side === 'you' ? own : theirs, width: slots * tome + (slots - 1) * gap, tome, gap }
    },
    reading: {
      left: { computer: 2.2, sideways: 1.8, upright: 1.4 }[shape],
      top: Math.max(0.6, { computer: height - 26.6 - size.openTome * 1.4, sideways: height - 9.7 - size.openTome * 1.4, upright: height - 26.4 }[shape]),
      width: size.openTome,
    },
    planAt: (side, index, count) => {
      const box = { width: sign, height: sign * SIGN }
      const along = index * (sign + 0.4)
      if (isUpright) return { ...box, left: side === 'you' ? size.side + 0.6 + along : across - size.side - sign - 0.6 - along, top: middle - box.height / 2 }
      const left = isComputer ? size.side - sign - 2.2 : size.side + (sign < 5 ? 0.5 : 1.2)
      const step = sign * (isComputer ? 0.9 : 0.95)
      const first = rows[side] + width * 0.7 - box.height / 2 - ((count - 1) / 2) * step
      // On a computer the buttons are above them, and there is room for three of each player below those.
      if (isComputer) return { ...box, left, top: Math.max(first, BUTTONS + (side === 'you' ? 3 * step : 0)) + index * step }
      // On a phone each player's stay on their own half.
      return { ...box, left, top: (side === 'you' ? Math.max(first, middle) : Math.min(first, middle - count * step)) + index * step }
    },
    bannerAt: (side, index, count, hasPlans) => {
      const isBehind = index === 2
      const at = (width: number, left: number, top: number, angle = 0) => ({ width, left, top, height: width * BANNER, angle, isBehind })
      if (isUpright) {
        // In the open ground between the two rows. On a short screen there is too little of it: then they stand beside the cards,
        // one above the other, and with more lanes than usual off the table, beside the buttons.
        const gap = rows.you - rows.them - width * 1.4
        const roomy = Math.min(7.2, (gap - sign * SIGN - 1.6) / 2 / BANNER)
        if (roomy > 5.8) return at(roomy, across - size.side - (index + 1) * roomy * 0.93 - 0.8, side === 'you' ? rows.you - roomy * BANNER - 0.6 : rows.them + width * 1.4 + 0.9)
        if (open > 3.8) {
          // Three of them have to end above the plans in the middle.
          const wide = Math.min(count > 2 ? 3.7 : 4.8, open + 0.4)
          return at(wide, across - size.side - wide, rows[side] + index * (wide * BANNER - 0.4) - 0.6)
        }
        return side === 'you' ? at(4.2, 10.6 + index * 4.4, height - bottom + 0.4) : at(3.7, 10.4 + index * 3.3, top - 3.7 * BANNER - 0.5)
      }
      if (open - (hasPlans ? signs : 0) < (isComputer ? 11 : 8)) {
        // No open ground beside four or five lanes: theirs stand at the shoulders of the character, and yours at the ends of your hand.
        const wide = isComputer ? 10.4 : 6
        const person = (portrait * PERSON) / 2
        const left = side === 'you'
          ? [isComputer ? 27 : 19.6, isComputer ? 105 : 79.6, isComputer ? 21.5 : 14.6]
          : [middleX - person - wide - 0.4, middleX + person + (isComputer ? 13.5 : 10.5), middleX - person - wide * 1.85]
        const foot = side === 'you' ? height - 0.5 : top + (isComputer ? 1.6 : 0.8)
        return at(wide, left[index], Math.max(0.3, foot - wide * BANNER), [-2, 2, -4][index])
      }
      const isLeft = index !== 1
      const taken = isLeft && hasPlans ? signs : 0
      const spread = isLeft && count > 2 ? 1.42 : 1
      const wide = Math.max(isComputer ? 9 : 6.4, Math.min(isComputer ? 17 : 11.6, (open - taken - 1) / spread))
      const left = isLeft
        ? size.side + taken + Math.max(-0.5, (open - taken - wide * spread) / 2) + (spread > 1 && !isBehind ? wide * 0.42 : 0)
        : across - size.side - open + Math.max(0, (open - wide) / 2)
      const foot = side === 'you' ? height - bottom + (isComputer ? 4.2 : 1.2) : (top + height - bottom) / 2 - (isComputer ? 9.5 : 3.4)
      return at(wide, left, Math.max(0.4, foot - wide * BANNER - (isBehind ? wide * 0.16 : 0)), isBehind ? -5 : !isLeft ? 2 : spread > 1 ? 3 : -2)
    },
    ground: { left: size.side + FRAME, width: inner - 2 * FRAME, ...table, split: (middle - table.top) / table.height },
    groundName: (part) => {
      const isTop = shape === 'sideways' ? part !== 'low' : part === 'top'
      const isBeside = isTop || (shape === 'sideways' && part === 'low')
      // Over the first lane it lies between the banners and the character.
      return { left: isBeside ? center(0) : middleX, top: isTop ? top : height - bottom }
    },
    openAt: (index) => (isUpright && !isWatched ? { left: 17 + index * 2.2, top: 9.6, width: 4.8 } : null),
    column: (lane) => ({ left: center(lane) - pitch / 2, top: top + 1.3, width: pitch, height: height - top - bottom - 2.6 }),
    middle,
    pileAt: (side, kind) => {
      if (isWatched || (shape === 'upright' && side === 'them')) return null
      const left = { computer: 121.4, sideways: 91.2, upright: 19.6 }[shape]
      const from = {
        computer: side === 'them' ? 22.6 : height - 41.4,
        sideways: side === 'them' ? 14.2 : height - 23.8,
        upright: height - 20.8,
      }[shape]
      return { left: left + (kind === 'lost' ? pile + 2.4 : 0), top: from, width: pile }
    },
    backAt: (index, count, side) => {
      const from = index - (count - 1) / 2
      if (isWatched) {
        const near = side === 'you'
        const high = near ? height - back * 0.87 : top - back * 1.09
        return { left: middleX - back / 2 + from * back * 0.46, top: high + from * from * back * 0.02, width: back, angle: (near ? 1 : -1) * from * 4 }
      }
      if (shape === 'upright') return null
      // They leave room for the portrait in the middle.
      const beside = (Math.sign(from) * portrait) / 2
      return { left: middleX - back / 2 + from * back * 0.74 + beside, top: -back * 0.92 - Math.abs(from) * 0.4, width: back, angle: -from * 4 }
    },
  }
}

/** The most cards drawn in the opponent's hand. */
export const MOST_BACKS = 8
