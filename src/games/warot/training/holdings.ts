import { isJoker } from '../../../engine/cards'
import { random } from '../../../engine/random'
import { chooseMove, newMemory, watch, type Memory } from '../bots'
import { createGame, warot, type WarotAction } from '../rules'
import { STANDARD } from '../settings'
import { goodsOf } from '../goods'
import { inPlay, type Player, type WarotState } from '../state'
import { brainOf, mindFor, type Character } from './play'

/*
 * What both players own when a round begins, and who won the game in the end. From many thousands of these it can be told what
 * each Tarot, perk, spell, War item, gem and card is worth, all at once. Nothing is chosen for the test: offers come by chance.
 */

/** Everything somebody owns, counted by name. */
export function ownedBy(player: Player): Record<string, number> {
  const all: Record<string, number> = {}
  const add = (name: string, much = 1) => (all[name] = (all[name] ?? 0) + much)
  for (const { card } of [...player.deck, ...player.hand, ...inPlay(player)]) add(`card ${isJoker(card) ? 'joker' : card.rank}`)
  for (const { id, perks } of player.tarots) {
    add(`tarot ${id}`)
    for (const perk of perks) if (perk) add(`perk ${perk.id}`)
  }
  for (const { id } of player.spare) add(`spare ${id}`)
  const { tomes, items, spoils, gems, banners } = goodsOf(player)
  for (const { id } of tomes) add(`spell ${id}`)
  for (const id of items) add(`item ${id}`)
  for (const id of spoils) add(`spoil ${id}`)
  for (const { id } of banners) add(`banner ${id}`)
  for (const gem of gems) add('gems', gem / 100)
  return all
}
export interface Holding {
  round: number
  /** Of both, one after the other. */
  own: [Record<string, number>, Record<string, number>]
  /** Who won that round, and the game: 1 for the first, 0 for the second, and a half for nobody. */
  won: number
  game: number
}
/** Whoever picks by chance now and then shows what things are worth that nobody would pick. */
const CHANCE = 0.5

export function holdingsOf(seed: number, two: Character[]): Holding[] {
  let state: WarotState = createGame(['A', 'B'], seed, STANDARD)
  const minds = two.map(mindFor)
  let memories: Memory[] = two.map((one, seat) => ({ ...newMemory(seed * 31 + seat + 1, brainOf(one)), ...(one.traits && { traits: one.traits }) }))
  let luck = seed ^ 0x55
  const rnd = () => {
    let value: number
    ;[value, luck] = random(luck)
    return value
  }
  const rows: Holding[] = []
  for (let step = 0; step < 20_000; step++) {
    if (state.phase === 'gameOver') return rows.map((row) => ({ ...row, game: state.champion === null ? 0.5 : +(state.champion === 0) }))
    if ((state.phase === 'arming' || state.phase === 'placing') && rows.at(-1)?.round !== state.round) rows.push({ round: state.round, own: [ownedBy(state.players[0]), ownedBy(state.players[1])], won: 0.5, game: 0.5 })
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat], minds[seat]))
    const [seat] = warot.waitingFor(state)
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(views[seat], memories[seat], minds[seat])
      memories[seat] = chosen.memory
      action = chosen.action
      if (state.phase === 'between' && (action.type === 'pick' || action.type === 'unpack') && rnd() < CHANCE) {
        const all = views[seat].actions.filter(({ type }) => type === action.type)
        action = all[Math.floor(rnd() * all.length)] ?? action
      }
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: ${result.reason}`)
    const was = state.phase
    state = result.state
    if (was !== state.phase && (state.phase === 'roundEnd' || state.phase === 'gameOver') && rows.length > 0) rows.at(-1)!.won = state.winner === null ? 0.5 : +(state.winner === 0)
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
