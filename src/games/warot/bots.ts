import { isJoker, RANKS, type PlayingCard, type Rank } from '../../engine/cards'
import { random, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { fight, isFace, strength } from './cards'
import { LASH_OUT } from './fights'
import { manaHeld } from './mana'
import { numbers, perksOf, type Owner } from './numbers'
import { PERKS } from './perks'
import { fits } from './picks'
import { createGame, warot, type WarotAction } from './rules'
import { other, QUIET_TURNS, type Lane, type Offer, type Perk, type TarotId, type WarotState } from './state'
import { costOf } from './tasks'
import type { Aim } from './uses'
import type { SeenPlayer, WarotView } from './view'

/**
 * How well a bot remembers a card it has seen: the chance that it still knows it after each of its own turns.
 * 1 never forgets, 0 forgets at once.
 */
export const RECALL = 0.85

/**
 * What a bot keeps in its head. It is not part of the game state, because that is what other players' views
 * are made from. It is plain data, so it can be saved next to the game.
 */
export interface Memory {
  seed: Seed
  /** The other player's cards in play that it still remembers, by lane. */
  known: Record<Lane, PlayingCard>
  /** The top of their discard pile, which a Necromancer can bring back face down. */
  top: PlayingCard | null
  /** How much of the log it has read. */
  read: number
}

export const newMemory = (seed: Seed): Memory => ({ seed, known: {}, top: null, read: 0 })

/** Perks that only do something to the card in a lane. After any other one, a different card is there. */
const KEEPS_CARD: (string | undefined)[] = ['bodyguard', 'shield-pack', 'taunt', 'time-bomb']

/** Takes in what just happened. Call it for every new view, so the bot sees each card that is shown. */
export function watch(memory: Memory, view: WarotView, recall = RECALL): Memory {
  const them = other(view.you)
  let known = { ...memory.known }
  let { seed } = memory
  for (const entry of view.log.slice(memory.read)) {
    if (entry.type === 'round' || (entry.type === 'shuffled' && entry.seat === them)) known = {}
    // Whatever the other player used is not what it was, or is gone.
    if (entry.type === 'ability' && entry.seat === them) delete known[entry.lane]
    if ((entry.type === 'perk' || entry.type === 'turnedBack') && entry.seat === them && entry.lane !== null && !KEEPS_CARD.includes(entry.type === 'perk' ? entry.perk?.id : undefined)) delete known[entry.lane]
    if (entry.type === 'swap' && entry.seat === them) {
      delete known[entry.lane]
      if (memory.top) known[entry.lane] = memory.top
    }
    // Their turn begins, so one of its own is over.
    if (entry.type === 'turn' && entry.seat === them) {
      for (const lane of Object.keys(known)) {
        let chance: number
        ;[chance, seed] = random(seed)
        if (chance >= recall) delete known[+lane]
      }
    }
  }
  if (view.pending && 'shown' in view.pending) {
    for (const { seat, lane, card, lost } of view.pending.shown) if (seat === them && typeof lane === 'number' && card && !lost) known[lane] = card
  }
  view.players[them].lanes.forEach((held, lane) => {
    if (!held) delete known[lane]
    else if (held.card) known[lane] = held.card
  })
  return { seed, known, top: view.players[them].lost.at(-1) ?? null, read: view.log.length }
}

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
 * One simple style: weigh up every move it is allowed to make and take the best, with a little guesswork.
 * It only gets its own view and its own memory.
 */
export function chooseMove(view: WarotView, memory: Memory): { action: WarotAction; memory: Memory } {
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
    const count = { attacker: 0, tie: 0, defender: 0 }
    const against = cardsAt(lane)
    for (const theirCard of against) {
      const own = perksOf(them, theirCard).map(({ id }) => PERKS[id])
      const [mineIs, theirsIs] = [isJoker(card) ? null : card.rank, isJoker(theirCard.card) ? null : theirCard.card.rank]
      let [a, d] = [borrows === 'attack' && lent !== null ? lent : attack, borrows === 'defense' && lent !== null ? lent : (theirCard.now?.defense ?? 0)]
      if (mineIs && theirsIs) {
        a += effects.reduce((sum, { attacking }) => sum + (attacking?.({ rank: theirsIs, isChanged: own.length > 0 }) ?? 0), 0)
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
  /** A perk is worth more when it has somewhere to go, and does not fight with another perk over a number. */
  const scorePerk = (perk: Perk) => {
    const hasRoom = me.tarots.some((tarot) => tarot.perks.some((old, slot) => !old && fits(perk.id, tarot.id, slot)))
    return (hasRoom ? 0.55 : 0.2) + 0.08 * perk.ranks.length - 0.12 * clashes(perk)
  }
  /** Numbers that another perk has already. Perks for Queens work together on The Lovers. */
  const clashes = ({ ranks }: Perk, on?: TarotId) =>
    ranks.filter((rank) => me.tarots.some(({ id, perks }) => !(rank === 'Q' && id === 'lovers' && (on ?? 'lovers') === 'lovers') && perks.some((perk) => perk?.ranks.includes(rank)))).length
  const scoreOffer = (offer: Offer) => ('tarot' in offer ? (me.tarots.length < view.settings.most ? 0.8 : 0.1) : scorePerk(offer.perk))

  /** The cards it can take now. */
  const options = (step && 'options' in step && step.options) || []
  const score = (action: WarotAction): number => {
    switch (action.type) {
      case 'play': {
        const { card, numbers: now } = inHand(action.card)
        // The Tower's lane is for a strong card.
        const tower = me.tower === null ? 0 : action.lane === me.tower ? ((now?.attack ?? 0) - 7) * 0.1 : 0
        if (view.phase === 'placing') return promise(card, now) + tower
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
        return 0.1 - 0.2 * me.tarots.find(({ id }) => id === action.tarot)!.perks.filter(Boolean).length
      }
      case 'deletePerk':
        return -5
      case 'ready':
        return 0.2
      case 'arm':
        return action.items.length > 0 ? 0.05 : 0
      case 'cast':
        return 0.3
      case 'crack':
      case 'morph':
        return 0.15
      case 'bid':
        return 0.05
      case 'spoil':
        return view.auction?.stage === 'viewing' ? 0.25 : 0.05
      case 'first':
        return action.first === you ? 1 : 0
      default:
        return 0
    }
  }

  let { seed } = memory
  const guess = view.phase === 'placing' ? 0.5 : options.length > 0 ? 0.3 : 0.08
  let best = { action: actions[0], score: -Infinity }
  for (const action of actions) {
    let luck: number
    ;[luck, seed] = random(seed)
    const total = score(action) + luck * guess
    if (total > best.score) best = { action, score: total }
  }
  return { action: best.action, memory: { ...memory, seed } }
}

/** Plays a whole game with a bot in both seats. Used to check that games always finish. */
export function playBotGame(seed: Seed, onState?: (state: WarotState) => void, start = createGame(['Bot 1', 'Bot 2'], seed)): WarotState {
  let state = start
  let memories: Memory[] = [newMemory(seed + 1), newMemory(seed + 2)]
  for (let step = 0; step < 20_000; step++) {
    onState?.(state)
    if (state.phase === 'gameOver') return state
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat]))
    const [seat] = warot.waitingFor(state) as (Seat | undefined)[]
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(views[seat], memories[seat])
      memories[seat] = chosen.memory
      action = chosen.action
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
