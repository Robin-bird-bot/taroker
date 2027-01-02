import { ownerOf } from '../../engine/people'
import type { PublicLogEntry } from '../../games/taroker/view'
import type { TarokerScene } from './tableData'
import { HAND } from '../../games/taroker/hands'
import { ritualOf, type TarotId } from '../../games/taroker/state'
import type { LogLine } from '../table/Panel'
import type { KeptMove } from '../../online/history'
import type { ToldMove } from '../report/atTable'
import { colorOf, dyeAt } from '../table/people'
import { suitName } from '../cards/catalogue'
import { yourself } from './sight'
import { burdenName, listed, plural, rankWord, result, ritualName, skyCard, tarotName, withArticle } from './words'

/* What has happened, in words: on the table, in the log and for screen readers. Never a card that is hidden. */

type Entry<Type> = Extract<PublicLogEntry, { type: Type }>

/** Everything that has happened since this round began. */
export const thisRound = (view: TarokerScene) => view.log.slice(view.log.findLastIndex((entry) => entry.type === 'round'))

export const roundName = (view: TarokerScene) => (view.tiebreak > 0 ? 'Tiebreak' : `Round ${view.round}`)

const nameOf = (view: TarokerScene, seat: number) => view.players[seat].name
/** "your" or "Ash's" */
const whose = (view: TarokerScene, seat: number, by: number) => (seat === by ? (seat === view.you ? 'your own' : 'their own') : seat === view.you ? 'your' : ownerOf(nameOf(view, seat)))

function tarotPlayed(view: TarokerScene, { seat, tarot, on, at }: Entry<'tarot'>): string {
  const name = `played ${tarotName(tarot)}`
  if (on) return `${name} on ${whose(view, on.seat, seat)} ${HAND[on.hand].name}`
  if (at !== undefined) return `${name} on ${at === view.you ? 'you' : nameOf(view, at)}`
  return tarot === 'wheel-of-fortune' ? `${name} and skipped the turn` : name
}

const cardsOf = (count: number) => plural(count, 'card')
const guessed = ({ suit, isRight }: Entry<'chose'>) => `guessed ${suitName(suit!)} and was ${isRight ? 'right' : 'wrong'}`
const thrown = ({ cards }: Entry<'chose'>, whose: string) => (cards === 0 ? `kept the next cards of ${whose} deck` : `discarded ${cardsOf(cards)} from ${whose} deck`)
/** What came of a themed Tarot. `whose` is "your" or "their", and `who` a player it was about. */
const THEMED: Partial<Record<TarotId, (entry: Entry<'chose'>, whose: string, who: string) => string>> = {
  'fiery-devil': ({ cards }) => `burned ${plural(cards, 'face card')}`,
  'fiery-sun': ({ cards, rank }) => `burned every ${rankWord(rank!, 1)}: ${cardsOf(cards)}`,
  'fiery-lovers': () => 'joined two hands into one',
  'fiery-wheel': ({ cards }, _, who) => `passed ${cardsOf(cards)} to ${who}`,
  'fiery-fool': (_, whose) => `burned the top card of ${whose} deck`,
  'celestial-justice': thrown,
  'celestial-magician': thrown,
  'celestial-moon': ({ cards }, whose) => (cards === 0 ? `put the next cards of ${whose} deck in order` : `discarded ${cardsOf(cards)} from ${whose} deck`),
  'celestial-star': ({ cards }, whose) => (cards === 0 ? `took ${whose} own cards back` : `traded ${cardsOf(cards)}`),
  'celestial-judgement': ({ cards }, whose) => (cards === 0 ? 'added no cards' : `added ${cardsOf(cards)} to ${whose} hands`),
  'celestial-fool': () => 'swapped a face-down Joker for the real card',
  'corrupted-priestess': ({ cards, points }) => `swapped ${cardsOf(cards)}${points ? ', and it is another hand now' : ''}`,
  'corrupted-tower': ({ cards, points }) => (cards === 0 ? 'built nothing' : `built a second hand worth ${points}`),
  'corrupted-hierophant': ({ cards }) => (cards === 0 ? 'kept the Rituals' : `discarded ${plural(cards / 2, 'Ritual')} and drew ${cardsOf(cards)}`),
  'plagued-justice': ({ cards }) => `drew ${cardsOf(cards)}`,
  'plagued-hermit': () => 'took one more card with Plagued Hermit',
  'plagued-priestess': ({ cards, points = 0 }) => `put ${cardsOf(cards)} there: ${points || '-0'}`,
  'plagued-world': ({ cards }, whose) => `put ${plural(cards, 'Plagued Tarot')} back in ${whose} deck`,
  'plagued-devil': ({ cards }, whose) => `took ${cardsOf(cards)} from ${whose} discard pile`,
  'plagued-death': ({ cards }) => `took ${cardsOf(cards)} out of other hands`,
  'plagued-fool': ({ cards, rank }) => (cards === 0 ? 'put a card back and got rid of Plagued Fool' : `put Plagued Fool in the place of a ${rank ? rankWord(rank, 1) : 'Joker'}`),
  'hexed-justice': ({ cards }) => `made rivals discard ${cardsOf(cards)}`,
  'hexed-moon': () => 'chose the card that gains 8',
  'hexed-hierophant': ({ cards }) => (cards === 0 ? 'swapped nothing' : `swapped ${cardsOf(cards)} with Hexed Hierophant`),
  'hexed-magician': guessed,
  'hexed-emperor': ({ cards }, whose) => `put ${whose} next ${plural(cards, 'Tarot')} in order`,
  'hexed-hanged-man': (entry) => (entry.suit ? guessed(entry) : 'lost the card that was bet'),
  'hexed-star': ({ points = 0 }) => (points > 0 ? `gained ${points} from Hexed Star: no other hand is of that kind` : `took ${-points} from every other hand of that kind with Hexed Star`),
  'hexed-fool': ({ cards, rank }) => `made rivals discard every ${rankWord(rank!, 1)}: ${cardsOf(cards)}`,
}
/** What someone picked when a Tarot asked. */
function chose(view: TarokerScene, entry: Entry<'chose'>): string {
  const { seat, tarot, rank, cards, at } = entry
  const themed = THEMED[tarot]
  if (themed) return themed(entry, seat === view.you ? 'your' : 'their', at === view.you ? 'you' : at === undefined ? '' : nameOf(view, at))
  if (tarot === 'justice') return cards === 0 ? `asked for ${rankWord(rank!, 2)}, but nobody had one` : `took ${cards} ${rankWord(rank!, cards)}`
  if (tarot === 'sun') return `burned every ${rankWord(rank!, 1)}: ${plural(cards, 'card')}`
  if (tarot === 'magician') return `kept 1 card and discarded ${cards}`
  const pile = at === undefined ? (seat === view.you ? 'your' : 'their') : at === view.you ? 'your' : ownerOf(nameOf(view, at))
  return cards === 0 ? `left ${pile} draw pile alone` : `discarded ${plural(cards, 'card')} from ${pile} draw pile`
}

const [TOME_OF_DIMENSIONS, SIGIL_OF_ROYALSTART] = [243, 52]
/** Chance picks the rank for Tome of Transport and Tome of Attraction. */
const isByChance = (ritual: number) => [241, 242].includes(ritualOf(ritual))
/** What a Ritual did, or what someone did with one. Nothing when everyone can see it anyway. */
function ritualDid(view: TarokerScene, { seat, ritual, did, with: partner, wrapped, via, ranks, suits, constellation, at, points, tarots, cards, tarot }: Entry<'ritual'>): string {
  const name = ritualName(ritual)
  if (did === 'placed') {
    const found = via === undefined ? '' : `, found by ${ritualName(via)}`
    return `played ${name}${partner ? ` with ${ritualName(partner)}` : ''}${wrapped ? ' in Linen Wraps' : ''}${found}`
  }
  if (did === 'away') return `threw away ${name}`
  if (did === 'back') return `took back ${name}${partner ? ` and ${ritualName(partner)}` : ''}`
  if (did === 'opened') return `opened ${name}`
  if (did === 'chose') {
    if (ranks) return `${isByChance(ritual) ? 'got' : 'picked'} ${listed(ranks.map((rank) => rankWord(rank, 2)))} for ${name}`
    if (suits) return `picked ${suits.map(suitName).join(' into ')} for ${name}`
    if (constellation) return `changed the Constellation to ${skyCard(constellation).name}`
    if (partner) return `copied ${ritualName(partner)}`
    if (tarots && at !== undefined) return `copied one of ${whose(view, at, seat)} Tarots`
    if (cards !== undefined) return `${ritualOf(ritual) === TOME_OF_DIMENSIONS ? 'kept' : 'discarded'} ${plural(cards, 'card')} with ${name}`
    return `used ${name}`
  }
  if (did === 'gave') {
    if (tarots) return `drew ${plural(tarots, 'Tarot')} from ${name}`
    if (points) return `${points > 0 ? 'gained' : 'lost'} ${Math.abs(points)} from ${name}`
    if (ritualOf(ritual) === SIGIL_OF_ROYALSTART) return `discarded a hand without face cards for ${name}`
    if (cards) return `drew ${plural(cards, 'card')} from ${name}`
    return `drew a Ritual from ${name}`
  }
  return `used ${name}${tarot ? ` to take away ${tarotName(tarot)}` : ''}`
}

/** What the Constellation did for a player, or to them. */
function skyDid(view: TarokerScene, { seat, sky, did, cards = 0, tarots = 0, points = 0, plays, places = 0, wins, rank, on, own }: Entry<'sky'>): string {
  const { name } = skyCard(sky)
  switch (did) {
    case 'gave':
      if (rank) return `drew ${/^[A8]/.test(rank) ? 'an' : 'a'} ${rankWord(rank, 1)} from ${name}`
      if (plays) return `got another play turn from ${name}`
      if (places) return `can hold ${plural(places, 'more card')}`
      if (tarots) return `drew ${plural(tarots, 'Tarot')} from ${name}`
      return points ? `gained ${points} from ${name}` : `drew ${plural(cards, 'extra card')} from ${name}`
    case 'took':
      if (on) return `threw a Sword at ${whose(view, on.seat, seat)} hand: -${points}`
      if (wins) return `lost a victory to ${name}`
      return tarots ? `lost ${plural(tarots, 'Tarot')} to ${name}` : `lost ${points} to ${name}`
    case 'changed':
      return `had ${plural(cards, 'card')} changed by ${name}`
    case 'threw':
      return `discarded ${plural(cards, 'card')} for ${name}`
    case 'back':
      return `got ${plural(tarots, 'Tarot')} back from ${name}`
    case 'rests': {
      const names = (own?.tarots ?? []).map((held) => tarotName(held))
      return `can use ${names.length > 0 ? listed(names) : plural(tarots, 'Tarot')} again after the round`
    }
    case 'helped':
      return 'had no hand to play, and may discard for a play turn'
    case 'stuck':
      return 'had no hand to play and no cards to draw, so their round is over'
    case 'won':
      return `reached ${points} points. Everyone else has one more turn`
  }
}

/** How a Burden came or went. That it lost a stack can be seen on its badge. */
function burdenDid({ burden, did, stacks, suit, by }: Entry<'burden'>): string | null {
  const how = by === undefined ? '' : ` with ${ritualName(by)}`
  if (did === 'blocked') return `blocked ${burdenName(burden)}${how}`
  if (did === 'faded') return null
  if (did === 'got') return `received ${burdenName(burden)}${stacks === 1 ? '' : ` x${stacks}`}${suit ? `, for ${suitName(suit)}` : ''}`
  return `${did === 'cured' ? 'cured' : 'got rid of'} ${burdenName(burden)}${how}`
}

const choosing = (view: TarokerScene) => view.players.flatMap(({ isChoosing }, seat) => (isChoosing ? [seat] : []))
/** Who everybody is waiting for while themes or Rituals are chosen. */
export const waitingFor = (view: TarokerScene, seats: number[]) => `Waiting for ${listed(seats.map((seat) => nameOf(view, seat)))}`

/** The last thing that happened, unless it is a hand, which shows itself. */
export function message(view: TarokerScene): string {
  if (view.phase === 'themes') return view.themes || view.watching ? waitingFor(view, choosing(view)) : ''
  if (view.phase !== 'playing' && view.phase !== 'rituals') return ''
  const last = thisRound(view).at(-1)
  if (last?.type === 'discard') return `${nameOf(view, last.seat)} discarded ${plural(last.count, 'card')}`
  if (last?.type === 'tarot') return `${nameOf(view, last.seat)} ${tarotPlayed(view, last)}`
  if (last?.type === 'chose') return `${nameOf(view, last.seat)} ${chose(view, last)}`
  if (last?.type === 'ritual') return `${nameOf(view, last.seat)} ${ritualDid(view, last)}`
  if (last?.type === 'sky') return `${nameOf(view, last.seat)} ${skyDid(view, last)}`
  return last?.type === 'round' && view.tiebreak > 0 ? 'One hand each, no discards' : ''
}

/** Discards are face down, so the log only ever says how many. */
export function logLines(view: TarokerScene): LogLine[] {
  const who = (seat: number) => ({ name: nameOf(view, seat), color: colorOf(seat), dye: dyeAt(seat) })
  const lines: LogLine[] = []
  let round = 0
  let isTiebreak = false
  for (const entry of view.log) {
    switch (entry.type) {
      case 'round':
        // A tiebreak belongs to the round that ended in a tie, so its number does not go up.
        isTiebreak = entry.round === round
        round = entry.round
        lines.push({ text: `${isTiebreak ? 'Tiebreak' : `Round ${round}`} · ${skyCard(entry.constellation).name}`, isHeading: true })
        break
      case 'roundEnd': {
        const what = isTiebreak ? 'the tiebreak' : 'the round'
        if (entry.winners.length === 0) lines.push({ text: `Nobody won ${what}` })
        else if (entry.winners.length === 1) lines.push({ who: who(entry.winners[0]), text: `won ${what}` })
        else lines.push({ text: `${listed(entry.winners.map((seat) => nameOf(view, seat)))} tied ${what}` })
        break
      }
      case 'play': {
        if (entry.hand.faceDown && entry.hand.cards.length === 0) {
          lines.push({ who: who(entry.seat), text: `played ${plural(entry.hand.size, 'card')} face down` })
          break
        }
        const along = entry.hand.tarots.map(({ tarot }) => tarotName(tarot))
        lines.push({ who: who(entry.seat), text: `played ${withArticle(entry.hand)}${along.length > 0 ? ` with ${listed(along)}` : ''}${entry.spare ? ` and lost ${plural(entry.spare, 'card')}` : ''}${entry.isBySky ? ` for ${skyCard(view.constellation).name}` : ''}: ${entry.hand.total}` })
        break
      }
      case 'discard':
        lines.push({ who: who(entry.seat), text: `discarded ${plural(entry.count, 'card')}` })
        break
      case 'tarot':
        lines.push({ who: who(entry.seat), text: `${tarotPlayed(view, entry)}${entry.on ? `: ${entry.on.change < 0 ? '-' : '+'}${Math.abs(entry.on.change)}` : ''}` })
        break
      case 'chose':
        lines.push({ who: who(entry.seat), text: chose(view, entry) })
        break
      case 'ritual':
        lines.push({ who: who(entry.seat), text: ritualDid(view, entry) })
        break
      case 'sky':
        lines.push({ who: who(entry.seat), text: skyDid(view, entry) })
        break
      case 'burden': {
        const text = burdenDid(entry)
        if (text) lines.push({ who: who(entry.seat), text })
      }
    }
  }
  if (view.phase === 'gameOver') {
    for (const seat of view.champions) lines.push({ who: who(seat), text: view.champions.length > 1 ? 'shares the game' : 'won the game' })
    if (view.champions.length === 0) lines.push({ text: 'Nobody won the game' })
  }
  return lines
}

/** What the log said about some moves, for whoever looks for bad ones. */
export const movesSaid = (view: TarokerScene, moves: KeptMove[]): ToldMove[] =>
  moves.map(({ id, seat, from, to }) => {
    const upTo = (end: number) => logLines({ ...view, phase: 'playing', log: view.log.slice(0, end) })
    const lines = upTo(to).slice(upTo(from).length).filter(({ isHeading }) => !isHeading)
    return { id, name: nameOf(view, seat), color: colorOf(seat), text: lines.map(({ who, text }) => (who && who.name !== nameOf(view, seat) ? `${who.name} ${text}` : text)).join('. ') || 'did something you cannot see' }
  })

export function spoken(view: TarokerScene): string {
  if (view.phase === 'themes') return view.themes || view.watching ? waitingFor(view, choosing(view)) : 'Choose the themes for your Tarot deck'
  if (view.phase === 'roundEnd' || view.phase === 'gameOver') return result(view)
  const last = thisRound(view).at(-1)
  const sky = skyCard(view.constellation)
  const first = `${roundName(view)}. ${sky.name}: ${sky.short} ${view.dealer === view.you ? 'You go' : `${nameOf(view, view.dealer)} goes`} first`
  const said = last?.type === 'play' ? (last.hand.faceDown && last.hand.cards.length === 0 ? `${nameOf(view, last.seat)} played ${plural(last.hand.size, 'card')} face down` : `${nameOf(view, last.seat)} played ${withArticle(last.hand)} for ${last.hand.total}`) : !last || last.type === 'round' ? first : message(view)
  if (view.pending?.seat === view.you) return `${said}. Your choice`
  if (view.phase === 'rituals' && !view.pending) {
    return yourself(view).isChoosing ? `${said}. Choose your Rituals` : waitingFor(view, choosing(view))
  }
  return `${said}. ${(view.pending?.seat ?? view.turn) === view.you ? 'Your turn' : `${nameOf(view, view.pending?.seat ?? view.turn)} is thinking`}`
}
