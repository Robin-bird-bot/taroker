import { WAROT_ECONOMY, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../../data'
import type { Change, Result } from './tally'

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`
const told = (change: Change | null | undefined) => (change ? `${signed(change.by)} ±${change.give.toFixed(1)}` : '')
const nameIn = (list: { id: string; name: string }[], id: string) => list.find((one) => one.id === id)?.name ?? id

interface Row {
  result: Result
  group: string
  name: string
  price: string
}
const KINDS = { plan: 'Plans', orb: 'Orbs', battlefield: 'Battlefields', banner: 'Banners' }
function rowOf(result: Result): Row {
  const [kind, id, side] = result.name.split(' ')
  if (result.name.includes(' vs ')) return { result, group: `Against ${result.name.split(' vs ')[0]}`, name: result.name.split(' vs ')[1], price: '' }
  if (kind === 'spell' && !result.name.includes('+')) {
    const { name, stars, cost } = WAROT_SPELLS.find((one) => one.id === id)!
    return { result, group: `Spells with ${stars} star${stars > 1 ? 's' : ''}`, name, price: cost === '' ? 'free' : cost }
  }
  if (kind === 'item' && !result.name.includes('+')) {
    const { name, minimumBid, kind: what } = WAROT_WAR_ITEMS.find((one) => one.id === id)!
    return { result, group: KINDS[what], name: side ? `${name}, ${side === 'own' ? 'on your side' : 'on theirs'}` : name, price: `${minimumBid}` }
  }
  if (kind === 'pack') return { result, group: 'Packs', name: nameIn(WAROT_PACKS, id), price: WAROT_PACKS.find((one) => one.id === id)!.minimumBid }
  if (kind === 'spoil') return { result, group: 'Spoils', name: nameIn(WAROT_SPOILS, id), price: '' }
  if (kind === 'gem') return { result, group: 'Gems', name: `${WAROT_ECONOMY.gems.find(({ worth }) => String(worth) === id)?.name ?? ''} gem, ${id}`, price: id }
  return { result, group: result.name.includes('+') ? 'Pairs' : kind === 'tarot' ? 'Tarots' : 'Perks', name: result.name, price: '' }
}

/** A table for each group, the strongest first, with what an earlier run said beside it. */
export function tablesOf(results: Result[], before: Result[]): string {
  const rows = results.map(rowOf)
  const old = new Map(before.map((result) => [result.name, result]))
  const key = ({ round, game }: Result) => round?.by ?? game.by
  return [...new Set(rows.map(({ group }) => group))].map((group) => {
    const list = rows.filter((row) => row.group === group).sort((a, b) => key(b.result) - key(a.result))
    const hasOld = list.some(({ result }) => old.has(result.name))
    const hasExtra = list.some(({ result }) => result.extra)
    const head = ['Name', 'Round', 'Game', ...(hasExtra ? ['Together'] : []), 'Used', 'Won with it', 'Price', ...(hasOld ? ['Round before', 'Game before'] : [])]
    const lines = list.map(({ result, name, price }) => {
      const was = old.get(result.name)
      return [name, told(result.round), told(result.game), ...(hasExtra ? [told(result.extra)] : []), `${result.used.toFixed(0)}%`, result.wonWith === null ? '' : `${result.wonWith.toFixed(0)}%`, price, ...(hasOld ? [told(was?.round), told(was?.game)] : [])]
    })
    return [`### ${group}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => '---|').join('')}`, ...lines.map((cells) => `| ${cells.join(' | ')} |`), ''].join('\n')
  }).join('\n')
}
