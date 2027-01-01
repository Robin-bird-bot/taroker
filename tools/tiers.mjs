// The tier lists of both games, S to F: node tools/tiers.mjs
// It only puts together what the balance tests measured (docs/balance/results) and writes docs/balance/2027-01-tiers.md.
// The full lists compare everything on one scale. The list of each kind compares a card only with its own kind, so there the
// limits lie at the biggest gaps between the cards.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const data = (name) => read(`src/data/${name}.json`)
const results = (name) => read(`docs/balance/results/${name}.json`)
const TIERS = ['S', 'A', 'B', 'C', 'D', 'F']

/** @typedef {{ name: string; kind: string; value: number; note?: string; guess?: boolean }} Card */

/**
 * Splits numbers into groups, so that the numbers in each are as close together as can be (Jenks). Two that are closer than
 * `close` always stay together, so there can be fewer groups. Gives the lowest of each group but the last.
 */
function gaps(values, close) {
  const list = [...values].sort((a, b) => b - a)
  const isApart = (at) => at === 0 || list[at - 1] - list[at] >= close
  const groups = Math.min(TIERS.length, list.filter((_, at) => isApart(at)).length)
  const [sums, squares] = [[0], [0]]
  for (const value of list) { sums.push(sums.at(-1) + value); squares.push(squares.at(-1) + value * value) }
  const spread = (from, to) => squares[to] - squares[from] - (sums[to] - sums[from]) ** 2 / (to - from)
  const best = [list.map((_, to) => ({ cost: spread(0, to + 1), from: 0 }))]
  for (let group = 1; group < groups; group++) {
    best.push(list.map((_, to) => {
      let found = { cost: Infinity, from: to }
      for (let from = group; from <= to; from++) {
        if (!isApart(from)) continue
        const cost = best[group - 1][from - 1].cost + spread(from, to + 1)
        if (cost < found.cost) found = { cost, from }
      }
      return found
    }))
  }
  const limits = []
  for (let group = groups - 1, to = list.length - 1; group > 0; group--) {
    const { from } = best[group][to]
    limits.unshift(list[from - 1])
    to = from - 1
  }
  return limits
}
/** The cards of each tier, best first. `limits` are the lowest values of S to D. */
const tiered = (cards, limits, useless = -Infinity) => {
  const tiers = TIERS.map(() => [])
  const list = [...cards].sort((a, b) => b.value - a.value)
  for (const card of list) {
    const at = limits.findIndex((limit) => card.value >= limit - 1e-9)
    tiers[at === -1 ? limits.length : at].push(card)
  }
  // With fewer groups than letters the last one is only F if it is next to no use.
  const last = tiers[limits.length]
  if (limits.length < TIERS.length - 1 && last[0].value <= useless) tiers[TIERS.length - 1] = tiers.splice(limits.length, 1, [])[0]
  return tiers
}
/** These are one more look at a part of the list before them, so they are left out of the full list. */
const PARTS = ['Plans', 'Orbs', 'Battlefields', 'Banners', 'Potions', 'Relics and specialties', 'Tomes', 'Bounties', 'Sigils']
const signed = (value) => (Math.round(value * 10) / 10 > 0 ? '+' : '') + (Math.round(value * 10) / 10).toFixed(1).replace('-', '−').replace(/^−0\.0$/, '0.0')
const shown = ({ name, value, note, guess }, withKind) => `${name}${note ? `, ${note}` : ''}${withKind ? ` *${withKind}*` : ''} (${guess ? '~' : ''}${signed(value)})`
const table = (tiers, kinds) => ['| | |', '|---|---|', ...tiers.map((cards, i) => `| **${TIERS[i]}** | ${cards.map((card) => shown(card, kinds && card.kind)).join(', ') || '–'} |`)].join('\n')
/** Long lists of very different things have fixed limits. In the others they lie at the gaps. */
const rated = (cards, close, useless) => tiered(cards, Array.isArray(close) ? close : gaps(cards.map(({ value }) => value), close), useless)
const byKind = (title, cards, close, useless) => `${PARTS.includes(title) ? '####' : '###'} ${title}\n\n${table(rated(cards, close, useless))}\n`

// ---- Warot: points of a hundred to win the game
const warot = () => {
  const names = (file) => new Map(data(file).map(({ id, name, ...rest }) => [id, { id, name, ...rest }]))
  const { worth } = data('warot-measured')
  const round = new Map(results('warot-one-round').results.map(({ name, game }) => [name, game.by]))
  const whole = new Map(results('warot-whole-game').results.map(({ name, game }) => [name, game.by]))
  const fresh = new Map(results('warot-tiers').results.map(({ name, game }) => [name, game.by]))
  const [items, perks, spells, tarots, packs, spoils] = ['warot-war-items', 'warot-perks', 'warot-spells', 'warot-tarots', 'warot-packs', 'warot-spoils'].map(names)
  const majors = new Map(data('majors').map(({ id, name }) => [id, name]))
  const of = (map, kind, value) => [...map.values()].map((one) => ({ name: one.name ?? majors.get(one.id), kind, value: value(one) }))
  const item = (kind, title) => [...items.values()].filter((one) => one.kind === kind).map(({ id, name }) => ({ name, kind: title, value: round.get(`item ${id}`) }))
  const fields = [...items.values()].filter(({ kind }) => kind === 'battlefield').flatMap(({ id, name }) =>
    round.has(`item ${id} own`) ? [['own', 'defense'], ['rival', 'offense']].map(([side, note]) => ({ name, kind: 'Battlefield', note, value: round.get(`item ${id} ${side}`) })) : [{ name, kind: 'Battlefield', value: round.get(`item ${id}`) }])
  return [
    ['Tarots', of(tarots, 'Tarot', ({ id }) => worth[`tarot ${id}`]), 0.8],
    ['Perks', of(perks, 'perk', ({ id }) => worth[`perk ${id}`]), 0],
    ['Spells', of(spells, 'spell', ({ id }) => round.get(`spell ${id}`)), 0],
    ['War items', [...item('plan', 'plan'), ...item('orb', 'orb'), ...fields, ...item('banner', 'banner')], [12, 5, 2, 0.45, -0.3]],
    ['Plans', item('plan', 'plan'), 0.3, 0.3],
    ['Orbs', item('orb', 'orb'), 0.5, 0.3],
    ['Battlefields', fields, 0],
    ['Banners', item('banner', 'banner'), 0.5],
    ['Packs', of(packs, 'pack', ({ id }) => whole.get(`pack ${id}`)), 0.5],
    ['Spoils', of(spoils, 'spoil', ({ id }) => fresh.get(`spoil ${id}`)), 0.8],
  ]
}
const WAROT_LIMITS = [12, 7, 4, 2, 0.5]

// ---- Taroker: points ahead of the best rival in one round
const mean = ([count, sum] = [1, 0]) => sum / count
/** What one to five stacks cost in the round after, from the balance test: 1, 3 and 5 were measured. */
const burdenCost = (rows) => (theme, stacks) => {
  const at = (count) => -mean(rows[`${theme} ${count}`].points)
  return stacks <= 1 ? at(1) : stacks <= 3 ? at(1) + ((at(3) - at(1)) * (stacks - 1)) / 2 : at(3) + ((at(5) - at(3)) * (stacks - 3)) / 2
}
/** A Sigil stays for later rounds, but takes the place of another Ritual there. */
const SIGIL = 2
const NOTHING = 66
const taroker = () => {
  const merged = (...files) => Object.assign({}, ...files.map((file) => results(file).rows))
  const tarots = merged('taroker-tarot-last', 'taroker-tarot-last2', 'taroker-tarot-none')
  const sides = results('taroker-tarot-sides').rows
  // In the first pass every Ritual came out as much too good as the one that does nothing within a round: Relic of Fortune.
  const [first, second] = [results('taroker-ritual').rows, results('taroker-ritual-check').rows]
  const ritual = (id) => (second[id] ? mean(second[id].points) : mean(first[id].points) - mean(first[NOTHING].points))
  const cost = burdenCost(merged('taroker-burden', 'taroker-burden-check'))
  const list = (ids, kind, price) => ids.flatMap(({ id, name }) => {
    const value = (row) => mean(row.points) - price(id)
    const [own, rival] = ['own', 'rival'].map((side) => sides[`${id} ${side}`] ?? sides[`tarot ${id} ${side}`])
    return own && rival && BOTH_SIDES.includes(id) ? [{ name, kind, note: 'defense', value: value(own) }, { name, kind, note: 'offense', value: value(rival) }] : [{ name, kind, value: value(tarots[id]) }]
  })
  const majors = data('taroker-tarots').map(({ id }) => ({ id, name: data('majors').find((one) => one.id === id)?.name ?? id }))
  const themed = data('taroker-themed').map((one) => ({ ...one, id: `${one.theme}-${one.name.split(' ').slice(1).join('-').toLowerCase()}` }))
  const priceOf = new Map(themed.map(({ id, theme, stacks }) => [id, cost(theme, stacks) / 2]))
  const of = (type) => data('taroker-rituals').filter((one) => one.type === type).map(({ id, name }) => ({ name, kind: type, value: ritual(id) * (type === 'sigil' ? SIGIL : 1) }))
  return [
    ['Tarots', list(majors, 'Tarot', () => 0), 0.4],
    ['Themed Tarots', list(themed, 'themed Tarot', (id) => priceOf.get(id)), 0.7],
    ['Rituals', ['potion', 'relic', 'tome', 'bounty', 'sigil', 'specialty'].flatMap(of), [30, 17, 9, 4, 1]],
    ['Potions', of('potion'), 0.7], ['Relics and specialties', [...of('relic'), ...of('specialty')], 1], ['Tomes', of('tome'), 1], ['Bounties', of('bounty'), 0.7, 0.6], ['Sigils', of('sigil'), 1.5],
  ]
}
/** Tarots that are worth playing on your own hand and on a rival's. */
const BOTH_SIDES = ['empress', 'emperor', 'corrupted-justice', 'corrupted-strength', 'corrupted-fool', 'hexed-moon', 'fiery-sun']
const TAROKER_LIMITS = [20, 11, 6.5, 3, 0]

/**
 * Constellations are there for everybody, so none of them is good or bad for one player. They are sorted by how far a round
 * under them is from an ordinary one: in points, in turns and in how often whoever leads after the first hands wins.
 */
const skies = () => {
  const rows = results('taroker-sky').rows
  const again = results('taroker-sky-check').rows
  const keys = ['turns', 'points', 'leader']
  const all = [...data('constellations').map(({ id, name }) => ({ id, name })), ...data('constellations-advanced').map(({ id, name, tier }) => ({ id, name: tier === 'rising' || tier === 'ascended' ? `${name.replace('Bootes', 'Boötes')} ${tier[0].toUpperCase()}${tier.slice(1)}` : name }))].filter(({ id }) => rows[id])
  const of = (id, key) => mean((again[id] ?? rows[id])[key])
  const middle = Object.fromEntries(keys.map((key) => [key, [...all].map(({ id }) => of(id, key)).sort((a, b) => a - b)[Math.floor(all.length / 2)]]))
  // Only what goes beyond luck counts: the leader's chance is off by about 10 points of a hundred.
  const far = (id) => Math.abs(Math.log(of(id, 'points') / middle.points)) * 100 + Math.abs(of(id, 'turns') - middle.turns) * 15 + Math.max(0, Math.abs(of(id, 'leader') - middle.leader) * 100 - 12)
  return all.map(({ id, name }) => ({ name, kind: 'Constellation', value: far(id), points: of(id, 'points') }))
}
const SKY_LIMITS = [55, 35, 22, 12, 6]
const skyTable = () => ['| | |', '|---|---|', ...tiered(skies(), SKY_LIMITS).map((cards, i) => `| **${TIERS[i]}** | ${cards.map(({ name, points }) => `${name} (${Math.round(points)})`).join(', ') || '–'} |`)].join('\n')

const everything = (kinds) => kinds.flatMap(([title, cards]) => (PARTS.includes(title) ? [] : cards))
const game = (name, kinds, limits) => ({ kinds: kinds.map(([title, cards, close, useless]) => byKind(title, cards, close, useless)).join('\n'), full: table(tiered(everything(kinds), limits), true), name })
if (process.argv[2] === 'look' && process.argv[3] === 'skies') console.log(skyTable())
else if (process.argv[2] === 'look') for (const [title, cards, close, useless] of process.argv[3] === 'taroker' ? taroker() : warot()) console.log(byKind(title, cards, close, useless))
else if (process.argv[2] === 'json') {
  // For a page with pictures: the same tiers as data.
  const all = (kinds, limits) => ({ full: tiered(everything(kinds), limits), kinds: kinds.map(([title, cards, close, useless]) => ({ title, part: PARTS.includes(title), tiers: rated(cards, close, useless) })) })
  console.log(JSON.stringify({ warot: all(warot(), WAROT_LIMITS), taroker: { ...all(taroker(), TAROKER_LIMITS), skies: tiered(skies(), SKY_LIMITS) } }))
} else {
  const text = readFileSync(join(root, 'docs/balance/tiers-words.md'), 'utf8')
  const [w, t] = [game('warot', warot(), WAROT_LIMITS), game('taroker', taroker(), TAROKER_LIMITS)]
  writeFileSync(join(root, 'docs/balance/2027-01-tiers.md'), text.replace('{{warot kinds}}', w.kinds).replace('{{warot full}}', w.full).replace('{{taroker kinds}}', t.kinds).replace('{{taroker full}}', t.full).replace('{{taroker skies}}', skyTable()))
}
