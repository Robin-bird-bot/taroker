import { WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../../data'
import { PERK_IDS, TAROT_IDS, type PerkId, type TarotId } from '../state'

/** One thing to measure. `side`: for a Battlefield, whether it lies over the side of its owner or over the other one. */
export type Thing =
  | { kind: 'spell'; id: string }
  | { kind: 'item'; id: string; side?: 'own' | 'rival' }
  | { kind: 'pack'; id: string }
  | { kind: 'spoil'; id: string }
  | { kind: 'tarot'; id: TarotId }
  | { kind: 'perk'; id: PerkId }
  /** One more gem worth so much, at the beginning of an auction. Everything else can be compared with that. */
  | { kind: 'gem'; worth: number }
/** Two things at once, to see whether they are more together than each by itself. Measured in one round. */
export type Pair = { kind: 'pair'; parts: [Thing, Thing] }

/** Something strong, and something the other one has against it. Measured in one round: how much of the strong thing is left. */
export type Counter = { kind: 'counter'; strong: Thing; against: Thing }

export const nameOf = (thing: Thing | Pair | Counter): string =>
  thing.kind === 'counter' ? `${nameOf(thing.strong)} vs ${nameOf(thing.against)}` : thing.kind === 'pair' ? thing.parts.map(nameOf).join(' + ') : thing.kind === 'gem' ? `gem ${thing.worth}` : `${thing.kind} ${thing.id}${'side' in thing && thing.side ? ` ${thing.side}` : ''}`

/** Everything the brief asks for. */
export function everyThing(): Thing[] {
  return [
    ...WAROT_SPELLS.map(({ id }): Thing => ({ kind: 'spell', id })),
    ...WAROT_WAR_ITEMS.flatMap(({ id, side }): Thing[] => (side === 'its player picks' ? [{ kind: 'item', id, side: 'own' }, { kind: 'item', id, side: 'rival' }] : [{ kind: 'item', id }])),
    { kind: 'tarot', id: 'hierophant' }, { kind: 'tarot', id: 'wheel-of-fortune' }, { kind: 'perk', id: 'shrug-off' },
    ...WAROT_PACKS.map(({ id }): Thing => ({ kind: 'pack', id })),
    ...WAROT_SPOILS.map(({ id }): Thing => ({ kind: 'spoil', id })),
    { kind: 'gem', worth: 25 }, { kind: 'gem', worth: 50 }, { kind: 'gem', worth: 100 },
  ]
}
/** All the other Tarots and perks, if there is time for them. */
export const theRest = (): Thing[] => [
  ...TAROT_IDS.filter((id) => !['hierophant', 'wheel-of-fortune'].includes(id)).map((id): Thing => ({ kind: 'tarot', id })),
  ...PERK_IDS.filter((id) => id !== 'shrug-off').map((id): Thing => ({ kind: 'perk', id })),
]

const pair = (...parts: [Thing, Thing]): Pair => ({ kind: 'pair', parts })
const spell = (id: string): Thing => ({ kind: 'spell', id })
const item = (id: string, side?: 'own' | 'rival'): Thing => ({ kind: 'item', id, ...(side && { side }) })
const tarot = (id: TarotId): Thing => ({ kind: 'tarot', id })
const pack = (id: string): Thing => ({ kind: 'pack', id })
/** Things that might be too strong together. */
export function pairs(): Pair[] {
  const banners = WAROT_WAR_ITEMS.filter(({ kind }) => kind === 'banner').map(({ id }) => id)
  return [
    ...banners.map((id) => pair(spell('charge'), item(id))),
    pair(item('corruption'), item('revelation')), pair(item('corruption'), spell('holybolt')), pair(pack('militia'), item('magical', 'own')),
    pair(spell('mindcontrol'), spell('enrage')), pair(pack('royals'), spell('warp')), pair(item('void', 'own'), item('magical', 'rival')), pair(item('chaos'), item('magical', 'own')),
    pair(item('tactics'), item('chaos')), pair(item('tactics'), spell('charge')), pair(item('battle'), item('bnumbers')), pair(item('battle'), spell('ambush')), pair(item('battle'), item('tactics')), pair(item('tactics'), item('dimensions')), pair(item('dimensions'), item('necrosis')),
    pair(item('tactics'), spell('ambush')), pair(item('holy'), spell('firebolt')), pair(item('grassy', 'rival'), spell('firebolt')), pair(item('grassy', 'rival'), spell('arrows')), pair(item('storm', 'rival'), spell('thunderstorm')), pair(item('fiery', 'rival'), spell('arrows')),
    pair(item('icy', 'rival'), spell('iceblock')), pair(spell('windbolt'), spell('windstorm')),
    ...WAROT_SPELLS.filter(({ stars }) => stars === 3).map(({ id }) => pair(tarot('hierophant'), spell(id))),
    pair(tarot('hierophant'), spell('thunderstorm')), pair(tarot('hierophant'), spell('firebolt')), pair(tarot('strength'), item('bnumbers')),
  ]
}
/** Everything there is, against this one. */
export const counters = (strong: Thing, all: Thing[]): Counter[] =>
  all.filter((against) => ['spell', 'item', 'tarot', 'perk'].includes(against.kind) && nameOf(against) !== nameOf(strong)).map((against) => ({ kind: 'counter', strong, against }))
