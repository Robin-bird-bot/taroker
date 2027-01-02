// Puts together the decks that computer players bring, and lets them play: npm run botdecks
//   npm run botdecks                        both games: builds the decks and writes src/data/bot-decks.json
//   npm run botdecks -- --check --sets 40     plays each of them against the deck that everybody begins with, both in the same hands
//   npm run botdecks -- --game taroker        only one of the games
// What a card is worth comes from the tier lists (docs/balance). On top of that each way to play has its own taste, below.
// See docs/DECKS.md.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { asked } from './taroker/crew.mjs'

const root = join(import.meta.dirname, '..')
const data = (name) => JSON.parse(readFileSync(join(root, `src/data/${name}.json`), 'utf8'))
const options = asked({ game: '', check: '', sets: '30', cores: '4', only: '', level: 'normal' })
const RULES = data('deck-rules')
const KINDS = data('bot-archetypes')
const MOST = { easy: 2, normal: 3, hard: 4 }

// ---------- What everything is worth ----------

const page = readFileSync(join(root, 'docs/balance/2027-01-tiers.md'), 'utf8')
/** The values of one list, by the names of the cards. Of a card that is there twice, once for each side, the better one counts. */
function tiers(game, title) {
  const part = page.slice(page.indexOf(`\n# ${game}\n`))
  const own = part.slice(part.indexOf(`### ${title}\n`))
  const list = own.slice(0, own.indexOf('\n#', 5))
  const values = {}
  for (const [, name, sign, number] of list.matchAll(/(?:\*\* \| |, )([^|,(]+?)(?:, (?:offense|defense))? \(([+−]?)([\d.]+)\)/g)) values[name] = Math.max(values[name] ?? -99, (sign === '−' ? -1 : 1) * Number(number))
  return values
}
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUITS = ['pentagrams', 'cups', 'swords', 'wands']
const PLAYING = [...SUITS.flatMap((suit) => RANKS.map((rank) => `${suit}-${rank}`)), 'joker']
const tarokerPoints = (rank) => ({ A: 11, J: 11, Q: 12, K: 13 })[rank] ?? Number(rank)
const list = (words) => words.split(' ').filter(Boolean)

// ---------- Tastes ----------

/**
 * `likes`: cards that count for more with this way to play. `suits` and `ranks`: playing cards it prefers. `themes`: the Burdens
 * it is not afraid of.
 */
const TASTES = {
  taroker: {
    tactical: { suits: {}, ranks: {}, themes: ['corrupted'], likes: '58 68 220 79 84 73' },
    // Flushes and straights, out of two suits.
    gambler: { suits: { wands: 7, swords: 5 }, ranks: { 10: 2, 9: 2, 8: 2 }, themes: ['fiery'], likes: '57 86 87 95 92 99 100 240 64 218 hierophant star fiery-chariot fiery-wheel wheel-of-fortune tower' },
    // The same ranks in every suit.
    steady: { suits: {}, ranks: { K: 4, Q: 4, A: 3, J: 3, 10: 2 }, themes: ['plagued'], likes: '80 70 91 89 60 62 96 strength death high-priestess magician plagued-hermit plagued-death' },
    hostile: { suits: {}, ranks: { K: 3, Q: 2, J: 2 }, themes: ['hexed', 'corrupted'], likes: '223 237 55 56 83 104 97 206 devil moon judgement hanged-man sun justice temperance hexed-justice hexed-fool hexed-moon corrupted-strength corrupted-justice' },
    builder: { suits: { cups: 4, pentagrams: 4 }, ranks: {}, themes: ['celestial'], likes: '50 48 49 236 59 72 73 85 88 90 94 208 209 chariot lovers empress celestial-hermit celestial-fool celestial-empress' },
  },
  warot: {
    tactical: { suits: {}, likes: 'backup trap cautious dimensions chaos polymorph justice chariot' },
    offensive: { suits: { swords: 2 }, likes: 'strong bloodthirsty glass-cannon armor-piercing rallying-cry revolutionary kamikaze relentless inspiring mighty strength tower emperor chariot arrows catapult firebolt enrage bswords battle binspiring' },
    defensive: { suits: { cups: 2 }, likes: 'sturdy hefty shield guardian bolster tank bodyguard trap unyielding beloved supportive shield-pack temperance empress hermit hierophant icetrap iceblock holylight ward bcups grassy rejuvenation' },
    sly: { suits: { wands: 2 }, likes: 'ambush trap slippery subterfuge shapeshifter trickster theft surprise counter demoralizing moon magician devil polymorph ambush smokescreen mindcontrol bwands smoky void morphing' },
    thrifty: { suits: { pentagrams: 2 }, likes: 'infinite overcharge necromancer leech sore-loser avenger sanguine cautious judgement death hermit sun manaburn warp bpentagrams necrosis rejuvenation scavenge' },
    mystic: { suits: { wands: 1, pentagrams: 1 }, likes: 'overcharge mage-hunter warm-up curse transmute shrug-off devouring magician star world wheel-of-fortune chaosbolt manabolt manaburn thunderbolt polymorph mindcontrol magical chaos corruption' },
  },
}

/** Takes the best, one by one. Every further copy of a card counts for less, and for a lot less in an easier deck. */
function best(ids, worth, { count, most, less, allowed = () => true }) {
  const taken = {}
  for (let i = 0; i < count; i++) {
    let top = null
    for (const id of ids) {
      const copies = taken[id] ?? 0
      if (copies >= most(id) || !allowed(id, taken)) continue
      const value = worth(id) - copies * less(id)
      if (!top || value > top.value) top = { id, value }
    }
    taken[top.id] = (taken[top.id] ?? 0) + 1
  }
  return taken
}
const written = (taken) => Object.entries(taken).map(([id, count]) => (count > 1 ? `${id}*${count}` : id)).join(' ')
const total = (taken) => Object.values(taken).reduce((sum, count) => sum + count, 0)

/**
 * How many cards are in each part, and how much less another copy counts. `taste`: how much the way to play counts, and `blur`: how
 * much it counts what a card is worth. Easy is meant to be about as strong as the first deck, Normal as the best one that can be
 * made from the cards everybody begins with, and Hard as strong as it gets with the fewest cards there can be.
 */
const TAROKER = {
  easy: { cards: 58, tarots: 28, rituals: 96, copies: 13, taste: 0.6, blur: 0.4 },
  normal: { cards: 50, tarots: 26, rituals: 60, copies: 8, taste: 0.8, blur: 0.6 },
  hard: { cards: 40, tarots: 21, rituals: 30, copies: 2.5, taste: 1, blur: 1 },
}

function tarokerDecks(RITUALS) {
  const names = (texts) => Object.fromEntries(texts.map(({ id, name }) => [name, String(id)]))
  const majors = Object.fromEntries(data('majors').map(({ id, name }) => [name, id]))
  const themed = data('taroker-themed').tarots ?? data('taroker-themed')
  const rituals = names(data('taroker-rituals'))
  const byId = (values, ids) => Object.fromEntries(Object.entries(values).flatMap(([name, value]) => (ids[name] ? [[ids[name], value]] : [])))
  const TAROT = { ...byId(tiers('Taroker', 'Tarots'), majors), ...byId(tiers('Taroker', 'Themed Tarots'), names(themed.map(({ name, art }) => ({ name, id: art })))) }
  const RITUAL = byId(tiers('Taroker', 'Rituals'), rituals)
  const made = {}
  for (const { id: level } of KINDS.taroker.levels) {
    // How many cards, and how much less another copy counts. The first deck has 54 playing cards, and Hard the fewest there can be.
    const { cards, tarots, rituals: many, copies, taste, blur } = TAROKER[level]
    for (const { id: archetype } of KINDS.taroker.archetypes) {
      const { suits, ranks, themes, likes } = TASTES.taroker[archetype]
      const liked = new Set(list(likes))
      const most = () => MOST[level]
      const isThemed = (id) => !Object.values(majors).includes(id)
      const themedMost = { easy: 2, normal: 4, hard: 6 }[level]
      const tarot = best(Object.keys(TAROT), (id) => TAROT[id] * blur + (liked.has(id) ? 7 * taste : 0), {
        count: tarots, most, less: () => copies * 0.8,
        allowed: (id, taken) => !isThemed(id) || (themes.some((theme) => id.startsWith(theme)) && TAROT[id] + (liked.has(id) ? 7 : 0) > 0 && total(Object.fromEntries(Object.entries(taken).filter(([other]) => isThemed(other)))) < themedMost),
      })
      const ritual = best(Object.keys(RITUAL), (id) => RITUAL[id] * blur + (liked.has(id) ? 12 * taste : 0), { count: many, most, less: (id) => copies * (RITUALS[id].once ? 3 : 1.6) })
      const card = best(PLAYING, (id) => {
        const [suit, rank] = id.split('-')
        return id === 'joker' ? 20 : tarokerPoints(rank) * blur + ((suits[suit] ?? 0) + (ranks[rank] ?? 0)) * taste
      }, { count: cards, most, less: (id) => (id === 'joker' ? copies / 2 : copies) })
      made[`${level} ${archetype}`] = { tarot: written(tarot), ritual: written(ritual), card: written(card) }
    }
  }
  const one = { most: (id) => (id === 'joker' ? 2 : 1), less: () => 0 }
  const plain = Object.values(majors)
  const trimmed = {
    tarot: written(best(plain, (id) => TAROT[id], { count: RULES.taroker.tarots.min, ...one })), ritual: written(best(Object.keys(RITUAL), (id) => RITUAL[id], { count: RULES.taroker.rituals.min, ...one })),
    card: written(best(PLAYING, (id) => (id === 'joker' ? 20 : tarokerPoints(id.split('-')[1])), { count: RULES.taroker.playingCards.min, ...one })),
  }
  return { made, trimmed }
}

/** As for Taroker. Here the values are those that were measured by training, in points of a hundred. `ranks`: how much they count for the playing cards, and `middle`: how much it keeps away from the strongest and the weakest of them. */
const WAROT = {
  easy: { tarots: 26, perks: 66, spells: 30, items: 32, copies: 2.5, taste: 0.4, blur: 0.15, ranks: 0.03, middle: 0.007 },
  normal: { tarots: 18, perks: 46, spells: 20, items: 20, copies: 1, taste: 0.8, blur: 0.6, ranks: 0.5 },
  hard: { tarots: 11, perks: 30, spells: 12, items: 12, copies: 0.25, taste: 1, blur: 1, ranks: 1 },
}
const WORTH = data('warot-measured').worth
const worths = (kind) => Object.fromEntries(Object.entries(WORTH).flatMap(([name, value]) => (name.startsWith(`${kind} `) ? [[name.slice(kind.length + 1), value]] : [])))
const strength = (id) => (id === 'joker' ? RULES.warotStrength.Joker : (RULES.warotStrength[id.split('-')[1]] ?? Number(id.split('-')[1])))
/** The thirty playing cards that are worth the most together and are not too strong. `worth` is what one more copy is worth. */
function thirty(worth, most) {
  const { min: count } = RULES.warot.playingCards
  const { max } = RULES.warotStrength
  // The best there is for every number of cards and every strength, one copy after another.
  const top = Array.from({ length: count + 1 }, () => Array(max + 1).fill(null))
  top[0][0] = { value: 0, last: null }
  for (const id of PLAYING) for (let copy = 0; copy < most; copy++) {
    for (let n = count; n > 0; n--) for (let sum = max; sum >= strength(id); sum--) {
      const before = top[n - 1][sum - strength(id)]
      const value = before && before.value + worth(id, copy)
      if (before && (!top[n][sum] || value > top[n][sum].value)) top[n][sum] = { value, last: { id, before } }
    }
  }
  let now = top[count].filter(Boolean).reduce((a, b) => (b.value > a.value ? b : a))
  const taken = {}
  for (; now.last; now = now.last.before) taken[now.last.id] = (taken[now.last.id] ?? 0) + 1
  return Object.fromEntries(PLAYING.flatMap((id) => (taken[id] ? [[id, taken[id]]] : [])))
}
function warotDecks() {
  const made = {}
  const ids = { tarot: data('majors').map(({ id }) => id), perk: data('warot-perks').map(({ id }) => id), spell: data('warot-spells').map(({ id }) => id), item: data('warot-war-items').map(({ id }) => id) }
  const build = ({ tarots, perks, spells, items, copies, taste, blur, ranks: much, middle = 0 }, most, { suits, likes }) => {
    const liked = new Set(list(likes))
    const part = (kind, count, likes, less) => {
      const worth = worths(kind)
      return written(best(ids[kind], (id) => (worth[id] ?? 0) * blur + (liked.has(id) ? likes * taste : 0), { count, most: () => most, less: () => less }))
    }
    const ranks = worths('card')
    return {
      wtarot: part('tarot', tarots, 5, 2 + copies * 4), perk: part('perk', perks, 1.5, copies), spell: part('spell', spells, 1, copies), item: part('item', items, 4, 1 + copies * 3),
      card: written(thirty((id, copy) => (ranks[id === 'joker' ? id : id.split('-')[1]] ?? 0) * much - middle * (strength(id) - 7.5) ** 2 + (suits[id.split('-')[0]] ?? 0) * taste - copy * copies * 3, most)),
    }
  }
  for (const { id: level } of KINDS.warot.levels) for (const { id: archetype } of KINDS.warot.archetypes) made[`${level} ${archetype}`] = build(WAROT[level], MOST[level], TASTES.warot[archetype])
  const { tarots, perks, spells, warItems } = RULES.warot
  return { made, trimmed: build({ tarots: tarots.min, perks: perks.min, spells: spells.min, items: warItems.min, copies: 0, taste: 0, blur: 1, ranks: 1 }, 1, { suits: {}, likes: '' }) }
}

// ---------- Playing with them ----------

const read = (words) => Object.fromEntries(list(words).map((word) => [word.split('*')[0], Number(word.split('*')[1] ?? 1)]))
const START = {
  taroker: () => ({
    tarots: Object.fromEntries(data('majors').map(({ id }) => [id, 1])), rituals: Object.fromEntries(data('taroker-rituals').map(({ id }) => [id, 1])),
    cards: Object.fromEntries(PLAYING.map((id) => [id, id === 'joker' ? 2 : 1])),
  }),
}
const own = ({ tarot, ritual, card }) => ({ tarots: read(tarot), rituals: read(ritual), cards: read(card) })
async function checkTaroker(decks, trimmed, out) {
  const { crew } = await import('./taroker/crew.mjs')
  const { addStats, share } = await import(join(out, 'all.mjs'))
  const { run, end } = crew(out, Number(options.cores))
  const names = Object.keys(decks).filter((name) => name.includes(options.only)).flatMap((name) => [`${name} first`, `${name} trimmed`])
  const jobs = names.flatMap((id) => {
    const [level, archetype, against] = id.split(' ')
    const name = `${level} ${archetype}`
    return Array.from({ length: Math.ceil(options.sets / 2) }, (_, i) => ({ id, who: [`${id} own`, `${id} other`], from: i * 2 + 1, to: i * 2 + 3, decks: [own(decks[name]), against === 'first' ? START.taroker() : own(trimmed)] }))
  })
  const all = {}
  await run(() => jobs.shift() ?? null, ({ id, all: news }) => {
    for (const [name, stats] of Object.entries(news)) all[name] = addStats(all[name], stats)
  })
  await end()
  for (const name of names) {
    const [own, other] = [all[`${name} own`], all[`${name} other`]]
    const { percent, error } = share(own)
    console.log(`${name.padEnd(26)} wins ${percent.toFixed(0)}% ±${error.toFixed(0)}, ${(own.points / own.rounds).toFixed(0)} points a round to ${(other.points / other.rounds).toFixed(0)}`)
  }
}

const ownInWarot = ({ wtarot, perk, spell, item, card }) => ({ tarots: read(wtarot), perks: read(perk), spells: read(spell), items: read(item), cards: read(card) })
/** Every game is played twice, once from each side. Both think the same way: only their decks are different. */
async function checkWarot(decks, first, trimmed) {
  process.env.CORES = options.cores
  const { crew, share, say } = await import('./warot/crew.mjs')
  const { playAll, stop } = await crew('decks')
  const names = Object.keys(decks).filter((name) => name.includes(options.only)).flatMap((name) => [`${name} first`, `${name} trimmed`])
  const all = Object.fromEntries(names.map((name) => [name, { games: 0, won: 0 }]))
  const jobs = Array.from({ length: Math.ceil(options.sets) }, (_, i) => names.flatMap((id) => {
    const [level, archetype, against] = id.split(' ')
    const two = [ownInWarot(decks[`${level} ${archetype}`]), ownInWarot(against === 'first' ? first : trimmed)].map((deck, at) => ({ name: 'AB'[at], level: options.level, archetype, deck }))
    return [two, two.toReversed()].map((all, flip) => ({ id, flip, seed: 3_000_017 + i * 7919, all }))
  })).flat()
  await playAll(jobs.map(({ id: of, ...job }) => ({ ...job, of })), ({ of, flip }, { champion }) => {
    all[of].games++
    all[of].won += champion === null ? 0.5 : +(champion === flip)
  })
  await stop()
  for (const name of names) console.log(`${name.padEnd(26)} wins ${say(share(all[name].won, all[name].games))}`)
}

/** The deck that everybody begins with, in the same words as the others. */
async function firstDeck() {
  const { build } = await import('vite')
  const out = join(root, 'node_modules/.cache', `first-deck-${process.pid}`)
  await build({ root, configFile: false, publicDir: false, logLevel: 'error', build: { ssr: true, outDir: out, minify: false, rollupOptions: { input: { decks: join(root, 'src/profile/botDecks.ts') }, output: { entryFileNames: '[name].mjs' } } } })
  const { written, botDeck } = await import(join(out, 'decks.mjs'))
  return written('warot', botDeck('warot', { level: 'nobody', archetype: 'at all' }))
}

const file = join(root, 'src/data/bot-decks.json')
const decks = JSON.parse(readFileSync(file, 'utf8'))
const games = options.game ? [options.game] : Object.keys(TASTES)
if (games.includes('taroker')) {
  const { built } = await import('./taroker/crew.mjs')
  const out = await built('decks')
  const { RITUALS } = await import(join(out, 'all.mjs'))
  const { made, trimmed } = tarokerDecks(RITUALS)
  decks.taroker = made
  writeFileSync(file, `${JSON.stringify(decks, null, 1)}\n`)
  if (options.check) await checkTaroker(decks.taroker, trimmed, out)
}
if (games.includes('warot')) {
  const { made, trimmed } = warotDecks()
  decks.warot = made
  writeFileSync(file, `${JSON.stringify(decks, null, 1)}\n`)
  if (options.check) await checkWarot(decks.warot, await firstDeck(), trimmed)
}
