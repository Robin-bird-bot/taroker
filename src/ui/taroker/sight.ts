import { isBlind, keyOf, unseen, type TableCard } from '../../games/taroker/cards'
import type { PublicPlayer, TarokerView } from '../../games/taroker/view'
import type { TarokerScene } from './tableData'

/*
 * Cards of yours that you cannot see. The rules only say where they lie and what each one goes by. On the table they
 * need a place among the others, so a scene's `hand` has a card there that stands for them, without anything on it.
 */

export function sceneOf({ blind, ...view }: TarokerView): TarokerScene {
  const hand = [...view.hand]
  // They come in the order they lie, so each one finds the others before it in place already.
  for (const { key, at } of blind) hand.splice(at, 0, unseen(key))
  // While themes are chosen, nothing has been dealt and no Constellation revealed.
  return { ...view, hand, ...(view.phase === 'themes' && { isUndealt: true, isSkyHidden: true }) }
}

/** Whoever only watches has nothing of their own: no cards, no Rituals and no turns. */
const NOBODY: PublicPlayer = {
  name: '', wins: 0, constellations: [], score: 0, played: [], handsLeft: 0, discardsLeft: 0, lastTurn: null, turns: 0, cardsInHand: 0, cardsToDraw: 0,
  tarotsInHand: 0, ritualsInHand: 0, aside: 0, isChoosing: false, active: [], gains: [], sky: { kind: null, grown: 0 }, burdens: [], owed: [],
}
/** You, as everyone sees you. */
export const yourself = ({ players, you }: Pick<TarokerView, 'players' | 'you'>): PublicPlayer => players[you] ?? NOBODY

/** The table just before a game that has no themes to choose: nothing has been dealt, and no Constellation revealed. */
export const undealt = (scene: TarokerScene): TarokerScene => ({
  ...scene, phase: 'playing', pending: null, hand: [], tarots: [], log: [], isUndealt: true, isSkyHidden: true,
  players: scene.players.map((player) => ({ ...player, isChoosing: false })),
})

/** What the rules can be asked about: the hand only has the cards you see. */
export const viewOf = (scene: TarokerScene): TarokerView => ({
  ...scene,
  hand: scene.hand.filter((card) => !isBlind(card)),
  blind: scene.hand.flatMap((card, at) => (isBlind(card) ? [{ key: keyOf(card), at }] : [])),
})

/** How much of two hands is the same, card by card. Sight can come and go: then it is the same card in the same place. */
export function sameCards(before: readonly TableCard[], after: readonly TableCard[]): { before: TableCard | null; after: TableCard }[] {
  const old = new Set(before.map(keyOf))
  const now = new Set(after.map(keyOf))
  let at = 0
  return after.map((card) => {
    const key = keyOf(card)
    if (old.has(key)) {
      at = before.findIndex((other) => keyOf(other) === key) + 1
      return { before: before[at - 1], after: card }
    }
    // Skips what has left the hand.
    while (at < before.length && !now.has(keyOf(before[at])) && !isBlind(before[at]) && !isBlind(card)) at++
    const there = before[at]
    if (!there || now.has(keyOf(there))) return { before: null, after: card }
    at++
    return { before: there, after: card }
  })
}
