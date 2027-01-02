import { isJoker, type Suit } from '../../engine/cards'
import { burdenOf, byStacks, chanceOf, drainOf, MOST_BLIND, spreadOf } from '../../games/taroker/burdens'
import { isBlind, type TableCard } from '../../games/taroker/cards'
import { isSafe, worksOf } from '../../games/taroker/rituals'
import { changeByBurdens } from '../../games/taroker/scoring'
import type { Theme } from '../../games/taroker/themes'
import type { PublicPlayer } from '../../games/taroker/view'
import { suitName } from '../cards/catalogue'
import { burdenName, signed, themeCard } from './words'

/* What Burdens look like on cards and players, and what the window says about them, with the odds this player really has. */

/** One thing that is wrong with a card or a player. */
export interface BurdenLine {
  id: Theme
  name: string
  /** "+2", "-1" or "x3". Empty when there is nothing to count. */
  amount: string
  text: string
}
/** How a card looks that Burdens have done something to. */
export interface CardLook {
  /** The moving layers over it: `card-` and one of these names. */
  layers: string[]
  /** All that Burdens add to it or take from it. Empty when that is nothing. */
  chip: string
  isGain: boolean
  why: BurdenLine[]
  /** A Sanguine card in a played hand that has had its bite. */
  isDocile?: true
}
/** A Burden on a player's portrait. */
export interface BurdenInfo {
  id: Theme
  name: string
  color: string
  stacks: number
  suit?: Suit
}
type Owner = Pick<PublicPlayer, 'burdens' | 'active'>

const percent = (chance: number) => `${Math.round(chance * 100)}%`
const line = (id: Theme, name: string, amount: string | number, text: string): BurdenLine => ({ id, name, amount: typeof amount === 'number' ? signed(amount) : amount, text })

const [SICKER, SICKEST] = [3, 5]
function layersOf({ marks = {}, ...card }: TableCard, isHeld: boolean, thirsty?: Suit): string[] {
  if (marks.blind !== undefined) return ['blind']
  const { infected = 0 } = marks
  return [
    (isHeld ? 'suit' in card && card.suit === thirsty : marks.thirst) && 'corrupted',
    marks.cursed && 'hexed',
    infected && `infected${infected < SICKER ? 1 : infected < SICKEST ? 2 : 3}`,
    marks.burnt ? 'burnt' : marks.fire && 'fiery',
  ].filter((layer) => typeof layer === 'string')
}

/** What Burdens did to a card, for the one who holds it or has played it. Undefined when they did nothing. */
export function lookOf(card: TableCard, { burdens, active }: Owner, isHeld: boolean): CardLook | undefined {
  const sanguine = burdenOf(burdens, 'corrupted')
  const layers = layersOf(card, isHeld, sanguine?.suit)
  const plain = (why: BurdenLine): CardLook => ({ layers, chip: card.stand ? '0' : '', isGain: false, why: [why] })
  if (card.stand) return plain(line('plagued', 'Plagued Fool', '', 'Worth 0. Put the same rank back here to be rid of it.'))
  if (isBlind(card)) return { layers, chip: '', isGain: false, why: [line('celestial', 'Blind', '', 'You can play this card, but you cannot see it until the turn is over.')] }
  const { fire, burnt, infected, cursed, bled, thirst } = card.marks ?? {}
  const joker = card.veil === undefined ? [] : [line('celestial', 'Face-down Joker', '', isHeld ? 'Counts as a Joker.' : 'Swap in the card it stands for to take the real one.')]
  if (layers.length === 0 && !bled) return joker.length > 0 ? plain(joker[0]) : undefined
  const works = worksOf(active)
  const safe = isSafe(card, works)
  const { change, isAsh } = changeByBurdens(card, burdens, works)
  const why: BurdenLine[] = joker
  const loses = (id: Theme, name: string, amount: number, text: string) => why.push(safe ? line(id, name, '', 'A Ritual keeps this card from losing any points.') : line(id, name, -amount, text))
  if (burnt) why.push(line('fiery', 'Burnt', '', safe ? 'A Ritual keeps this card from losing any points.' : 'Worth 0.'))
  else if (fire) why.push(line('fiery', 'On fire', 2, isHeld ? "Burns up if you don't play it this turn. Then it is worth 0." : 'It was played while on fire.'))
  const isDocile = !isHeld && thirst === 2
  if (isDocile) why.push(line('corrupted', 'Sanguine', '', 'It has fed, and does nothing more.'))
  else if (sanguine?.suit && !isJoker(card) && (isHeld ? card.suit === sanguine.suit : thirst)) {
    const suit = suitName(card.suit)
    why.push(line('corrupted', 'Sanguine', '', isHeld ? `Every turn, cards next to it lose ${drainOf(sanguine)}, unless they are ${suit}.` : `Next turn, cards next to it lose ${drainOf(sanguine)} once, unless they are ${suit}.`))
  }
  if (bled) loses('corrupted', 'Sanguine neighbors', bled, 'Taken by Sanguine cards next to it.')
  if (infected) loses('plagued', 'Infected', infected, `Loses 1 more every turn, with a ${percent(spreadOf(burdenOf(burdens, 'plagued')))} chance to infect each card next to it.`)
  if (cursed) loses('hexed', 'Cursed', cursed, cursed > 1 ? `Changed into another card ${cursed} times.` : 'Changed into another card.')
  return { layers, chip: isAsh ? '0' : change ? signed(change) : '', isGain: change > 0, why, ...(isDocile && { isDocile }) }
}

/** What a player's Burdens do to them every turn. */
export function burdenLines({ burdens }: Pick<Owner, 'burdens'>): BurdenLine[] {
  return burdens.map((burden) => {
    const { id, stacks, suit = 'swords' } = burden
    const chance = percent(chanceOf(id, stacks))
    const says: Record<Theme, () => string> = {
      fiery: () => `Every turn, each card in hand has a ${chance} chance to catch fire. It is worth 2 more, but burns up if it isn't played that turn.`,
      celestial: () => `Every turn, each card in hand has a ${chance} chance to go blind until the turn is over. Never more than ${byStacks(MOST_BLIND, stacks) === 1 ? '1 card' : `${byStacks(MOST_BLIND, stacks)} cards`}.`,
      corrupted: () => `Every turn, ${suitName(suit)} take ${drainOf(burden)} from cards of other suits next to them. In a played hand they do it only once.`,
      plagued: () => `Every turn, each card in hand has a ${chance} chance to be infected, and infected cards have a ${percent(spreadOf(burden))} chance to spread it.`,
      hexed: () => `Every turn, each card in hand has a ${chance} chance to change into another card, worth 1 less each time.`,
    }
    return line(id, burdenName(id), stacks > 1 ? `x${stacks}` : '', says[id]())
  })
}
export const burdenInfo = ({ burdens }: Pick<Owner, 'burdens'>): BurdenInfo[] =>
  burdens.map(({ id, stacks, suit }) => ({ id, stacks, name: burdenName(id), color: themeCard(id).color, ...(suit && { suit }) }))

/** The layers over a portrait go by what they show, not by their theme. */
export const FACE: Record<Theme, string> = { fiery: 'face-fiery', celestial: 'face-blind', corrupted: 'face-corrupted', plagued: 'face-infected', hexed: 'face-hexed' }
