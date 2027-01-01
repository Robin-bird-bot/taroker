import { spellText } from '../../../games/warot/goods'
import type { LogEntry } from '../../../games/warot/log'
import { kick, shake } from '../../feel/moves'
import { burst } from '../../feel/particles'
import { level, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle } from '../../feel/stage'
import { showCast } from '../spells/cast'
import type { CastEntry } from '../spells/table'
import { breakIce } from './fights'
import { entrance } from './tarots'
import { flare, laneOf, tableMiddle, type Telling } from './telling'

/* Spells at the table: the tome leaves its place, and then `spells/` shows what it does. */

/** Takes the tome that was used from its place. Gives back where it was. With the Hierophant it is still there, with a charge less. */
function takeTome(t: Telling, seat: number): DOMRect | null {
  const { from, to, isMine, sideOf } = t
  const used = isMine(seat) && from.slots.find((slot) => slot && slot.charges !== (to.slots.find((now) => now?.key === slot.key)?.charges ?? 0))
  const tome = used ? find(`[data-tome="${CSS.escape(used.key)}"]`) : [...document.querySelectorAll(`.spell-shelf.${sideOf(seat)} .spell-back`)].at(-1)
  const place = tome?.getBoundingClientRect() ?? null
  t.change({ ...(isMine(seat) && { slots: to.slots }), say: '', actions: [] })
  t.player(seat, () => ({ spells: to.players[seat].spells }))
  return place
}

/** The spell is over the cards, and the table shows how things now stand. */
async function show(t: Telling, entry: CastEntry, from: DOMRect | null, before: () => void = () => {}) {
  const land = () => {
    before()
    // A shield that the spell has put up has already been shown.
    for (const { seat, lane } of entry.hits) t.shield(seat, lane)
    t.show(t.outcome())
  }
  if (level()) {
    await showCast(t, entry, from, land)
    return nap(260)
  }
  // Without the show its name has to say what happened.
  t.change({ say: spellText(entry.spell).name })
  sound.magic()
  land()
  for (const { seat, lane } of entry.hits) kick(laneOf(t.sideOf(seat), lane), 1.12, 240)
  return nap(t.isMine(entry.seat) ? 520 : 1100)
}

const SMOKE = ['#6b6474', '#9a8fa0', '#ff7f32']
export async function cast(t: Telling, entry: CastEntry) {
  const { seat, spell, shrugged = [], changed = [] } = entry
  t.spent(seat, entry.mana)
  const from = takeTome(t, seat)
  if (spell === 'smokescreen') {
    // It hangs in the air until the turn is over.
    sound.puff(4)
    const at = from ? ([from.left + from.width / 2, from.top] as const) : tableMiddle()
    burst([at[0], at[1]], { n: 40, colors: SMOKE, speed: 2.2, up: 1.4, g: -0.02, life: 60 })
    t.show(t.outcome())
    return nap(420)
  }
  await show(t, entry, from)
  for (const { seat: whose, lane } of shrugged) flare(laneOf(t.sideOf(whose), lane), 'shrug-off', 'Shrugged off')
  if (shrugged.length > 0) await nap(level() ? 420 : 1000)
  // Your own cards that came out of your hand are greeted by your Tarots, as when you put them down.
  const came = changed.flatMap((one) => (one.lane !== null && one.to && t.isMine(one.seat) && t.from.hand.some(({ card }) => JSON.stringify(card) === JSON.stringify(one.to)) ? [one.lane] : []))
  if (came.length > 0) await entrance(t, came)
}

/** A turn is over, and the cards of whoever cast Smoke Screen change places under it. */
export function smoke(t: Telling, entry: Extract<LogEntry, { type: 'shuffled' }>) {
  t.show(t.outcome())
  return show(t, { type: 'cast', seat: entry.seat, spell: 'smokescreen', mana: { red: 0, blue: 0, white: 0 }, at: [], hits: [] }, null, () => t.done(entry))
}

/** Somebody has broken the ice around their own card. */
export async function crack(t: Telling, { seat, lane, target }: Extract<LogEntry, { type: 'cracked' }>) {
  const side = t.sideOf(seat)
  t.change({ say: '', actions: [] })
  kick(laneOf(side, lane), 1.12, 240)
  await nap(140)
  shake(3)
  breakIce(laneOf(side, target))
  t.show(t.outcome())
  t.gain(seat, 'red', middle(laneOf(side, target)))
  await nap(300)
}
/** As a turn begins ice may have melted. */
export function thaw({ from, to, sideOf, news }: Telling) {
  if (!news.some(({ type }) => type === 'turn')) return
  to.players.forEach(({ lanes }, seat) =>
    lanes.forEach((held, lane) => {
      if (held && held.frozen === 0 && (from.players[seat].lanes[lane]?.frozen ?? 0) > 0) breakIce(laneOf(sideOf(seat), lane))
    }),
  )
}
