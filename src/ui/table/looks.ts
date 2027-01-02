import COLOR_WORDS from '../../data/color-names.json'
import SKINS from '../../data/skins.json'
import { PLACES, SLOTS, type Person, type Worn } from '../../engine/people'
import { shadeFrom, type Dye } from '../feel/dyes/dyes'

/*
 * The colours a portrait is painted in. Each of the 22 characters has five colours, the largest part first. There are nine
 * looks everybody can have without choosing: the colours of the card, and one for each player colour. The first seven are
 * drawn by hand and lie on the big sheets. Everything else is painted from here. As in design/feel/portrait-colors.js.
 */

type Rgb = readonly [number, number, number]
type Lab = readonly [number, number, number]
/** What a colour is for: main, second, third, pale and dark. */
type Part = 'M' | 'A' | 'L' | 'P' | 'B'
interface Skin {
  /** The five colours of the card. Judgement has only four. */
  s: string[]
  /** For every number in the picture: which of them it belongs to, and its colour on the card. -1 never changes. */
  m: [number, string][]
  r: string
  /** The nine looks: as on the card, and then in the colours of the players. */
  k: string[][]
}
const WHO = SKINS.who as unknown as Skin[]

/** Each hue from light to dark. */
export const PALETTE = SKINS.pal as unknown as [name: string, shades: string[]][]
/** All of them in one row, by their place. */
const COLORS = PALETTE.flatMap(([, shades]) => shades)
export interface Shade {
  /** Its place in the palette. */
  place: number
  color: string
  name: string
}
/** A main colour, a second one, an accent, a pale and a dark one. */
const SCHEMES = SKINS.sets as unknown as [name: string, colors: [string, string, string, string, string]][]
export const SCHEME_NAMES = SCHEMES.map(([name]) => name)

const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const hexOf = (rgb: Rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`
const times = (rows: number[][], values: readonly number[]) => rows.map((row) => row.reduce((sum, weight, i) => sum + weight * values[i], 0))
/** Oklab: lightness first, as the eye sees it. */
function toLab(hex: string): Lab {
  const light = rgbOf(hex).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4))
  const cones = times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], light)
  return times([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], cones.map(Math.cbrt)) as unknown as Lab
}
function toRgb(lab: Lab): Rgb {
  const cones = times([[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.291485548]], lab).map((value) => value ** 3)
  return times([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.707614701]], cones).map((value) =>
    Math.round(255 * Math.max(0, Math.min(1, value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055))),
  ) as unknown as Rgb
}

/** The palette as it is shown: a row for each hue, from light to dark, and every colour with a name of its own. */
export const SHADES: [hue: string, shades: Shade[]][] = PALETTE.map(([hue, shades], row) => {
  const names = (COLOR_WORDS as unknown as Record<string, string[]>)[hue]
  const byLight = shades.map((color, i) => ({ color, place: row * shades.length + i })).sort((one, other) => toLab(other.color)[0] - toLab(one.color)[0])
  return [hue, byLight.map((shade, i) => ({ ...shade, name: names[i] }))]
})
const NAMED = SHADES.flatMap(([, shades]) => shades).map((shade) => ({ ...shade, lab: toLab(shade.color) }))
/** What a colour is called. One that is not in the palette goes by the one that is most like it. */
export function colorName(hex: string): { name: string; isNear: boolean } {
  const exact = NAMED.find(({ color }) => color === hex)
  if (exact) return { name: exact.name, isNear: false }
  const [light, a, b] = toLab(hex)
  // A difference in hue is seen more than one in lightness.
  const far = ({ lab }: (typeof NAMED)[number]) => (light - lab[0]) ** 2 + 3 * (a - lab[1]) ** 2 + 3 * (b - lab[2]) ** 2
  return { name: NAMED.reduce((best, each) => (far(each) < far(best) ? each : best)).name, isNear: true }
}

/** Hue, strength and brightness, each from 0 to 1, as on the colour wheel. */
export type Hsv = readonly [hue: number, strength: number, brightness: number]
export function toHsv(hex: string): Hsv {
  const [r, g, b] = rgbOf(hex).map((value) => value / 255)
  const top = Math.max(r, g, b)
  const range = top - Math.min(r, g, b)
  const turn = range === 0 ? 0 : top === r ? (g - b) / range + 6 : top === g ? (b - r) / range + 2 : (r - g) / range + 4
  return [(turn % 6) / 6, top ? range / top : 0, top]
}
export const hsvToRgb = ([hue, strength, brightness]: Hsv): Rgb =>
  [5, 3, 1].map((n) => {
    const turn = (n + hue * 6) % 6
    return Math.round(255 * (brightness - brightness * strength * Math.max(0, Math.min(turn, 4 - turn, 1))))
  }) as unknown as Rgb
export const fromHsv = (hsv: Hsv) => hexOf(hsvToRgb(hsv))

/** A shadow keeps its distance in lightness from the colour it belongs to. At the very top or bottom it goes the other way, so that it never disappears. */
export function shadeOf(now: string, was: string, shadow: string): Rgb {
  if (now === was) return rgbOf(shadow)
  const [light, a, b] = toLab(now)
  const distance = toLab(shadow)[0] - toLab(was)[0]
  const wanted = light + distance > 0.98 || light + distance < 0.08 ? light - distance : light + distance
  const strength = Math.max(0.4, Math.min(1.1, wanted / Math.max(0.05, light)))
  return toRgb([wanted, a * strength, b * strength])
}

/** Judgement has one colour less, so the last one stands for the one before it. */
const five = (colors: string[]) => Array.from({ length: SLOTS }, (_, i) => colors[i] ?? colors[i - 1] ?? colors[0])
/** How many of the five a character has. */
export const slotsOf = (character: number) => WHO[character].s.length
/** One of the nine looks: 0 as on the card, then the colours of the players. */
const lookOf = (character: number, look: number) => five(WHO[character].k[look])

/** Cuts a scheme to a character: dark parts stay dark and pale ones pale. The largest part gets the main colour, unless it is a dark one. */
export function tailor(scheme: number, character: number): string[] {
  const [main, second, accent, pale, dark] = SCHEMES[scheme][1]
  const parts = [...WHO[character].r] as Part[]
  if (parts[0] === 'P') {
    parts[0] = 'M'
    const next = parts.findIndex((part, i) => i > 0 && part !== 'B' && part !== 'P')
    if (next > 0) parts[next] = 'P'
  }
  const free = [main, second, accent, second]
  // A second dark part is a little like the main colour, so that the two can be told apart.
  const between = hexOf(rgbOf(dark).map((value, i) => Math.round(value * 0.62 + rgbOf(main)[i] * 0.38)) as unknown as Rgb)
  const darks = [dark, between]
  const pales = [pale, second]
  const take = (from: string[]) => (from.length > 1 ? from.shift()! : from[0])
  return five(parts.map((part) => take(part === 'B' ? darks : part === 'P' ? pales : free)))
}

/** The second colour a computer player can wear with its own, as looks: blue with yellow or purple, red with yellow or gray, and so on. */
const WITH = [[3, 5], [3, 6], [5, 2], [3, 5], [4, 3], [2, 1], [3, 5], [3, 6]]
/** Two in five computer players have a second colour on their next largest part. Always the same for the same character in the same colour. */
function twoColors(character: number, color: number): string[] | null {
  const luck = (character * 7 + (color + 1) * 5) % 10
  if (luck >= 4) return null
  const parts = [...WHO[character].r]
  const first = parts.findIndex((part) => part !== 'B')
  const next = parts.findIndex((part, i) => i !== first && part !== 'B')
  if (next < 0) return null
  return lookOf(character, color + 1).with(next, lookOf(character, WITH[color][luck % 2])[next])
}

export type Looks = Pick<Person, 'character' | 'color'> & Partial<Pick<Person, 'inCardColors' | 'wears' | 'isBot' | 'special'>>
/** How many looks are on the big sheets. Those behind them, teal and pink, are painted. */
export const DRAWN = 7
/** The five colours somebody wears when it is not one of the looks on the sheets. */
export function ownColors({ character, color, inCardColors, wears, isBot }: Looks): string[] | null {
  // The Reaper is always himself.
  if (!WHO[character]) return null
  if (typeof wears === 'number') return tailor(wears, character)
  if (wears) return wears.map((each, slot) => (typeof each === 'string' ? shadeFrom(each, color).color : (COLORS[each] ?? lookOf(character, each - COLORS.length)[slot])))
  if (inCardColors) return null
  return (isBot ? twoColors(character, color) : null) ?? (color + 1 < DRAWN ? null : lookOf(character, color + 1))
}
/** Which of their parts are in a colour that moves. */
export function movingParts({ character, color, wears }: Looks): { dye: Dye; slots: number[] }[] {
  if (!WHO[character] || typeof wears !== 'object') return []
  const dyes = wears.slice(0, slotsOf(character)).map((each) => (typeof each === 'string' ? shadeFrom(each, color).dye : undefined))
  return [...new Set(dyes.filter((dye) => dye !== undefined))].map((dye) => ({ dye, slots: dyes.flatMap((each, slot) => (each === dye ? [slot] : [])) }))
}
/** The same for the square picture, which has the player's colour even for somebody in the colours of the card. */
export const squareColors = (person: Looks) => ownColors(person.inCardColors && person.color + 1 >= DRAWN ? { ...person, inCardColors: false } : person)
/** The five colours of whatever they wear. */
export const colorsOf = (person: Looks) => ownColors(person) ?? lookOf(person.character, person.inCardColors ? 0 : person.color + 1)

/** The same as it is kept, so that changing one part leaves the others exactly as they were: places in the palette, and behind it the colours of the looks. */
export function wornBy(person: Looks): Worn[] {
  const { character, color, inCardColors, wears } = person
  if (wears !== undefined && typeof wears !== 'number') return [...wears]
  const own = inCardColors ? 0 : color + 1
  return colorsOf(person).map((hex, slot) => {
    const looks = [own, ...Array.from({ length: PLACES - COLORS.length }, (_, look) => look)]
    const place = COLORS.indexOf(hex)
    if (place >= 0) return place
    const look = looks.find((each) => lookOf(character, each)[slot] === hex)
    return look === undefined ? hex : COLORS.length + look
  })
}

/** The player colour that is most like this one. Something without a colour of its own is gray. */
export function nearestColor(hex: string, colors: readonly string[]): number {
  const isGray = ([, a, b]: Lab) => Math.hypot(a, b) < 0.035
  const [, a, b] = toLab(hex)
  const labs = colors.map(toLab)
  if (isGray(toLab(hex))) return labs.findIndex(isGray)
  const turned = labs.map((lab) => {
    if (isGray(lab)) return Infinity
    const [, x, y] = lab
    const turn = Math.abs(Math.atan2(y, x) - Math.atan2(b, a))
    return Math.min(turn, 2 * Math.PI - turn)
  })
  return turned.indexOf(Math.min(...turned))
}
export const mainColorOf = (scheme: number) => SCHEMES[scheme][1][0]

/** The colour of every number in a character's picture. */
export const paints = (character: number, colors: readonly string[]): Rgb[] =>
  WHO[character].m.map(([slot, was]) => (slot < 0 ? rgbOf(was) : shadeOf(colors[slot], WHO[character].s[slot], was)))
/** For showing which parts of the picture some of the five colours are: those in white, and nothing else. */
export const onlySlots = (character: number, slots: readonly number[]): (Rgb | null)[] => WHO[character].m.map(([each]) => (slots.includes(each) ? [255, 255, 255] : null))
/** The dark line around everything. */
export const OUTLINE: Rgb = [12, 7, 16]
