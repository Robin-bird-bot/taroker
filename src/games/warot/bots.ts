import { isJoker, RANKS, type PlayingCard, type Rank } from '../../engine/cards'
import { random, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { fight, strength } from './cards'
import { LASH_OUT } from './fights'
import type { LogEntry } from './log'
import { manaHeld } from './mana'
import { effectOf, numbers, type Owner } from './numbers'
import { fits, slotsOf } from './picks'
import { createGame, warot, type WarotAction } from './rules'
import { MAX_TAROTS, other, type Lane, type Offer, type Perk, type TarotId, type WarotState } from './state'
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
  /** How much of the log it has read. */
  read: number
}

export const newMemory = (seed: Seed): Memory => ({ seed, known: {}, read: 0 })

/** Did this player just use up a turn? */
const tookTurn = (entry: LogEntry, seat: Seat) => {
  if (entry.type === 'fight') return entry.sides[0].seat === seat
  if (entry.type === 'play') return entry.seat === seat && !entry.opening
  return (entry.type === 'draw' || entry.type === 'ability' || entry.type === 'swap' || entry.type === 'reaped') && entry.seat === seat
}

/** Takes in what just happened. Call it for every new view, so the bot sees each card that is shown. */
export function watch(memory: Memory, view: WarotView, recall = RECALL): Memory {
  const them = other(view.you)
  let known = { ...memory.known }
  let { seed } = memory
  for (const entry of view.log.slice(memory.read)) {
    if (entry.type === 'round' || (entry.type === 'shuffled' && entry.seat === them)) known = {}
    // Whatever the other player used is not what it was, or is gone.
    if (entry.type === 'ability' && entry.seat === them) delete known[entry.lane]
    if (entry.type === 'swap' && entry.seat === them) {
      delete known[entry.lane]
      if (entry.in.card) known[entry.lane] = entry.in.card
    }
    if (tookTurn(entry, view.you)) {
      for (const lane of Object.keys(known)) {
        let chance: number
        ;[chance, seed] = random(seed)
        if (chance >= recall) delete known[+lane]
      }
    }
  }
  if (view.pending && 'shown' in view.pending) {
    for (const { seat, lane, card, lost } of view.pending.shown) if (seat === them && lane !== 'lost' && card && !lost) known[lane] = card
  }
  view.players[them].lanes.forEach((held, lane) => {
    if (!held) delete known[lane]
    else if (held.card) known[lane] = held.card
  })
  return { seed, known, read: view.log.length }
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

/** The other player as this one knows them: their Tarots, perks, mana and Tower, and the cards it remembers. */
const ownerFrom = (player: SeenPlayer, known: Memory['known']): Owner => ({
  tarots: player.tarots,
  mana: player.mana,
  tower: player.tower,
  rally: null,
  lanes: player.lanes.map((held, lane) => held && { key: `${lane}`, card: known[lane] ?? { joker: 1 } }),
})
/** The defense a card of the other player would have in a lane, as far as anyone can tell. A Joker has none. */
const guessDefense = (owner: Owner, card: PlayingCard, lane: Lane) =>
  numbers([owner], 0, { key: '', card }, lane)?.defense ?? 0
/** One red and one black card of every rank stand for all the cards there are. */
const EXAMPLES = RANKS.flatMap((rank): { rank: Rank; card: PlayingCard }[] => [{ rank, card: { rank, suit: 'swords' } }, { rank, card: { rank, suit: 'cups' } }])

/** The perks and Tarots that need red mana. A bot without one has no use for the Devil. */
const spendsRed = ({ tarots }: Pick<SeenPlayer, 'tarots'>) =>
  tarots.some(({ id, perks }) => id === 'justice' || id === 'death' || perks.some((perk) => perk && ['mine', 'lash-out', 'necromancer'].includes(perk.id)))

/**
 * One simple style: weigh up every move it is allowed to make and take the best, with a little guesswork.
 * It only gets its own view and its own memory.
 */
export function chooseMove(view: WarotView, memory: Memory): { action: WarotAction; memory: Memory } {
  const { actions, pending, step, you } = view
  if (actions.length === 0) throw new Error('This bot has nothing to do.')
  const me = view.players[you]
  const them = view.players[other(you)]
  const mine = me.lanes.flatMap((held) => (held?.card ? [held] : []))
  const theirs = them.lanes.filter(Boolean).length
  const isLast = mine.length === 1
  const inHand = (key: string) => view.hand.find((held) => held.key === key)!
  const worthAt = (lane: Lane) => {
    const { card, numbers: now } = me.lanes[lane]!
    return worth(card!, now ?? undefined)
  }
  const owner = ownerFrom(them, memory.known)

  /** What it knows about a card of theirs: the card with its real or likely defense, or null. */
  const knownAt = (lane: Lane) => {
    const held = them.lanes[lane]!
    if (held.card) return { card: held.card, defense: held.numbers?.defense ?? 0 }
    const card = memory.known[lane]
    return card ? { card, defense: guessDefense(owner, card, lane) } : null
  }
  /** How likely an attack is to win or tie, for each lane worked out once. */
  const guesses = new Map<Lane, { card: PlayingCard; defense: number }[]>()
  const cardsAt = (lane: Lane) => {
    const known = knownAt(lane)
    if (known) return [known]
    if (!guesses.has(lane)) guesses.set(lane, EXAMPLES.map(({ card }) => ({ card, defense: guessDefense(owner, card, lane) })))
    return guesses.get(lane)!
  }
  const odds = (card: PlayingCard, attack: number, lane: Lane) => {
    const against = cardsAt(lane)
    const count = (winner: string) => against.filter((theirCard) => fight(card, attack, theirCard.card, theirCard.defense).winner === winner).length / against.length
    return { win: count('attacker'), tie: count('tie') }
  }
  const worthOfTheirs = (lane: Lane) => {
    const known = knownAt(lane)
    return (known ? worth(known.card) : AVERAGE) + (theirs === 1 ? 1.5 : 0) + (lane === them.tower ? 0.08 : 0)
  }
  /** What an attack is worth when losing costs this much. */
  const attackWith = (card: PlayingCard, attack: number, pierces: boolean, target: Lane, cost: number) => {
    const { shield } = them.lanes[target]!
    if (shield > 0 && !pierces) return attack >= shield ? 0.12 : -0.3
    const { win, tie } = odds(card, attack, target)
    return win * worthOfTheirs(target) - (1 - win - tie) * cost - tie * 0.03
  }

  const scoreUse = (id: TarotId): number => {
    if (id === 'devil') {
      const weakest = Math.min(...view.hand.map(({ card }) => worth(card)))
      return spendsRed(me) && manaHeld(me.mana) < 3 && view.hand.length > 1 && weakest < 0.5 ? 0.5 : -1
    }
    if (id === 'justice') {
      const card = me.lost.at(-1)
      if (!card || isJoker(card)) return -1
      const attack = strength(card.rank)
      return Math.max(...them.lanes.map((held, lane) => (held ? attackWith(card, attack, false, lane, 0) : -1))) - 0.05
    }
    return Math.max(...me.lanes.map((held, lane) => (held && them.lanes[lane] ? reapAt(lane) : -1)))
  }
  const reapAt = (lane: Lane) => worthOfTheirs(lane) + (them.lanes[lane]!.shield > 0 ? 0.2 : 0) - worthAt(lane) - (isLast ? 2 : 0)
  /** A perk is worth more when it has somewhere to go, and does not fight with another perk over a number. */
  const scorePerk = ({ id, ranks }: Perk) => {
    const hasRoom = me.tarots.some((tarot) => slotsOf(tarot.id).some((slot, i) => !tarot.perks[i] && fits(id, slot)))
    return (hasRoom ? 0.55 : 0.2) + 0.08 * ranks.length - 0.12 * clashes(ranks)
  }
  const clashes = (ranks: Rank[]) => ranks.filter((rank) => me.tarots.some(({ perks }) => perks.some((perk) => perk?.ranks.includes(rank)))).length
  const scoreOffer = (offer: Offer) => ('tarot' in offer ? (me.tarots.length < MAX_TAROTS ? 0.8 : 0.1) : scorePerk(offer.perk))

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
      case 'attack': {
        const { card, numbers: now } = me.lanes[action.lane]!
        const effect = effectOf(me, card!)
        // A Scout only gets weaker, and an Infinite card comes back.
        const cost = effect?.survivesAttacking ? 0.15 : worthAt(action.lane) * (effect?.comesBack ? 0.6 : 1) + (isLast ? 1.5 : 0)
        return attackWith(card!, now?.attack ?? 0, effect?.pierces === true, action.target, cost)
      }
      case 'useAbility': {
        const { card } = me.lanes[action.lane]!
        if (action.ability === 'joker') {
          const unknown = them.lanes.filter((held, lane) => held && !memory.known[lane]).length
          return isLast ? -2 : unknown * 0.12
        }
        if (action.ability === 'mine') return 0.7
        if (action.ability === 'lash-out') {
          const open = them.lanes.flatMap((held, lane) => (held ? [held.shield > 0 ? 0 : cardsAt(lane).filter(({ defense }) => LASH_OUT > defense).length / cardsAt(lane).length] : []))
          return (open.reduce((sum, chance) => sum + chance, 0) / open.length) * (AVERAGE + (theirs === 1 ? 1.5 : 0))
        }
        if (action.ability === 'necromancer') {
          const back = me.lost.at(-1)
          return back ? (worth(back) - worth(card!)) * 0.8 : -1
        }
        return 0.28
      }
      case 'useTarot':
        return scoreUse(action.tarot)
      case 'aim':
        if ('card' in action.at) return -worth(inHand(action.at.card).card)
        if (pending?.type === 'aim' && pending.tarot === 'justice') {
          const card = me.lost.at(-1)!
          return attackWith(card, isJoker(card) ? 0 : strength(card.rank), false, action.at.lane, 0)
        }
        return reapAt(action.at.lane)
      case 'cancel':
        return -10
      case 'tie': {
        const after = { mine: mine.length - 1, theirs: theirs - 1 }
        if (action.choice === 'stay') return 0
        if (after.theirs === 0 && after.mine > 0) return 3
        // With nothing left to draw or play, the same two cards could tie for ever.
        if (me.cardsInDeck + view.hand.length === 0) return 1
        if (after.mine === 0) return -3
        // The same tie twice in a row goes nowhere.
        if (view.log.slice(-6).some((entry) => entry.type === 'fight' && entry.tie === 'stay' && entry.sides[0].seat === you)) return 1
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
        return step?.type === 'pick' ? scoreOffer(step.options[action.option]) : 0
      case 'attach': {
        const perk = me.spare.find(({ key }) => key === action.perk)!
        const isFree = !me.tarots.find(({ id }) => id === action.tarot)!.perks[action.slot]
        return isFree ? 0.5 - 0.25 * clashes(perk.ranks) : -0.5
      }
      case 'keep':
        return action.perk === 'new' ? 0.05 : 0
      case 'deleteTarot': {
        if (me.tarots.length <= MAX_TAROTS) return -5
        return 0.1 - 0.2 * me.tarots.find(({ id }) => id === action.tarot)!.perks.filter(Boolean).length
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

  let { seed } = memory
  const guess = view.phase === 'placing' ? 0.5 : step?.type === 'pick' ? 0.3 : 0.08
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
export function playBotGame(seed: Seed, onState?: (state: WarotState) => void): WarotState {
  let state = createGame(['Bot 1', 'Bot 2'], seed)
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
