import type { Brain } from '../../../engine/brains'
import { isJoker, RANKS, type PlayingCard, type Rank } from '../../../engine/cards'
import { random, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { changeTwo } from '../abilities'
import { fight, isFace, strength } from '../cards'
import { LASH_OUT } from '../fights'
import { manaHeld } from '../mana'
import { numbers, perksOf, type Owner } from '../numbers'
import { PERKS } from '../perks'
import { createGame, warot, type WarotAction } from '../rules'
import { other, QUIET_TURNS, type Lane, type Offer, type Perk, type TarotId, type WarotState } from '../state'
import { costOf } from '../tasks'
import type { Aim } from '../uses'
import type { SeenChoice, SeenPlayer, WarotView } from '../view'
import { newMemory, watch, type Memory } from './memory'
import { chosenItems, openingCard } from './before'
import { mindOf, quickly, type Mind } from './mind'
import { auctionMove, packMove } from './bidding'
import { worthAfter, worthAnswered } from './rollout'
import type { Guess } from './imagine'
import { worthOf } from './position'
import { guessesOf, judge, mean, worthNow, type Judged } from './trying'
import { valueOf } from './strength'
import { alive, charm, softened, traitsOf } from './style'
import { keptValue, needsOf, packedValue } from './value'

export { newMemory, watch, type Memory } from './memory'
export { measuring, MINDS, mindOf, quickly, type Mind } from './mind'

/** What a card is worth keeping for. A Joker is weak in a fight but useful, and an Ace beats every face card. */
const worth = (card: PlayingCard, now = { attack: 0, defense: 0 }) => {
  if (isJoker(card)) return 0.35
  const bonus = (now.attack + now.defense) / 2 - (now.attack === 0 && now.defense === 0 ? 0 : strength(card.rank))
  return Math.min(1.3, Math.max(0.1, 0.12 + (card.rank === 'A' ? 0.25 : strength(card.rank) / 14) + bonus * 0.05))
}
/** What a card is worth putting down. A 2 or a Joker does more by being used than by fighting. */
const promise = (card: PlayingCard, now?: { attack: number; defense: number } | null) =>
  isJoker(card) || card.rank === '2' ? 0.5 : worth(card, now ?? undefined)
const AVERAGE = 0.6
const isRoyal = (card: PlayingCard) => !isJoker(card) && isFace(card.rank)

/** The other player as this one knows them: their Tarots, perks, mana and Tower, and the cards it remembers. */
const ownerFrom = (player: SeenPlayer, known: Memory['known']): Owner => ({
  tarots: player.tarots,
  mana: player.mana,
  tower: player.tower,
  rally: null,
  sore: player.sore,
  hand: [],
  lanes: player.lanes.map((held, lane) => held && { key: `${lane}`, card: known[lane] ?? { joker: 1 }, marks: { shield: held.shield } }),
})
/** What a card of the other player would have in a lane, as far as anyone can tell. A Joker has nothing. */
const guessNumbers = (owner: Owner, card: PlayingCard, lane: Lane) => numbers([owner], 0, { key: '', card, marks: owner.lanes[lane]?.marks }, lane)
/** One red and one black card of every rank stand for all the cards there are. */
interface Target {
  card: PlayingCard
  now: { attack: number; defense: number } | null
}
const EXAMPLES = RANKS.flatMap((rank): { rank: Rank; card: PlayingCard }[] => [{ rank, card: { rank, suit: 'swords' } }, { rank, card: { rank, suit: 'cups' } }])

/** How many turns ago a card last died or was put in play. The log of a fight does not say that it was a tie, but this can always be told. */
const turnsIdle = ({ log }: WarotView) => {
  let turns = 0
  for (let at = log.length - 1; at >= 0; at--) {
    const entry = log[at]
    if (entry.type === 'turn') turns++
    else if (entry.type === 'play' || ('lost' in entry && entry.lost.length > 0)) break
  }
  return turns
}
/** After this many the bot tries something else, and after the second number it would rather have a draw. */
const [IDLE, TOO_IDLE] = [4, 24]

/** The perks and Tarots that need red mana. A bot without one has no use for the Devil. */
const spendsRed = ({ tarots }: Pick<SeenPlayer, 'tarots'>) =>
  tarots.some(({ id, perks }) => id === 'justice' || id === 'death' || perks.some((perk) => perk && costOf(perk.id).red))

/**
 * What a bot does. In a round it tries every move in the rules and takes the one with the best position after it. What a perk
 * asks and what there is to do between rounds it weighs up by rules of thumb. It only gets its own view and its own memory.
 */
export function chooseMove(view: WarotView, memory: Memory, mind: Mind = mindOf(memory)): { action: WarotAction; memory: Memory } {
  const { care } = mind
  const { actions, pending, step, you } = view
  if (actions.length === 0) throw new Error('This bot has nothing to do.')
  const me = view.players[you]
  // At an auction there can be more than two, and it does not matter who.
  const them = view.players[other(you)] ?? view.players[0]
  const mine = me.lanes.flatMap((held) => (held?.card ? [held] : []))
  const theirs = them.lanes.filter(Boolean).length
  const isLast = mine.length === 1
  const idle = turnsIdle(view)
  const inHand = (key: string) => view.hand.find((held) => held.key === key)!
  const worthAt = (lane: Lane) => {
    const { card, numbers: now } = me.lanes[lane]!
    return worth(card!, now ?? undefined)
  }
  const owner = ownerFrom(them, memory.known)

  /** What it knows about a card of theirs: the card with its real or likely numbers, or null. */
  const knownAt = (lane: Lane): Target | null => {
    const held = them.lanes[lane]!
    const card = held.card ?? memory.known[lane]
    return card ? { card, now: held.card ? held.numbers : guessNumbers(owner, card, lane) } : null
  }
  /** What could be in each lane, worked out once: the card it knows, or one of every kind. */
  const guesses = new Map<Lane, Target[]>()
  const cardsAt = (lane: Lane): Target[] => {
    const known = knownAt(lane)
    if (known) return [known]
    if (!guesses.has(lane)) guesses.set(lane, EXAMPLES.map(({ card }) => ({ card, now: guessNumbers(owner, card, lane) })))
    return guesses.get(lane)!
  }
  /** How likely an attack is to win, tie or lose, with the perks that only count in a fight. */
  const odds = (card: PlayingCard, attack: number, lane: Lane) => {
    const effects = perksOf(me, { card }).map(({ id }) => PERKS[id])
    const borrows = effects.find((effect) => effect.borrows)?.borrows
    // A card next to the one it attacks that it does not know is an average one.
    const beside = [lane - 1, lane + 1].filter((at) => them.lanes[at]).map((at) => knownAt(at)?.now?.[borrows ?? 'attack'] ?? 7)
    const lent = borrows && beside.length > 0 ? beside.reduce((sum, value) => sum + value, 0) / beside.length : null
    const others = Math.max(0, ...them.lanes.flatMap((held, at) => (held && at !== lane ? [knownAt(at)?.now?.attack ?? 7] : [])))
    const count = { attacker: 0, tie: 0, defender: 0 }
    const against = cardsAt(lane)
    for (const theirCard of against) {
      const own = perksOf(them, theirCard).map(({ id }) => PERKS[id])
      const [mineIs, theirsIs] = [isJoker(card) ? null : card.rank, isJoker(theirCard.card) ? null : theirCard.card.rank]
      let [a, d] = [borrows === 'attack' && lent !== null ? lent : attack, borrows === 'defense' && lent !== null ? lent : (theirCard.now?.defense ?? 0)]
      if (mineIs && theirsIs) {
        a += effects.reduce((sum, { attacking }) => sum + (attacking?.({ rank: theirsIs, isChanged: own.length > 0, isStrongest: (theirCard.now?.attack ?? 0) >= others }) ?? 0), 0)
        d += own.reduce((sum, { defending }) => sum + (defending?.(mineIs) ?? 0), 0)
      }
      const { winner } = fight(card, a, theirCard.card, d)
      const isSafe = winner !== 'defender' && own.some(({ safeFrom }) => mineIs && safeFrom?.includes(mineIs))
      const chance = own.some(({ dodges }) => dodges) ? 0.5 : 1
      if (!isSafe) count[winner] += chance / against.length
    }
    return { win: count.attacker, tie: count.tie, lose: count.defender }
  }
  const worthOfTheirs = (lane: Lane) => {
    const known = knownAt(lane)
    return (known ? worth(known.card) : AVERAGE) + (theirs === 1 ? 1.5 : 0) + (lane === them.tower ? 0.08 : 0)
  }
  /** What an attack is worth when losing costs this much. */
  const attackWith = (card: PlayingCard, attack: number, target: Lane, cost: number) => {
    const effects = perksOf(me, { card }).map(({ id }) => PERKS[id])
    const { shield } = them.lanes[target]!
    if (shield > 0 && !effects.some(({ pierces }) => pierces)) return attack >= shield ? 0.12 : -0.3
    const { win, tie, lose } = odds(card, attack, target)
    const value = worthOfTheirs(target)
    // A Relentless goes on after it wins, and a Kamikaze takes the other card along when it loses.
    const more = effects.some(({ follows }) => follows === 'relentless') ? win * 0.15 * (theirs - 1) : 0
    const along = effects.some(({ takesAlong }) => takesAlong) ? lose * value : 0
    return win * value + more + along - lose * cost - tie * 0.03
  }
  /** What losing this card in an attack costs. A Scout only gets weaker, and an Infinite card comes back. */
  const costAt = (lane: Lane) => {
    const effects = perksOf(me, { card: me.lanes[lane]!.card! }).map(({ id }) => PERKS[id])
    if (effects.some(({ survivesAttacking }) => survivesAttacking)) return 0.15
    return worthAt(lane) * (effects.some(({ comesBack }) => comesBack) ? 0.6 : 1) + (isLast ? 1.5 : 0)
  }
  const attackFrom = (lane: Lane, target: Lane, more = 0) => attackWith(me.lanes[lane]!.card!, (me.lanes[lane]!.numbers?.attack ?? 0) + more, target, costAt(lane))
  /** The best that an attack from this lane can do, on any of these lanes. */
  const bestFrom = (lane: Lane, targets: Lane[], more = 0) => Math.max(-1, ...targets.map((target) => attackFrom(lane, target, more)))
  const theirLanes = them.lanes.flatMap((held, lane) => (held ? [lane] : []))
  const taunting = theirLanes.filter((lane) => them.lanes[lane]!.taunting)
  const targets = taunting.length > 0 ? taunting : theirLanes
  const myLanes = me.lanes.flatMap((held, lane) => (held ? [lane] : []))
  /** How likely 10 attack from nowhere kills the card in this lane. */
  const bolt = (lane: Lane) => (them.lanes[lane]!.shield > 0 ? 0 : cardsAt(lane).filter(({ now }) => LASH_OUT > (now?.defense ?? 0)).length / cardsAt(lane).length)
  const worthInHand = (key: string) => {
    const { card, numbers: now } = inHand(key)
    return worth(card, now ?? undefined)
  }

  /** What it is worth to use a card in play for something. */
  const scoreAbility = (id: string, lane: Lane): number => {
    const { card } = me.lanes[lane]!
    const others = myLanes.filter((at) => at !== lane)
    const bestOther = Math.max(0, ...others.map(worthAt))
    switch (id) {
      case 'joker':
        return isLast ? -2 : theirLanes.filter((at) => !memory.known[at]).length * 0.12
      case 'two':
        return view.abilities[lane].some((ability) => ability.id === id && !ability.takesTurn) ? 0.9 : 0.28
      case 'mine':
        return 0.7
      case 'lash-out':
        return (theirLanes.reduce((sum, at) => sum + bolt(at), 0) / theirs) * (AVERAGE + (theirs === 1 ? 1.5 : 0))
      case 'necromancer': {
        const back = me.lost.at(-1)
        return back ? (worth(back) - worth(card!)) * 1.3 : -1
      }
      case 'shapeshifter':
        return (Math.max(0, ...view.hand.filter((held) => !isJoker(held.card)).map(({ key }) => worthInHand(key))) - worthAt(lane)) * 1.6
      case 'devouring':
        return view.hand.length > 2 && view.hand.some(({ key }) => worthInHand(key) < 0.55) ? 0.6 : -1
      case 'lamb':
        return bestOther - worthAt(lane) > 0.05 ? 0.5 : -0.2
      case 'mighty': {
        const suit = !isJoker(card!) && card!.suit
        const more = view.hand.filter((held) => !isJoker(held.card) && held.card.suit === suit).length
        return bestFrom(lane, targets, more) - bestFrom(lane, targets) > 0.04 ? 0.9 : -1
      }
      case 'organize': {
        const meeting = myLanes.filter((at) => them.lanes[at])
        return meeting.length < 2 ? -1 : meeting.reduce((sum, at) => sum + attackFrom(at, at), 0)
      }
      case 'time-bomb':
        return isLast ? -2 : theirLanes.reduce((sum, at) => sum + bolt(at), 0) * 0.35 - worthAt(lane) * 0.5
      case 'taunt':
        return others.length > 0 && bestOther > 0.55 ? 0.42 : 0.05
      default:
        return 0
    }
  }
  /** What it is worth to use a card in the hand on a lane. */
  const scoreHandUse = (key: string, lane: Lane): number => {
    const { card, numbers: now, use } = inHand(key)
    if (use!.id === 'ranged') return attackWith(card, Math.max(0, (now?.attack ?? 0) - 2), lane, 0) + 0.1
    // It is meant to go unnoticed, so rather not where the other player can see the card, or a shield draws the eye.
    if (use!.id === 'subterfuge') return 0.55 + worthInHand(key) - worthAt(lane) - (me.lanes[lane]!.open || me.lanes[lane]!.shield > 0 ? 0.35 : 0)
    return me.lanes[lane]!.shield >= 10 ? -1 : 0.1 + 0.3 * worthAt(lane)
  }

  /** What it is worth to answer a perk like this, or to skip it. */
  const scoreChoice = (at: Aim | null): number => {
    if (pending?.type !== 'choice') return 0
    const { what, about, shown } = pending
    if (at === null) return what === 'shapeshifter' || what === 'devouring' ? -2 : 0
    const key = 'card' in at ? at.card : ''
    const lane = 'lane' in at ? at.lane : -1
    switch (what) {
      case 'lamb':
        // A lamb is for a better card.
        return worthAt(about!) - worthAt(lane) - 0.05
      case 'counter':
        return 0.1 + attackWith(shown[0].card!, shown[0].numbers?.attack ?? 0, lane, 0)
      case 'backup':
        return 0.2 + promise(inHand(key).card, inHand(key).numbers) + (mine.length === 0 ? 3 : 0)
      case 'knight':
        return 0.9 - worthInHand(key)
      case 'bodyguard':
        return worthAt(lane) - (me.lanes[lane]!.shield >= 5 ? 1 : 0)
      case 'relentless':
        return attackFrom(about!, lane)
      case 'commander':
        return about === null ? bestFrom(lane, targets) - 0.05 : attackFrom(about, lane) + 0.5
      case 'shapeshifter':
        return worthInHand(key)
      case 'devouring':
        return -worthInHand(key)
      default:
        return memory.known[lane] ? 0.1 : 0.4
    }
  }

  /** Is it better off if nobody wins this round? */
  const wantsDraw = () => {
    const [mineLeft, theirsLeft] = [mine.length + view.hand.length, theirs + them.cardsInHand]
    if (view.quiet > QUIET_TURNS / 2 || idle > TOO_IDLE) return me.cardsInDeck + view.hand.length > 0 || them.cardsInDeck + them.cardsInHand === 0 || idle > 3 * TOO_IDLE
    return me.cardsInDeck > 0 && isLast && view.hand.length === 0 && theirsLeft > mineLeft + 2
  }

  const scoreUse = (id: TarotId): number => {
    if (id === 'devil') {
      return spendsRed(me) && manaHeld(me.mana) < 3 && view.hand.length > 1 && view.hand.some(({ card }) => worth(card) < 0.5 || isRoyal(card)) ? 0.5 : -1
    }
    if (id === 'justice') {
      const card = me.lost.at(-1)
      if (!card || isJoker(card)) return -1
      const attack = strength(card.rank)
      return Math.max(...them.lanes.map((held, lane) => (held ? attackWith(card, attack, lane, 0) : -1))) - 0.05
    }
    return Math.max(...me.lanes.map((held, lane) => (held && them.lanes[lane] ? reapAt(lane) : -1)))
  }
  const reapAt = (lane: Lane) => worthOfTheirs(lane) + (them.lanes[lane]!.shield > 0 ? 0.2 : 0) - worthAt(lane) - (isLast ? 2 : 0)
  /** Numbers that another perk has already. Perks for Queens work together on The Lovers. */
  const clashes = ({ ranks }: Perk, on: TarotId) =>
    ranks.filter((rank) => me.tarots.some(({ id, perks }) => !(rank === 'Q' && id === 'lovers' && on === 'lovers') && perks.some((perk) => perk?.ranks.includes(rank)))).length
  const needs = needsOf(view, softened(traitsOf(memory), mind.leans), mind.knows)
  const scoreOffer = (offer: Offer) => packedValue(needs, offer) / 100

  /** The cards it can take now. */
  const options = (step && 'options' in step && step.options) || []
  const score = (action: WarotAction): number => {
    switch (action.type) {
      case 'play': {
        const { card, numbers: now } = inHand(action.card)
        // The Tower's lane is for a strong card.
        const tower = me.tower === null ? 0 : action.lane === me.tower ? ((now?.attack ?? 0) - 7) * 0.1 : 0
        return 0.12 + promise(card, now) * 0.25 + tower * 0.25 + (isLast ? 0.35 : 0) + (view.hand.length > 5 ? 0.1 : 0)
      }
      case 'draw':
        return view.hand.length === 0 ? 0.3 : view.hand.length < 4 ? 0.16 : 0.02
      case 'attack':
        // The same attack again and again goes nowhere.
        return attackFrom(action.lane, action.target) - Math.max(0, idle - IDLE) * 0.08
      case 'useHand':
        return scoreHandUse(action.card, action.lane)
      case 'choose':
        return scoreChoice(action.at)
      case 'askDraw':
        return action.on === wantsDraw() ? 2 : -10
      case 'useAbility':
        return scoreAbility(action.ability, action.lane)
      case 'useTarot':
        return scoreUse(action.tarot)
      case 'aim':
        if ('card' in action.at) {
          const { card } = inHand(action.at.card)
          return 0.25 * Math.min(view.settings.mana - manaHeld(me.mana), isRoyal(card) ? 4 : 2) - worth(card)
        }
        if (pending?.type === 'aim' && pending.tarot === 'justice') {
          const card = me.lost.at(-1)!
          return attackWith(card, isJoker(card) ? 0 : strength(card.rank), action.at.lane, 0)
        }
        return reapAt(action.at.lane)
      case 'cancel':
        return -10
      case 'tie': {
        const after = { mine: mine.length - 1, theirs: theirs - 1 }
        if (action.choice === 'stay') return 0
        // A card that is dead already has nothing to lose.
        if (pending?.type === 'tie' && typeof pending.shown[0].lane !== 'number') return 3
        if (after.theirs === 0 && after.mine > 0) return 3
        // With nothing left to draw or play, the same two cards could tie for ever.
        if (me.cardsInDeck + view.hand.length === 0) return 1
        if (after.mine === 0) return -3
        // The same tie again goes nowhere.
        if (idle > IDLE) return 1
        const card = pending?.type === 'tie' ? pending.shown[0].card : null
        return card ? AVERAGE - worth(card) : 0
      }
      case 'shuffle':
        return action.yes ? 0.02 : 0
      case 'takeBack': {
        const card = step?.type === 'takeBack' && step.cards.find(({ key }) => key === action.card)?.card
        return card ? worth(card) : 0
      }
      case 'judge': {
        const card = step?.type === 'judge' && step.cards.find(({ key }) => key === action.card)?.card
        return card ? worth(card) : 0.1
      }
      case 'pick':
        // First of all, so that it can be put on a Tarot like the others.
        return 1 + scoreOffer(options[action.option] as Offer)
      case 'attach': {
        const perk = me.spare.find(({ key }) => key === action.perk)
        if (!perk) return -10
        const isFree = !me.tarots.find(({ id }) => id === action.tarot)!.perks[action.slot]
        return isFree ? 0.5 - 0.25 * clashes(perk, action.tarot) : -0.5
      }
      case 'keep':
        return action.perk === 'new' ? 0.05 : 0
      case 'deleteTarot': {
        if (me.tarots.length <= view.settings.most) return -5
        return 0.5 - keptValue(me.tarots.find(({ id }) => id === action.tarot)!, mind.knows) / 1000
      }
      case 'deletePerk':
        return -5
      case 'ready':
        return 0.2
      case 'first':
        return action.first === you ? 1 : 0
      default:
        return 0
    }
  }

  if (view.phase === 'playing' && !pending && view.turn === you) {
    const draw = actions.find((action) => action.type === 'askDraw' && action.on === wantsDraw())
    return playTurn(view, memory, draw ? [draw] : actions.filter(({ type }) => type !== 'askDraw'), mind)
  }
  if (pending?.type === 'choice' && pending.cards) return changeFor(view, memory, pending, mind)
  if (step?.type === 'auction') return auctionMove(view, memory, mind)
  if (step?.type === 'pack') return packMove(view, memory, mind)
  if (view.arming) return chosenItems(view, memory, Math.ceil(care / 2))
  if (view.phase === 'placing') return openingCard(view, memory, Math.ceil(care / 1.5), mind.isCreature)
  let { seed } = memory
  const guess = options.length > 0 ? 2 * mind.taste : 0.08
  let best = { action: actions[0], score: -Infinity }
  for (const action of actions) {
    let luck: number
    ;[luck, seed] = random(seed)
    const total = score(action) + luck * guess
    if (total > best.score) best = { action, score: total }
  }
  return { action: best.action, memory: { ...memory, seed } }
}

/** What its 2 had better become: whichever leaves it better off in what it imagines of the table. */
function changeFor(view: WarotView, memory: Memory, { about, cards = [] }: SeenChoice, mind: Mind): { action: WarotAction; memory: Memory } {
  const { you } = view
  const guesses = guessesOf(view, memory, mind.care, mind.reads)
  // Using a 2 takes the turn, so the other one is next.
  const worths = cards.map((card) => mean(guesses.map(({ state, known }) => worthOf({ ...changeTwo(state, you, about!, card), turn: other(you) }, you, known))))
  return { action: { type: 'choose', seat: you, at: { card: String(worths.indexOf(Math.max(...worths))) } }, memory: { ...memory, seed: memory.seed + 1 } }
}

/** Which of these Tarots it would rather have, before there is a game to look at: its place in the list. */
export function firstTarot(tarots: TarotId[], memory: Memory, mind: Mind = mindOf(memory)): number {
  const worths = tarots.map((id, i) => valueOf('tarot', id, mind.knows) * (1 + mind.taste * (2 * random(memory.seed + 101 * i)[0] - 1)))
  return worths.indexOf(Math.max(...worths))
}

/** How much better a position has to get for something to be worth using up. So nothing is ever used without an effect. */
const PRICE = 0.006
/** What a try that cannot work is worth less than one that might, when both seem the same. */
const IN_VAIN = 0.004
/** How much better an Ace has to be to be put down all the same when everybody expects it. */
const OBVIOUS = 0.03
/** So much chance is in every choice, so that nobody can tell for sure what comes. */
const MOOD = 0.001

/** Plays on for a while after the moves that look best, and sees what comes of them. */
function lookedCloser(judged: Judged[], seat: Seat, { closer, ahead, trust }: Mind): Judged[] {
  if (closer < 2) return judged
  const best = new Set(judged.filter(({ ends }) => ends).sort((a, b) => b.worth - a.worth).slice(0, closer))
  if (best.size < 2) return judged
  const later = new Map([...best].map((one) => [one, mean(one.afters.map((after) => (ahead > 0 ? worthAfter(after, seat, ahead) : worthAnswered(after, seat))))]))
  // The others are as much better or worse than they seem as the best ones are.
  const shift = mean([...later].map(([one, worth]) => worth - one.worth))
  return judged.map((one) => ({ ...one, worth: one.ends ? (1 - trust) * (one.worth + shift) + trust * (later.get(one) ?? one.worth + shift) : one.worth }))
}
interface Choice {
  action: WarotAction
  worth: number
  ends: boolean
  /** It attacks a card it knows, loses its own by it, and nobody else loses anything. */
  inVain: boolean
}
/** Everything it could do in its turn and what that is worth to it, and what it is worth to have done nothing yet. */
function weighed(view: WarotView, memory: Memory, actions: WarotAction[], mind: Mind): { now: number; choices: Choice[] } {
  const guesses = guessesOf(view, memory, mind.care, mind.reads)
  const judged = lookedCloser(judge(guesses, view.you, actions), view.you, mind)
  const traits = traitsOf(memory)
  const idle = turnsIdle(view)
  const isFaceSeen = view.players[other(view.you)].lanes.some((held, lane) => held && isRoyal(held.card ?? memory.known[lane] ?? { joker: 1 }))
  const hides = mind.hides > 0 && isFaceSeen && random(memory.seed + 17)[0] < mind.hides
  const isAce = (key: string) => view.hand.some(({ key: held, card }) => held === key && !isJoker(card) && card.rank === 'A')
  return {
    now: worthNow(guesses, view.you),
    choices: judged.map(({ action, worth, ends, afters, worths }) => {
      const liked = mind.bends ? mind.bends * charm(traits, view.you, action, guesses, afters, worths) : 0
      // The same attack again and again goes nowhere.
      const again = action.type === 'attack' ? Math.max(0, idle - IDLE) * 0.03 : 0
      const change = (after: Guess, i: number, seat: Seat) => alive(after.state, seat) - alive((guesses[i] ?? guesses[0]).state, seat)
      const isKnown = action.type === 'attack' && (view.players[other(view.you)].lanes[action.target]?.card ?? memory.known[action.target])
      const inVain = !!isKnown && afters.every((after, i) => change(after, i, view.you) < 0 && change(after, i, other(view.you)) >= 0)
      const isObvious = hides && action.type === 'play' && isAce(action.card)
      return { action, ends, worth: worth + liked - again - (inVain ? IN_VAIN : 0) - (isObvious ? OBVIOUS : 0), inVain }
    }),
  }
}
/** Does whatever takes no turn first, if it makes things better, and then the best of what takes the turn. */
function playTurn(view: WarotView, memory: Memory, actions: WarotAction[], mind: Mind): { action: WarotAction; memory: Memory } {
  let { seed } = memory
  if (actions.length === 1) return { action: actions[0], memory: { ...memory, seed: seed + 1 } }
  const { now, choices } = weighed(view, memory, actions, mind)
  let free: WarotAction | null = null
  let ending = actions[0]
  let [most, best] = [now + PRICE, -Infinity]
  const endings: { action: WarotAction; score: number; inVain: boolean }[] = []
  for (const { action, worth, ends, inVain } of choices) {
    if (!ends) {
      if (worth > most) [free, most] = [action, worth]
      continue
    }
    let luck: number
    ;[luck, seed] = random(seed)
    const score = worth + luck * MOOD
    endings.push({ action, score, inVain })
    if (score > best) [ending, best] = [action, score]
  }
  if (!free && mind.slips > 0) {
    // Not quite awake: the second or third best, but never something that is far worse, or a card thrown away for nothing.
    const others = endings.filter(({ action, score, inVain }) => action !== ending && !inVain && score > best - mind.slack).sort((a, b) => b.score - a.score).slice(0, 2)
    const [luck, next] = random(seed)
    seed = next
    if (luck < mind.slips && others.length > 0) ending = others[Math.floor((luck / mind.slips) * others.length)].action
  }
  return { action: free ?? ending, memory: { ...memory, seed } }
}
/** So much better than the next one is a move that needs no thinking about. */
const PLAIN = 0.012
/** How hard it is to choose, from 0 to 1: how close its best two moves are, at a quick look. */
export function hardness(view: WarotView, memory: Memory): number {
  const moves = bestMoves(view, memory, { ...mindOf(memory), care: 2, closer: 0 })
  return moves.length < 2 ? 0 : 1 - Math.min(1, (moves[0].worth - moves[1].worth) / PLAIN)
}
/** The five moves it thinks best in its turn, and what it thinks of each: the chance to win the game, bent a little by what it likes. */
export function bestMoves(view: WarotView, memory: Memory, mind: Mind = mindOf(memory)): { action: WarotAction; worth: number }[] {
  if (view.phase !== 'playing' || view.pending || view.turn !== view.you) return []
  const { now, choices } = weighed(view, memory, view.actions.filter(({ type }) => type !== 'askDraw'), mind)
  // What takes no turn is only done if it is better than doing nothing.
  return choices.filter(({ ends, worth }) => ends || worth > now + PRICE).sort((a, b) => b.worth - a.worth).slice(0, 5).map(({ action, worth }) => ({ action, worth: Math.round(worth * 1000) / 1000 }))
}

/** How computer players play against each other. With less care it goes faster. `whim`: how often they do anything at all instead. */
export interface Style {
  mind?: Mind
  whim?: number
  /** Who sits where. Otherwise everybody is the same plain one. */
  brains?: Brain[]
}
/** For checking the rules: quick, and with strange moves in between that nobody would think of. */
export const WILD: Style = { mind: quickly(1), whim: 0.1 }
/** Anything that is allowed, now and then. Each kind of move is as likely as any other, however many ways there are to make it. */
export function onAWhim(actions: WarotAction[], whim: number, seed: Seed): WarotAction | null {
  const [luck, next] = random(seed * 31 + 17)
  if (luck >= whim || actions.length === 0) return null
  const kind = (action: WarotAction) => `${action.type} ${'ability' in action ? action.ability : 'tarot' in action ? action.tarot : 'tome' in action ? action.tome : ''}`
  const kinds = [...new Set(actions.map(kind))]
  const [first, then] = random(next)
  const some = actions.filter((action) => kind(action) === kinds[Math.floor(first * kinds.length)])
  return some[Math.floor(random(then)[0] * some.length)]
}

/** Plays a whole game with a bot in both seats, quickly and not always well. Used to check the rules, and that games always finish. */
export function playBotGame(seed: Seed, onState?: (state: WarotState) => void, start = createGame(['Bot 1', 'Bot 2'], seed), { mind, whim = 0, brains = [] }: Style = WILD): WarotState {
  let state = start
  let memories: Memory[] = [newMemory(seed + 1, brains[0]), newMemory(seed + 2, brains[1])]
  for (let step = 0; step < 20_000; step++) {
    onState?.(state)
    if (state.phase === 'gameOver') return state
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat]))
    const [seat] = warot.waitingFor(state) as (Seat | undefined)[]
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(views[seat], memories[seat], mind)
      memories[seat] = chosen.memory
      action = (whim > 0 && onAWhim(views[seat].actions, whim, memories[seat].seed)) || chosen.action
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
