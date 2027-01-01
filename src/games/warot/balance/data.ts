import { WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../../data'

const LISTS: Record<string, { id: string }[]> = { spell: WAROT_SPELLS, item: WAROT_WAR_ITEMS, pack: WAROT_PACKS, spoil: WAROT_SPOILS }

/**
 * Tries another number, only in the memory of this test: "spell mindcontrol cost ww" or "item icy chance 0.3". The data files
 * stay as they are.
 */
export function change(text: string) {
  const [kind, id, field, ...rest] = text.trim().split(/\s+/)
  const one = LISTS[kind]?.find((each) => each.id === id) as Record<string, unknown> | undefined
  if (!one) throw new Error(`There is no ${kind} ${id}.`)
  const value = rest.join(' ')
  // No cost at all is a cost too. Anything else without a value is taken away.
  if (value === '' && field === 'cost') one[field] = ''
  else if (value === '') delete one[field]
  else one[field] = Number.isNaN(Number(value)) || (field === 'cost' && value !== '') ? (value.startsWith('[') ? JSON.parse(value) : value) : Number(value)
}
