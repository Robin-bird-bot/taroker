import { ownerOf } from '../../engine/people'
import { isJoker, type PlayingCard } from '../../engine/cards'
import { LASH_OUT } from '../../games/warot/fights'
import type { FightEntry, LogEntry, ManaGain, Side as Fighter } from '../../games/warot/log'
import type { Color, PerkId } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import type { KeptMove } from '../../online/badMoves'
import type { ToldMove } from '../table/BadMove'
import { changeInfo, offerInfo, offerTitle, perkInfo, perkTitle, tarotInfo, tarotName, type ChangeInfo, type PerkInfo, type TarotInfo } from './info'
import { isItemEntry, itemLine, type ItemEntry } from './itemLines'
import { capital, DRAWS, theCard, isYours } from './words'
import type { Dye } from '../feel/dyes/dyes'
import { dyeAt } from '../table/people'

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
  dye?: Dye
  card: PlayingCard | null
  /** It lived and turned back over, so nobody remembers what it was. */
  isDownAgain: boolean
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
  /** Justice, or the perk that attacked. Null for a normal attack. */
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

/** "3 of Cups", without "the" or "a". */
const bare = (card: PlayingCard | null) => theCard(card).replace(/^(the|a) /, '')
const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0])

type Told = Exclude<LogEntry, { type: 'turn' | 'round' }>
const lost = (entry: FightEntry, side: Fighter) => entry.lost.some(({ seat, lane }) => seat === side.seat && lane === side.lane)

function whyOf({ why, how, sides, winner, shield }: FightEntry): string {
  const [a, d] = [how === 'lash-out' ? LASH_OUT : (sides[0].numbers?.attack ?? 0), sides[1].numbers?.defense ?? 0]
  const jokers = sides.filter(({ card }) => card && isJoker(card)).length
  switch (why) {
    case 'shield':
      return `${sides[0].card || how === 'lash-out' ? `${a} attack` : 'An attack you could not see'} against ${shield!.ice ? 'ice, which breaks from anything' : `a shield of ${shield!.value}`}`
    case 'joker':
      return 'A Joker always loses a fight'
    case 'ace':
      return 'An Ace beats a face card'
    case 'red':
      return jokers === 2 ? 'Two Jokers, and red beats black' : `Both ${a}, and red beats black`
    case 'tie':
      return jokers === 2 ? 'Two Jokers of the same color' : `Both ${a}, and the same color`
    case 'missed':
      return 'Attacks on a Slippery 3 miss half the time'
    case 'cautious':
      return 'An 8, 9 or 10 cannot kill a Cautious Ace'
    case 'numbers':
      return winner === 'attacker' ? `${a} attack beats ${d} defense` : `${d} defense stops ${a} attack`
    default:
      return ''
  }
}

function sideInfo(view: WarotView, entry: FightEntry, i: 0 | 1): LogSide {
  const side = entry.sides[i]
  const { seat, card, numbers, perks } = side
  const changes = (numbers?.changes ?? []).map(changeInfo)
  // A perk that did not change the numbers still says why something else happened.
  for (const perk of perks) if (!changes.some((change) => change.perk?.id === perk.id)) changes.push({ perk: perkInfo(perk), name: perkInfo(perk).name, attack: 0, defense: 0 })
  const isBroken = entry.shield?.broke === true
  return {
    whose: seat === view.you ? 'you' : 'them',
    name: view.players[seat].name,
    dye: dyeAt(seat),
    card,
    isDownAgain: side.again === true,
    isGlowing: !!numbers?.changes.some(({ from }) => from.by === 'tarot' && from.id === 'sun'),
    attack: entry.how === 'lash-out' && i === 0 ? LASH_OUT : (numbers?.attack ?? null),
    defense: entry.how === 'lash-out' && i === 0 ? null : (numbers?.defense ?? null),
    start: numbers?.start ?? null,
    shield: i === 1 && !entry.shield?.ice ? (entry.shield?.value ?? null) : null,
    changes,
    mana: entry.mana.filter((gained) => gained.seat === seat).map(({ color }) => color),
    won: entry.shield ? isBroken === (i === 0) : entry.winner === (i === 0 ? 'attacker' : 'defender'),
    lost: lost(entry, side),
  }
}
const TITLES = { attack: null, justice: 'Justice', ranged: 'Ranged', 'lash-out': 'Lash Out', counter: 'Counter', controlled: 'Mind Control' }

function fightInfo(view: WarotView, entry: FightEntry): LogFight {
  const { how, why, winner, tie, shield, mine, kamikaze, scout } = entry
  const sides: LogFight['sides'] = [sideInfo(view, entry, 0), sideInfo(view, entry, 1)]
  const [a, d] = sides
  const title = TITLES[how]
  const won = winner === 'attacker' ? a : winner === 'defender' ? d : null
  const result = shield
    ? shield.ice ? 'The ice broke' : shield.broke ? 'The shield broke' : 'The shield held'
    : why === 'missed' ? 'The attack missed'
    : tie ? `A tie, both ${tie === 'stay' ? 'stayed' : 'died'}`
    : won ? `${won.name} won` : 'Both stayed'
  /** What became of a card, apart from the one it was about. */
  const fate = ({ seat, card, instead }: FightEntry['lost'][number]) =>
    instead === undefined ? `${view.players[seat].name} lost ${theCard(card)}` : `${capital(theCard(card))} was a lamb and died instead`

  const back = entry.lost.filter((shown) => shown.back)
  const notes = [
    whyOf(entry),
    ...(tie === 'die' ? [] : entry.lost.filter((shown) => !shown.back && !shown.under).map(fate)),
    ...entry.lost.filter((shown) => shown.under).map(({ seat, card }) => `${capital(theCard(card))} went under ${isYours(view, seat) ? 'your' : ownerOf(view.players[seat].name)} deck`),
    ...back.map(({ seat, card }) => `${capital(theCard(card))} went back to ${isYours(view, seat) ? 'your' : ownerOf(view.players[seat].name)} hand`),
    scout ? `${a.card ? capital(theCard(a.card)) : 'The attacker'} got away` : '',
    how === 'ranged' && winner !== 'attacker' && !shield && why !== 'missed' ? 'It attacked from the hand, so it is safe' : '',
    mine ? 'Its Mine killed the attacker too' : '',
    kamikaze ? 'The Ace took the other card with it' : '',
  ].filter(Boolean)

  const owned = ({ whose, name, card, isDownAgain }: LogSide) => {
    const its = whose === 'you' && !view.watching ? 'your' : ownerOf(name)
    if (isDownAgain) return `${its} face-down card`
    return card ? `${its} ${bare(card)}` : 'a card you could not see'
  }
  const points = (value: number | null) => (value === null ? '' : ` (${value})`)
  const [first, second] = [`${how === 'justice' || how === 'lash-out' ? title : capital(owned(a))}${points(a.attack)}`, `${owned(d)}${points(d.defense)}`]
  const text = shield
    ? shield.ice ? `${first} broke the ice around ${owned(d)}` : `${first} ${shield.broke ? 'broke' : 'did not break'} a shield of ${shield.value}`
    : why === 'missed' ? `${first} missed ${second}`
    : !won && !tie ? `${first} and ${second} both stayed`
    : tie
      ? `${first} tied with ${second}. ${tie === 'stay' ? 'Both stayed' : 'Both died'}`
      : winner === 'attacker'
        ? `${first} beat ${second}${mine && entry.lost.some(({ seat }) => seat === entry.sides[0].seat) ? ', but its Mine killed it too' : ''}`
        : `${first} ${how === 'lash-out' ? 'did not beat' : 'lost to'} ${second}${scout ? ' and got away' : kamikaze ? ' and took it along' : ''}`
  return { kind: 'fight', title, sides, result, winner: won?.whose ?? null, notes, text }
}

type PerkUsed = Extract<LogEntry, { type: 'perk' }>
/** What a used perk did. The other player often only learns which one it was, and sometimes not even that. */
function perkLine(view: WarotView, { seat, perk, lane, cards, amount = 0 }: PerkUsed): LogLine {
  const isYou = isYours(view, seat)
  const who = view.players[seat].name
  const your = isYou ? 'your' : ownerOf(who)
  if (!perk) return { kind: 'line', text: `${who} used a perk in secret` }
  const info = perkInfo(perk)
  const [first, second] = cards.map(({ card }) => card)
  const seen = cards.flatMap(({ card }) => card ?? [])
  const the = (card: PlayingCard | null | undefined) => (card ? bare(card) : 'card')
  const place = lane === null ? '' : ` in lane ${lane + 1}`
  const texts: Partial<Record<PerkId, string>> = {
    backup: first ? `${capital(theCard(first))} took its place${place}` : `A card from ${your} hand took its place${place}`,
    knight: first && second ? `${capital(your)} ${bare(first)} became ${theCard(second)} for the round` : `A card in ${your} hand became a Queen for the round`,
    bodyguard: `${first ? `${capital(your)} ${bare(first)}` : `${capital(your)} card${place}`} got a shield of ${amount}`,
    demoralizing: `${isYours(view, 1 - seat) ? 'Your' : ownerOf(view.players[1 - seat].name)} cards lose ${Math.abs(amount)} attack for 2 turns`,
    shapeshifter: first && second ? `${capital(your)} ${bare(first)} became a copy of ${theCard(second)} for 2 turns` : `${capital(your)} card${place} became a copy of another`,
    devouring: `${capital(your)} Jack devoured ${theCard(first ?? null)} and got +${amount} attack and defense`,
    lamb: `${capital(your)} ${the(first)} is a lamb`,
    mighty: `${capital(your)} ${the(first)} has +${amount} attack this turn`,
    taunt: `${capital(your)} ${the(first)} is taunting. Attacks can only go for it`,
    'time-bomb': `${capital(your)} ${the(first)} is a Time Bomb`,
    subterfuge: `${capital(theCard(first ?? null))} came in${place} and ${theCard(second ?? null)} went to ${your} hand`,
    'shield-pack': `${first ? `${capital(your)} ${bare(first)}` : `${capital(your)} card${place}`} got a shield of ${amount}`,
    commander: first ? `${capital(your)} ${bare(first)} attacks as well` : `${who} sent another card to attack`,
    organize: `All of ${your} cards attack`,
    intel: `${who} looked at one of ${isYours(view, 1 - seat) ? 'your' : ownerOf(view.players[1 - seat].name)} cards`,
  }
  return { kind: 'line', text: texts[perk.id] ?? `${who} used ${info.name}`, perk: info, ...(seen.length > 0 && { cards: seen }) }
}

const colorsOf = (mana: ManaGain[]) => mana.map(({ color }) => color)

function lineOf(view: WarotView, entry: Exclude<Told, { type: 'fight' } | ItemEntry>): LogLine {
  const line = (text: string, more: Partial<LogLine> = {}): LogLine => ({ kind: 'line', text, ...more })
  const isYou = 'seat' in entry && isYours(view, entry.seat)
  const who = 'seat' in entry ? view.players[entry.seat].name : ''
  /** Whoever it was done to, as "your" or by name. */
  const others = 'seat' in entry && !isYours(view, 1 - entry.seat) ? ownerOf(view.players[1 - entry.seat].name) : 'your'
  const yours = isYou ? 'your' : ownerOf(who)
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
      if (entry.ability === 'joker') return line(`${who} used a Joker and saw ${others} cards`)
      return entry.became ? line(`${who} used a 2. It became ${theCard(entry.became)}`, { cards: [entry.became] }) : line(`${who} used a 2 to change a card`)
    case 'armed':
      return line(`${who} armed ${theCard(entry.card)}`, { cards: [entry.card] })
    case 'swap':
      return line(`${who} swapped ${theCard(entry.out.card)} for ${theCard(entry.in.card)}`, { cards: [entry.out.card, entry.in.card] })
    case 'reaped':
      return line(`Death took ${entry.lost.map(({ card }) => theCard(card)).join(' and ')}`, { tarot: tarot('death'), cards: entry.lost.map(({ card }) => card), mana: colorsOf(entry.mana) })
    case 'sacrifice':
      return line(`${who} gave ${theCard(entry.card.card)} to The Devil`, { tarot: tarot('devil'), cards: [entry.card.card], mana: entry.mana })
    case 'shuffled':
      if (entry.by) return line(`Smoke shuffled ${yours} cards in play`)
      return line(`${who} shuffled ${isYou ? 'your' : 'the'} cards in play`, { tarot: tarot('chariot') })
    case 'perk':
      return perkLine(view, entry)
    case 'turnedBack':
      return line(entry.from ? `${capital(yours)} ${bare(entry.from)} turned back into ${theCard(entry.into)}` : `One of ${yours} cards turned back`, entry.from ? { cards: [entry.from, entry.into] } : {})
    case 'bomb': {
      const broken = entry.shields.map(({ lane, value, broke, ice }) => `. The ${ice ? 'ice' : `shield of ${value}`} in lane ${lane + 1} ${broke ? 'broke' : 'held'}`)
      return line(`${capital(yours)} Time Bomb went off${broken.join('')}`, { perk: perkInfo(entry.perk), cards: [entry.card.card] })
    }
    case 'blast':
      return line(entry.lost.length > 0 ? `The blast hit ${listed(entry.lost.map(({ card, instead }) => `${theCard(card)}${instead === undefined ? '' : ', a lamb that died instead'}`))}` : 'The blast hit nothing', {
        perk: perkInfo(entry.perk), cards: entry.lost.map(({ card }) => card), mana: colorsOf(entry.mana),
      })
    case 'askedDraw':
      return line(entry.on ? `${who} asked for a draw` : `${who} no longer ${isYou ? 'ask' : 'asks'} for a draw`)
    case 'tookBack':
      return line(`${who} put ${theCard(entry.card.card)} back under ${isYou ? 'your' : 'the'} deck`, { tarot: tarot('temperance'), cards: [entry.card.card] })
    case 'judged':
      return line(entry.card ? `${who} discarded ${others} ${bare(entry.card)}` : `${who} discarded nothing`, {
        tarot: tarot('judgement'),
        ...(entry.card && { cards: [entry.card] }),
      })
    case 'slept':
      return line(`Null kept ${yours} ${tarotName(entry.tarot)} asleep`, { tarot: tarot(entry.tarot) })
    case 'attached':
      return line(`${who} put ${perkTitle(perkInfo(entry.perk))} on ${tarotName(entry.tarot)}`, { perk: perkInfo(entry.perk) })
    case 'deleted':
      return entry.perk
        ? line(`${who} deleted ${perkTitle(perkInfo(entry.perk))}`, { perk: perkInfo(entry.perk) })
        : line(`${who} deleted ${tarotName(entry.tarot!)}`, { tarot: tarot(entry.tarot!) })
    case 'roundEnd':
      return line(entry.winner === null ? `Nobody won the round${entry.draw ? `. ${DRAWS[entry.draw]}` : ''}` : `${view.players[entry.winner].name} won the round`, { isBig: true })
  }
}

const itemOf = (view: WarotView, entry: Told) => (entry.type === 'fight' ? fightInfo(view, entry) : isItemEntry(entry) ? itemLine(view, entry) : lineOf(view, entry))

/** Everything that has happened, oldest first. */
/** What the log says about some moves of computer players, for whoever looks for bad ones. */
export const movesTold = (view: WarotView, moves: KeptMove[]): ToldMove[] =>
  moves.map(({ id, from, to }) => {
    const upTo = (end: number) => warLog({ ...view, log: view.log.slice(0, end) }).flatMap(({ title, items }) => items.map(({ text }) => ({ title, text })))
    const lines = upTo(to).slice(upTo(from).length)
    return { id, name: lines[0]?.title ?? 'In between', color: 'var(--them)', text: lines.map(({ text }) => text).join('. ') || 'Something you cannot see' }
  })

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
      start(`Start of round ${round}`, 'Start', { round }).items.push({ kind: 'line', text: `${entry.coin ? 'A coin decided: ' : ''}${entry.coin && isYours(view, entry.first) ? 'you' : name} ${isYours(view, entry.first) ? 'go' : 'goes'} first` })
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
