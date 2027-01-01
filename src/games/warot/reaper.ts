import { randomBelow, shuffle, type Seed } from '../../engine/random'
import type { Rank } from '../../engine/cards'
import { goodsOf } from './goods'
import { drawItems } from './items'
import { fits, newTarot, ranksFor } from './picks'
import { cardsLeft } from './rounds'
import { newPlayer } from './rules'
import { perksIn, tarotsIn, type WarotSettings } from './settings'
import type { OwnedTarot, Perk, Player } from './state'
import { TAROTS } from './tarots'

/*
 * The Reaper. In a tournament with an odd number of players he plays the one who would have had nobody. He is made new for
 * every round, exactly as strong as whoever he faces: as many cards, as many Tarots, and as many perks on them, each for as
 * many ranks. Which ones they are is up to chance. For the round itself he is a player like any other.
 */

const REAPER = 'The Reaper'
/** After so many draws without a way to put all the perks somewhere, he gets the same Tarots and perks as the other. */
const TRIES = 60

/** One that only helps with spells or between rounds would do nothing for him. */
const isForHim = (id: OwnedTarot['id']) => !('spellSlots' in TAROTS[id]) && !('choices' in TAROTS[id])

/** Tarots with these perks on them, each for so many ranks. Null if this draw does not work out. */
function drawTarots(settings: WarotSettings, howMany: number, perks: number[], seed: Seed): [OwnedTarot[] | null, Seed] {
  const pick = <T>(list: T[]): T => {
    let at: number
    ;[at, seed] = randomBelow(list.length, seed)
    return list[at]
  }
  let ids: OwnedTarot['id'][]
  ;[ids, seed] = shuffle(tarotsIn(settings).filter(isForHim), seed)
  const tarots = ids.slice(0, howMany).map(newTarot)
  const taken: Rank[] = []
  // Those for the most ranks are the hardest to place.
  for (const [i, count] of perks.toSorted((a, b) => b - a).entries()) {
    const free = tarots.flatMap((tarot) => tarot.perks.flatMap((perk, slot) => (perk ? [] : [{ tarot, slot }])))
    if (free.length === 0) return [null, seed]
    const { tarot, slot } = pick(free)
    const left = (id: Perk['id']) => ranksFor(id).filter((rank) => !taken.includes(rank))
    const able = perksIn(settings).filter((id) => fits(id, tarot.id, slot) && left(id).length >= count)
    if (able.length === 0) return [null, seed]
    const id = pick(able)
    let ranks: Rank[]
    ;[ranks, seed] = shuffle(left(id), seed)
    ranks = ranksFor(id).filter((rank) => ranks.slice(0, count).includes(rank))
    taken.push(...ranks)
    tarot.perks[slot] = { key: `reaper-${i}`, id, ranks }
  }
  return [tarots, seed]
}

/** He sits down across from this player. `name` is for the keys of his cards: whoever beats him may take some of them along. */
export function newReaper(across: Player, name: string, seed: Seed, settings: WarotSettings): [Player, Seed] {
  let reaper: Player
  ;[reaper, seed] = newPlayer(REAPER, name, seed, settings)
  const theirs = across.tarots.slice(0, settings.most)
  const perks = theirs.flatMap((tarot) => tarot.perks.flatMap((perk) => (perk ? [perk.ranks.length] : [])))
  let tarots: OwnedTarot[] | null = null
  for (let i = 0; i < TRIES && !tarots; i++) [tarots, seed] = drawTarots(settings, theirs.length, perks, seed)
  tarots ??= theirs.filter(({ id }) => isForHim(id)).map((tarot) => ({ ...tarot, perks: tarot.perks.map((perk) => perk && { ...perk, key: `reaper-${perk.key}` }) }))
  // One War item, if the other has any. He has no gems and no spells.
  let items: string[] = []
  if (settings.field && goodsOf(across).items.length > 0) [items, seed] = drawItems(settings, 1, seed)
  return [{ ...reaper, deck: reaper.deck.slice(0, cardsLeft(across)), tarots, ...(items.length > 0 && { goods: { ...goodsOf(reaper), items } }) }, seed]
}
