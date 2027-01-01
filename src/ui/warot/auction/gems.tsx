import type { CSSProperties } from 'react'
import { GEM_WORTHS } from '../../../games/warot/goods'
import { art } from '../pieces/art'

/* Gems, false ones, and the pouches they are in for everybody else. How much each is worth comes from src/data/. */

const LOOKS = [
  { name: 'Green', picture: 'gems/green', color: '#57d987' },
  { name: 'Blue', picture: 'gems/blue', color: '#7ec0ff' },
  { name: 'Purple', picture: 'gems/purple', color: '#d49cff' },
  { name: 'Gold', picture: 'gems/gold', color: '#ffe066' },
]
const FALSE = { name: 'False', picture: 'gems/false', color: '#c4aea4' }
/** From 0 for the smallest up to 3. */
export const rarityOf = (gem: number) => Math.max(0, Math.min(LOOKS.length - 1, GEM_WORTHS.indexOf(gem)))
export const gemLook = (gem: number) => (gem === 0 ? FALSE : LOOKS[rarityOf(gem)])

export const Gem = ({ gem }: { gem: number }) => <img className="px auc-gem" src={art(gemLook(gem).picture)} alt={`${gemLook(gem).name} gem`} draggable={false} />
/** In its owner's colour. */
export const Pouch = ({ color }: { color: string }) => <i className="auc-pouch" style={{ '--own': color } as CSSProperties} />

/** The same two for something that flies. A gem, or a pouch in this colour. */
export function flying(what: number | string): HTMLElement {
  if (typeof what === 'number') {
    const gem = new Image()
    gem.src = art(gemLook(what).picture)
    gem.className = 'px auc-gem'
    return gem
  }
  const pouch = document.createElement('i')
  pouch.className = 'auc-pouch'
  pouch.style.setProperty('--own', what)
  return pouch
}
