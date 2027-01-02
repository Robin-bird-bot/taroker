import { THEME_TEXTS } from '../../data'
import shop from '../../data/shop.json'
import { burdenOf, type Pack } from '../../profile/packs'

/* What a pack looks like and is called. Only the day's Burden changes: it goes round by date. */

export interface PackLook {
  name: string
  text: string
  color: string
  wrapper: string
}
const COLORS: Record<string, string> = shop.burdenColors
const themeName = (id: string) => THEME_TEXTS.find((theme) => theme.id === id)!.name
export const burdenColor = (theme: string) => COLORS[theme]
export const BURDEN_COLORS = Object.values(COLORS)

export function packLook({ name, text, color, wrapper }: Pack, day: number): PackLook {
  if (color !== null) return { name, text, color, wrapper }
  const today = burdenOf(day)
  const withNames = (words: string) => words.replaceAll('{Burden}', themeName(today)).replace('{next Burden}', themeName(burdenOf(day + 1)))
  return { name: withNames(name), text: withNames(text), color: COLORS[today], wrapper: today }
}

// ---------- The picture ----------

const FRAMES: Record<string, { frames: number }> = shop.wrappers
export const picturesOf = (wrapper: string) => FRAMES[wrapper].frames
/** How far along its turn each wrapper is, so that they do not all change at once. */
const headStart = (wrapper: string) => (([...wrapper].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) | 0, 7) >>> 3) % 97) / 97
/** Which picture of a wrapper is to be seen, and in how many milliseconds the next one comes. */
export function pictureNow(wrapper: string, now: number): { picture: number; left: number } {
  const turns = now / 1000 / shop.secondsPerPicture + headStart(wrapper)
  return { picture: Math.floor(turns) % picturesOf(wrapper), left: (1 - (turns % 1)) * shop.secondsPerPicture * 1000 }
}
