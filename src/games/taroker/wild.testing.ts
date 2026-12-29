/** Shared by the tests: a player who does anything that is allowed, by chance. It finds what no sensible player would try. */
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import { altarMove } from './bots/altar'
import { handsNow } from './bots/judge'
import { keyOf } from './cards'
import { isLimited } from './constellations'
import { canPlayMore, discardAction, playAction, powersNow, taroker, type TarokerAction } from './rules'
import { tarotOf, type HeldTarot, type TarokerState } from './state'
import { TAROTS } from './tarots'
import { themeOf } from './themes'
import { cannotAim, cannotJoin, noTarotsNow, tarotRefusal, type TarokerView } from './view'

/** Makes the choices of such a player, always the same ones for a seed. */
export function wildPlayer(first: Seed) {
  let seed = first
  const below = (max: number) => {
    let n: number
    ;[n, seed] = randomBelow(max, seed)
    return n
  }
  const mixed = <T>(list: readonly T[]) => {
    let out: T[]
    ;[out, seed] = shuffle(list, seed)
    return out
  }
  const some = <T>(list: readonly T[], min: number, max: number) => mixed(list).slice(0, min + below(max - min + 1))

  function tarotMove(view: TarokerView): TarokerAction | null {
    const { you: seat } = view
    // Themed ones first, because there are fewer of them.
    const order = mixed(view.tarots).sort((a, b) => Number(themeOf(tarotOf(b)) !== null) - Number(themeOf(tarotOf(a)) !== null))
    for (const tarot of order) {
      const { play, burnsFaces } = TAROTS[tarotOf(tarot)]
      if (play === 'alone' && !tarotRefusal(view, tarot)) return { type: 'tarot', seat, tarot }
      if (play === 'player' || play === 'alone' || burnsFaces || (play === 'on-or-with' && below(3) === 0)) continue
      const places = view.players.flatMap(({ played }, other) => played.flatMap((_, hand) => (cannotAim(view, tarotOf(tarot), { on: { seat: other, hand } }) ? [] : [{ seat: other, hand }])))
      if (places.length > 0) return { type: 'tarot', seat, tarot, on: places[below(places.length)] }
    }
    return null
  }

  return function choose(view: TarokerView): TarokerAction {
    const { you: seat, pending } = view
    if (view.phase === 'rituals' && !pending) return altarMove(view)
    if (pending?.type === 'rank') return { type: 'choose', seat, rank: pending.ranks[below(pending.ranks.length)] }
    if (pending?.type === 'cards') return { type: 'choose', seat, cards: (pending.pick === 'keep-one' ? some(pending.cards, 1, 1) : some(pending.cards, 0, pending.cards.length)).map(keyOf) }
    if (pending) return { type: 'choose', seat, picks: some(pending.options, pending.min, pending.max) }
    const powers = powersNow(view)
    if (powers.length > 0 && below(2) === 0) {
      const { uses, ...source } = powers[below(powers.length)]
      return { type: 'power', seat, ...source, ...uses[below(uses.length)] } as TarokerAction
    }
    if (!noTarotsNow(view) && below(4) > 0) {
      const move = tarotMove(view)
      if (move) return move
    }
    const mayStop = canPlayMore(view)
    if (view.blind.length > 0 && !mayStop && below(4) === 0) return { type: 'play', seat, cards: [view.blind[0].key] }
    if (mayStop && below(4) === 0) return { type: 'done', seat }
    if (!mayStop && view.players[seat].discardsLeft > 0 && view.hand.length > 0 && below(3) === 0) return discardAction(seat, some(view.hand, 1, view.hand.length))
    const hands = handsNow(view)
    if (hands.length === 0 && !mayStop && isLimited(view.constellation)) return { type: 'discard', seat, cards: some([...view.hand.map(keyOf), ...view.blind.map(({ key }) => key)], 1, 3) }
    if (hands.length === 0) return mayStop ? { type: 'done', seat } : view.blind.length > 0 ? { type: 'play', seat, cards: [view.blind[0].key] } : discardAction(seat, [])
    const { hand, cards } = hands[below(Math.min(hands.length, 12))]
    const used = cards.map(({ card }) => card)
    const joining: HeldTarot[] = noTarotsNow(view) ? [] : mixed(view.tarots).filter((held) => !cannotJoin(view, tarotOf(held), used.map(keyOf), { hand, cards: used }))
    return playAction(seat, used, hand, joining.slice(0, below(3)))
  }
}

/** Plays a move of theirs. Where it is no good after all, as with cards that make no hand, they pick nothing. */
export function wildStep(state: TarokerState, choose: (view: TarokerView) => TarokerAction): [TarokerState, TarokerAction] {
  const [seat] = taroker.waitingFor(state)
  const action: TarokerAction = seat === undefined ? { type: 'nextRound' } : choose(taroker.viewFor(state, seat))
  const result = taroker.applyAction(state, action)
  if (result.ok) return [result.state, action]
  const instead: TarokerAction = { type: 'choose', seat, picks: [] }
  const other = taroker.applyAction(state, instead)
  if (!other.ok) throw new Error(`${result.reason} ${JSON.stringify(action)}`)
  return [other.state, instead]
}
