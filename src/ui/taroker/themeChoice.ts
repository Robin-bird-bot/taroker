import { THEME_TEXTS } from '../../data'
import { own } from '../profile/here'

/* The themes you chose last, kept on the device, so that the next game starts with the same ones lit. */

const KEY = own('taroker.themes')

export function lastThemes(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? THEME_TEXTS.map(({ id }) => id).filter((id) => kept.includes(id)) : []
  } catch {
    return []
  }
}
export function keepThemes(themes: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(themes))
  } catch {
    // Not kept. The next game starts with none lit.
  }
}
