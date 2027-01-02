import type { Person } from '../../../engine/people'
import { NAME_COLORS, type NameColor } from '../../../profile/colors'
import { COLORS } from '../../table/colors'
import { toneOf } from '../texture'
import * as films from './films'
import * as patterns from './patterns'

/*
 * The fifteen special colours of a name, here called dyes: what each one looks like. What has to be done for them is in
 * src/profile/colors.ts. The Champion takes the colour of the player, so there are as many of it as there are players'
 * colours: `champion-3`. From design/feel/name-colors.js and name-colors-warot.js.
 */

export type Dye = string

interface Look {
  /** From dark to light, or once round for those that shine. */
  tones: readonly string[]
  /** How it lies over what is below it. */
  blend: 'color' | 'hard-light' | 'normal'
  /** Which way the pattern moves, and how many seconds once round takes. */
  way: 'across' | 'up' | 'down'
  seconds: number
  pattern: patterns.Pattern
  /** The tones of a name, where not all of them can be read. They are cut off at the dark end. */
  from?: number
  /** Whether the pattern keeps its full range in a name. The others are made lighter there. */
  isEven?: true
  /** What moves over a character in this colour: the pattern itself, as solid as this says... */
  cover?: (bright: number) => number
  /** ...or a picture of its own. `at` is the part of it that the square picture shows, and `shade` the one of the nine for its button. */
  film?: films.Film
  shade?: number
}

const CUT = { blend: 'hard-light', way: 'across', seconds: 4.5, isEven: true, cover: (bright: number) => (bright > 0.72 ? 0.6 : bright > 0.45 ? 0.2 : 0) } as const
const LOOKS: Record<string, Look> = {
  prism: { tones: ['#ff4f6a', '#ffa83a', '#fff06a', '#5fe88a', '#4fc8ff', '#a884ff', '#ff6ad0'], blend: 'color', way: 'across', seconds: 5, pattern: patterns.rainbow, isEven: true, cover: () => 1 },
  gold: { tones: ['#8a5412', '#c98a22', '#f6c64a', '#fff0a0', '#ffffff', '#fff0a0', '#f6c64a', '#c98a22'], blend: 'hard-light', way: 'across', seconds: 3.6, pattern: patterns.shine, from: 1, isEven: true, cover: (bright) => (bright ? 0.75 : 0) },
  diamond: { ...CUT, tones: ['#8ec8f0', '#c4e8ff', '#ffffff', '#e6dcff', '#ffffff', '#b0e0ff'], pattern: patterns.facets(0) },
  pinkd: { ...CUT, tones: ['#f060a8', '#ffb0dc', '#ffffff', '#ffd0ec', '#ffffff', '#ff86c4'], pattern: patterns.facets(9) },
  blued: { ...CUT, tones: ['#1f56d8', '#4f9cff', '#ffffff', '#a0d4ff', '#ffffff', '#2f78f0'], pattern: patterns.facets(20) },
  fiery: { tones: ['#5a0c04', '#a81c08', '#e84a10', '#ff8a1e', '#ffc43c', '#fff2a0'], blend: 'normal', way: 'up', seconds: 1.8, pattern: patterns.fire, film: films.fiery, shade: 5 },
  corrupted: { tones: ['#0c0204', '#3a060a', '#7a0c12', '#cc1c20', '#ff4a3a', '#ffd0c0'], blend: 'normal', way: 'down', seconds: 3.6, pattern: patterns.veins, from: 3, film: films.corrupted, shade: 5 },
  plagued: { tones: ['#0e1c06', '#2c4a0c', '#5a8a14', '#94d428', '#d4f86a', '#faffd0'], blend: 'normal', way: 'up', seconds: 3.8, pattern: patterns.bubbles, film: films.plagued },
  hexed: { tones: ['#050208', '#150a26', '#2e1458', '#5c2aa4', '#a866f8', '#f0dcff'], blend: 'normal', way: 'down', seconds: 9, pattern: patterns.signs, from: 4, film: films.hexed, shade: 6 },
  celestial: { tones: ['#5a3a08', '#a87018', '#eeb438', '#ffdc84', '#fff6dc', '#ffffff'], blend: 'normal', way: 'across', seconds: 14, pattern: patterns.starry, from: 3, film: films.celestial, shade: 6 },
  pentagrams: { tones: ['#22040a', '#6e0e1a', '#c4242e', '#ff6a3c', '#ffd25a', '#fff6d0'], blend: 'normal', way: 'down', seconds: 10, pattern: patterns.pentacles, film: films.pentagrams },
  cups: { tones: ['#041030', '#0a3474', '#1a72c8', '#44b4f4', '#a0ecff', '#f4feff'], blend: 'normal', way: 'up', seconds: 5.4, pattern: patterns.water, film: films.cups },
  swords: { tones: ['#08080e', '#20222e', '#4e5670', '#94a0be', '#e4ecff', '#ffffff'], blend: 'normal', way: 'across', seconds: 4.6, pattern: patterns.steel, from: 3, film: films.swords, shade: 5 },
  wands: { tones: ['#12061e', '#3c1066', '#7c2ac0', '#c460ff', '#ffb8ff', '#ffffff'], blend: 'normal', way: 'down', seconds: 2.4, pattern: patterns.bolts, from: 3, film: films.wands },
}

/** The colours of a Champion who plays in this one, dark to light. */
const championTones = (color: string) => [toneOf(color, '#05020a', 0.86), toneOf(color, '#0a0410', 0.56), toneOf(color, '#0a0410', 0.16), toneOf(color, '#ffffff', 0.22), toneOf(color, '#ffffff', 0.66), '#ffffff']
/** And the nine shades, light to dark. */
const SHADE_STEPS = [['#ffffff', 0.86], ['#ffffff', 0.64], ['#ffffff', 0.38], ['#ffffff', 0.14], ['#0a0414', 0.12], ['#0a0414', 0.34], ['#0a0414', 0.54], ['#0a0414', 0.72], ['#0a0414', 0.87]] as const
const championShades = (color: string) => SHADE_STEPS.map(([to, share]) => toneOf(color, to, share))
const CHAMPION_SHADES = COLORS.map(championShades)
COLORS.forEach((color, i) => {
  const tones = championTones(color)
  LOOKS[`champion-${i}`] = { tones, blend: 'normal', way: 'up', seconds: 1.7, pattern: patterns.fire, film: films.champion(tones), shade: 3 }
})

export const lookOf = (dye: Dye): Look => LOOKS[dye]
export const idOf = (dye: Dye) => dye.split('-')[0]
export const isChampion = (dye: Dye) => idOf(dye) === 'champion'
const dataOf = (dye: Dye): NameColor => NAME_COLORS.find(({ id }) => id === idOf(dye))!
export const nameOfDye = (dye: Dye) => dataOf(dye).name
/** What a special colour looks like on somebody who plays in this one. */
export const dyeFor = (id: string, color: number): Dye => (id === 'champion' ? `champion-${color}` : id)
/** The special colour of somebody's name, if it has one. */
export const dyeOf = ({ special, color }: Pick<Person, 'special' | 'color'>): Dye | undefined => {
  const dye = special && dyeFor(special, color)
  return dye && LOOKS[dye] ? dye : undefined
}
/** The colour that stands in for it where nothing moves. */
export const plainOf = (dye: Dye) => dataOf(dye).plain ?? COLORS[Number(dye.split('-')[1])]
/** The line around somebody, and whatever else stands still. */
export const lineOf = (person: Pick<Person, 'special' | 'color'>) => {
  const dye = dyeOf(person)
  return dye ? plainOf(dye) : COLORS[person.color]
}

/** The nine shades for a character, light to dark. */
export const shadesOf = (dye: Dye): { name: string; color: string }[] =>
  isChampion(dye) ? dataOf(dye).shades.map(({ name }, i) => ({ name, color: CHAMPION_SHADES[Number(dye.split('-')[1])][i] })) : dataOf(dye).shades
/** One of the nine, as it is kept: `#ff9024~fiery`. */
export const shadeIn = (color: string, dye: Dye) => `${color}~${idOf(dye)}`
/** What is kept of a colour on a character: what it looks like standing still, and what moves over it. A Champion's goes along with the player's colour. */
export function shadeFrom(kept: string, playing: number): { color: string; dye?: Dye } {
  const [color, id] = kept.split('~')
  if (!id) return { color }
  const dye = dyeFor(id, playing)
  if (!LOOKS[dye]) return { color }
  if (id !== 'champion') return { color, dye }
  const place = CHAMPION_SHADES.map((shades) => shades.indexOf(color)).find((at) => at >= 0)
  return { color: place === undefined ? color : CHAMPION_SHADES[playing][place], dye }
}
