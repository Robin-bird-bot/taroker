import { isJoker, type PlayingCard } from '../../engine/cards'
import { LASH_OUT } from '../../games/warot/fights'
import type { FightEntry, LogEntry, ManaGain, Side as Fighter } from '../../games/warot/log'
import type { Color } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import { changeInfo, offerInfo, offerTitle, perkInfo, perkTitle, tarotInfo, tarotName, type ChangeInfo, type PerkInfo, type TarotInfo } from './info'
import { capital, theCard } from './words'

/*
 * The log, ready to draw: what happened before the game, at the start and the end of each round, and in every turn.
 * The rules have already taken out whatever you may not know.
 */

export type Whose = 'you' | 'them'
export interface LogLine {
  kind: 'line'
  text: string
  tarot?: TarotInfo
  perk?: PerkInfo
  mana?: Color[]
  /** The cards it was about. Null for a card you may not see. */
  cards?: (PlayingCard | null)[]
  /** The end of a round or the game. */
  isBig?: boolean
}
export interface LogSide {
  whose: Whose
  name: string
  card: PlayingCard | null
  isGlowing: boolean
  attack: number | null
  defense: number | null
  start: number | null
  shield: number | null
  changes: ChangeInfo[]
  mana: Color[]
  won: boolean
  lost: boolean
}
export interface LogFight {
  kind: 'fight'
  /** Justice or Lash Out. Null for a normal attack. */
  title: string | null
  sides: [attacker: LogSide, defender: LogSide]
  result: string
  winner: Whose | null
  /** Why it ended like that, and what else happened. */
  notes: string[]
  /** All of it in one line. */
  text: string
}
export interface LogGroup {
  title: string
  /** For the simple log. */
  short: string
  whose: Whose | null
  /** The round that starts here. */
  round: number | null
  items: (LogLine | LogFight)[]
}

type Told = Exclude<LogEntry, { type: 'turn' | 'round' }>
const lost = (entry: FightEntry, side: Fighter) => entry.lost.some(({ seat, lane }) => seat === side.seat && lane === side.lane)

function whyOf({ why, how, sides, winner, shield }: FightEntry): string {
  const [a, d] = [how === 'lash-out' ? LASH_OUT : (sides[0].numbers?.attack ?? 0), sides[1].numbers?.defense ?? 0]
  const jokers = sides.filter(({ card }) => card && isJoker(card)).length
  switch (why) {
    case 'shield':
      return `${sides[0].card || how === 'lash-out' ? `${a} attack` : 'An attack you could not see'} against a shield of ${shield!.value}`
    case 'joker':
      return 'A Joker always loses a fight'
    case 'ace':
      return 'An Ace beats a face card'
    case 'red':
      return jokers === 2 ? 'Two Jokers, and red beats black' : `Both ${a}, and red beats black`
    case 'tie':
      return jokers === 2 ? 'Two Jokers of the same color' : `Both ${a}, and the same color`
    case 'numbers':
      return winner === 'attacker' ? `${a} attack beats ${d} defense` : `${d} defense stops ${a} attack`
    default:
      return ''
  }
}

function sideInfo(view: WarotView, entry: FightEntry, i: 0 | 1): LogSide {
  const side = entry.sides[i]
  const { seat, card, numbers, perk } = side
  const changes = (numbers?.changes ?? []).map(changeInfo)
  // A perk that did not change the numbers still says why something else happened.
  if (perk && !changes.some((change) => change.perk?.id === perk.id)) changes.push({ perk: perkInfo(perk), name: perkInfo(perk).name, attack: 0, defense: 0 })
  const isBroken = entry.shield?.broke === true
  return {
    whose: seat === view.you ? 'you' : 'them',
    name: view.players[seat].name,
    card,
    isGlowing: !!numbers?.changes.some(({ from }) => from.by === 'tarot' && from.id === 'sun'),
    attack: entry.how === 'lash-out' && i === 0 ? LASH_OUT : (numbers?.attack ?? null),
    defense: entry.how === 'lash-out' && i === 0 ? null : (numbers?.defense ?? null),
    start: numbers?.start ?? null,
    shield: i === 1 ? (entry.shield?.value ?? null) : null,
    changes,
    mana: entry.mana.filter((gained) => gained.seat === seat).map(({ color }) => color),
    won: entry.shield ? isBroken === (i === 0) : entry.winner === (i === 0 ? 'attacker' : 'defender'),
    lost: lost(entry, side),
  }
}
const TITLES = { attack: null, justice: 'Justice', 'lash-out': 'Lash Out' }

function fightInfo(view: WarotView, entry: FightEntry): LogFight {
  const { how, winner, tie, shield, mine, scout } = entry
  const sides: LogFight['sides'] = [sideInfo(view, entry, 0), sideInfo(view, entry, 1)]
  const [a, d] = sides
  const title = TITLES[how]
  const won = winner === 'attacker' ? a : winner === 'defender' ? d : null
  const result = shield
    ? shield.broke ? 'The shield broke' : 'The shield held'
    : tie ? `A tie, both ${tie === 'stay' ? 'stayed' : 'died'}` : `${won?.name ?? 'Nobody'} won`

  const back = entry.lost.filter((shown) => shown.back)
  const notes = [
    whyOf(entry),
    ...(tie === 'die' ? [] : entry.lost.filter((shown) => !shown.back).map(({ seat, card }) => `${view.players[seat].name} lost ${theCard(card)}`)),
    ...back.map(({ seat, card }) => `${capital(theCard(card))} went back to ${seat === view.you ? 'your' : `${view.players[seat].name}’s`} hand`),
    scout ? `${a.card ? capital(theCard(a.card)) : 'The attacker'} got away` : '',
    mine ? 'Its Mine killed the attacker too' : '',
  ].filter(Boolean)

  const owned = ({ whose, name, card }: LogSide) =>
    card ? `${whose === 'you' ? 'your' : `${name}’s`} ${theCard(card).replace(/^(the|a) /, '')}` : 'a card you could not see'
  const points = (value: number | null) => (value === null ? '' : ` (${value})`)
  const [first, second] = [`${title ?? capital(owned(a))}${points(a.attack)}`, `${owned(d)}${points(d.defense)}`]
  const text = shield
    ? `${first} ${shield.broke ? 'broke' : 'did not break'} a shield of ${shield.value}`
    : tie
      ? `${first} tied with ${second}. ${tie === 'stay' ? 'Both stayed' : 'Both died'}`
      : winner === 'attacker'
        ? `${first} beat ${second}${mine ? ', but its Mine killed it too' : ''}`
        : `${first} ${how === 'lash-out' ? 'did not beat' : 'lost to'} ${second}${scout ? ' and got away' : ''}`
  return { kind: 'fight', title, sides, result, winner: won?.whose ?? null, notes, text }
}

const colorsOf = (mana: ManaGain[]) => mana.map(({ color }) => color)

function lineOf(view: WarotView, entry: Exclude<Told, { type: 'fight' }>): LogLine {
  const line = (text: string, more: Partial<LogLine> = {}): LogLine => ({ kind: 'line', text, ...more })
  const isYou = 'seat' in entry && entry.seat === view.you
  const who = 'seat' in entry ? view.players[entry.seat].name : ''
  const rival = view.players[1 - view.you].name
  const yours = isYou ? 'your' : `${who}’s`
  const tarot = (id: TarotInfo['id']) => tarotInfo({ id, perks: [] })
  switch (entry.type) {
    case 'took': {
      const offer = offerInfo(entry.offer)
      return line(`${who} took ${offerTitle(offer)}`, offer)
    }
    case 'mana':
      return line(`${tarotName(entry.tarot)} gave ${isYou ? 'you' : who} mana`, { tarot: tarot(entry.tarot), mana: entry.colors })
    case 'tower':
      return line(`Lane ${entry.lane + 1} on ${yours} side has +2 attack`, { tarot: tarot('tower') })
    case 'marked': {
      const what = entry.tarot === 'sun' ? 'Glowing' : 'Hidden'
      const card = entry.card && theCard(entry.card).replace(/^the /, '')
      return line(card ? `Your ${card} is ${what}` : `One of ${yours} cards is ${what}`, { tarot: tarot(entry.tarot), ...(entry.card && { cards: [entry.card] }) })
    }
    case 'draw': {
      const { cards } = entry
      const seen = cards.filter((card) => card !== null)
      if (seen.length === cards.length && cards.length > 0) return line(`${who} drew ${seen.map(theCard).join(' and ')}`, { cards })
      return line(`${who} drew ${cards.length === 1 ? 'a card' : `${cards.length} cards`}`)
    }
    case 'play':
      return line(`${who} played ${entry.card ? theCard(entry.card) : 'a card'} in lane ${entry.lane + 1}`, { cards: [entry.card] })
    case 'ability':
      if (entry.ability === 'joker') return line(`${who} used a Joker and saw ${isYou ? `${rival}’s` : 'your'} cards`)
      return entry.became ? line(`${who} used a 2. It became ${theCard(entry.became)}`, { cards: [entry.became] }) : line(`${who} used a 2 to change a card`)
    case 'armed':
      return line(`${who} armed ${theCard(entry.card)}`, { cards: [entry.card] })
    case 'swap':
      return line(`${who} swapped ${theCard(entry.out.card)} for ${theCard(entry.in.card)}`, { cards: [entry.out.card, entry.in.card] })
    case 'reaped':
      return line(`Death took ${entry.lost.map(({ card }) => theCard(card)).join(' and ')}`, { tarot: tarot('death'), cards: entry.lost.map(({ card }) => card), mana: colorsOf(entry.mana) })
    case 'sacrifice':
      return line(`${who} gave ${theCard(entry.card.card)} to The Devil`, { tarot: tarot('devil'), cards: [entry.card.card], mana: ['red', 'red'] })
    case 'shuffled':
      return line(`${who} shuffled ${isYou ? 'your' : 'the'} cards in play`, { tarot: tarot('chariot') })
    case 'tookBack':
      return line(`${who} put ${theCard(entry.card.card)} back under ${isYou ? 'your' : 'the'} deck`, { tarot: tarot('temperance'), cards: [entry.card.card] })
    case 'judged':
      return line(entry.card ? `${who} discarded ${isYou ? `${rival}’s` : 'your'} ${theCard(entry.card).replace(/^(the|a) /, '')}` : `${who} discarded nothing`, {
        tarot: tarot('judgement'),
        ...(entry.card && { cards: [entry.card] }),
      })
    case 'attached':
      return line(`${who} put ${perkTitle(perkInfo(entry.perk))} on ${tarotName(entry.tarot)}`, { perk: perkInfo(entry.perk) })
    case 'deleted':
      return entry.perk
        ? line(`${who} deleted ${perkTitle(perkInfo(entry.perk))}`, { perk: perkInfo(entry.perk) })
        : line(`${who} deleted ${tarotName(entry.tarot!)}`, { tarot: tarot(entry.tarot!) })
    case 'roundEnd':
      return line(entry.winner === null ? 'Nobody won the round' : `${view.players[entry.winner].name} won the round`, { isBig: true })
  }
}

const itemOf = (view: WarotView, entry: Told) => (entry.type === 'fight' ? fightInfo(view, entry) : lineOf(view, entry))

/** Everything that has happened, oldest first. */
export function warLog(view: WarotView): LogGroup[] {
  const groups: LogGroup[] = []
  let turn = 0
  let round = 0
  const start = (title: string, short: string, more: Partial<LogGroup> = {}) => {
    const group: LogGroup = { title, short, whose: null, round: null, items: [], ...more }
    groups.push(group)
    return group
  }
  for (const entry of view.log) {
    if (entry.type === 'round') {
      turn = 0
      round = entry.round
      const name = view.players[entry.first].name
      start(`Start of round ${round}`, 'Start', { round }).items.push({ kind: 'line', text: `${name} ${entry.first === view.you ? 'go' : 'goes'} first` })
    } else if (entry.type === 'turn') {
      turn++
      const { name } = view.players[entry.seat]
      start(`Turn ${turn}, ${name}`, `${turn} ${name}`, { whose: entry.seat === view.you ? 'you' : 'them' })
    } else {
      if (entry.type === 'roundEnd') start(`End of round ${entry.round}`, 'End')
      const group = groups.at(-1) ?? start('Before the game', 'Before')
      group.items.push(itemOf(view, entry))
    }
  }
  if (view.phase === 'gameOver') {
    const text = view.champion === null ? 'The game is a draw' : `${view.players[view.champion].name} won the game`
    ;(groups.at(-1) ?? start('End', 'End')).items.push({ kind: 'line', text, isBig: true })
  }
  return groups.filter(({ items, round: starts }) => items.length > 0 || starts !== null)
}

/** The newest thing that happened, in words. */
export function newest(view: WarotView): string {
  const last = view.log.findLast((entry): entry is Told => entry.type !== 'turn' && entry.type !== 'round')
  return last ? itemOf(view, last).text : ''
}
