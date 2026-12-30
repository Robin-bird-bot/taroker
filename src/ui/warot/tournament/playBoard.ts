import { kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { level, move, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { COLORS, personAt } from '../../table/people'
import type { Play } from '../../table/useShow'
import type { BoardInfo } from './boardData'

/*
 * What happened on the board since it was last looked at, one thing after the other. As `board` in
 * design/feel/warot-tournament.js.
 */

const color = (seat: number) => COLORS[personAt(seat).color]
const LOST = '#ff5a48'
const row = (seat: number) => find(`[data-row="${seat}"]`)
const number = (seat: number, which: 'wins' | 'losses' | 'cards') => row(seat)?.querySelector(`[data-number="${which}"]`) ?? null

/** The rows fly in from both sides. */
async function comeIn(order: number[]) {
  sound.slam(1)
  sound.whoosh()
  order.forEach((seat, i) => {
    const from = i % 2 ? 1 : -1
    const element = row(seat)
    if (element) move(element, [{ translate: `${110 * from}vw 0` }, { translate: `${-1.5 * from}vw 0`, offset: 0.8 }, { translate: '0 0' }], 340, { delay: i * 70, easing: 'steps(10)', fill: 'backwards' })
  })
  await nap(520)
}
/** Who meets whom drops into place. The Reaper comes with a bell instead of a knock. */
async function land() {
  const pairs = [...(stage.element?.querySelectorAll('.meets > *') ?? [])]
  for (const pair of pairs) move(pair, [{ scale: '.4', opacity: 0 }, { scale: '1.08', opacity: 1, offset: 0.7 }, { scale: '1' }], 240, { delay: pairs.indexOf(pair) * 130, easing: 'steps(6)', fill: 'backwards' })
  for (const pair of pairs) {
    await nap(130)
    const reaper = pair.querySelector('.reaper')
    if (!reaper) {
      sound.land(0.6)
      continue
    }
    sound.toll()
    kick(reaper, 1.12, 300)
    burst(middle(reaper), { n: 34, colors: ['#1b1824', '#45405a', '#8d879e'], speed: 2.4, up: 1.2, life: 44, size: 4 })
  }
  await nap(130)
}

const who = ({ stage, round, pairs }: BoardInfo) => JSON.stringify([stage, round, pairs.map(({ seats }) => seats)])

export const playBoard: Play<BoardInfo> = async (from, to, set) => {
  const { rows } = to
  const seats = rows.map((_, seat) => seat)
  const more = (which: 'wins' | 'losses') => seats.filter((seat) => rows[seat][which] > from.rows[seat][which])
  /** Whose round is over, and how it ended for them: first those who won. */
  const ended = (['wins', 'losses'] as const).flatMap((which) => more(which).map((seat) => ({ seat, which })))
  /** You are looking on while the others play. */
  const isLive = !from.isComing && who(from) === who(to)
  // While they play nobody changes places, only when a round is over.
  const rest = isLive && ended.length === 0 ? { ...to, order: from.order } : to
  if (!level()) return rest

  let now: BoardInfo = { ...from, rows: from.rows.map((each, seat) => ({ ...each, tarots: rows[seat].tarots, isPlaying: isLive && rows[seat].isPlaying })) }
  const show = (next: Partial<BoardInfo>) => set((now = { ...now, ...next }))
  const change = (seat: number, next: Partial<BoardInfo['rows'][number]>) => (now = { ...now, rows: now.rows.with(seat, { ...now.rows[seat], ...next }) })
  if (from.isComing) await comeIn(from.order)
  else if (isLive) show({ pairs: to.pairs })
  else show({ stage: 'waiting', round: to.stage === 'over' ? from.round : to.round, pairs: [] })

  // Cards left, one by one. While others play they go down as they lose them.
  const steps = seats.map((seat) => rows[seat].cards - from.rows[seat].cards)
  const most = Math.max(...steps.map(Math.abs))
  const isUp = steps.some((step) => step > 0)
  for (let i = 1; i <= (isLive ? Math.min(1, most) : most); i++) {
    const moving = seats.filter((seat) => Math.abs(steps[seat]) >= i)
    for (const seat of moving) change(seat, { cards: isLive ? rows[seat].cards : now.rows[seat].cards + Math.sign(steps[seat]) })
    show({})
    for (const seat of moving) {
      const at = number(seat, 'cards')
      if (!at || steps[seat] > 0) continue
      kick(at, isLive ? 1.3 : 1.2, isLive ? 160 : 90)
      if (isLive || i % 2) burst(middle(at), { n: isLive ? 8 : 4, colors: [color(seat), WHITE], speed: isLive ? 1.8 : 1.5, up: 0.6, life: isLive ? 20 : 16 })
    }
    if (isUp) sound.tick(i * 0.6)
    else if (isLive) sound.crack(1)
    else sound.puff(1)
    await nap(isLive ? 90 : isUp ? 26 : Math.max(60, Math.min(120, 1000 / most)))
  }

  if (ended.length > 0) await nap(160)
  for (const { seat, which } of ended) {
    const isWin = which === 'wins'
    change(seat, { [which]: rows[seat][which] })
    show({})
    const at = number(seat, which)
    if (at) {
      kick(at, 1.8, 280)
      ring(middle(at), isWin ? color(seat) : LOST, 30, 3)
      burst(middle(at), { n: isWin ? 18 : 9, colors: isWin ? [color(seat), '#fff6d8'] : [LOST, '#5a2c26'], speed: 2.4, up: 0.6, life: 26, size: 3 })
    }
    if (isWin) sound.coin()
    else sound.thud(2)
    await nap(150)
  }

  if (rest.order.join() !== now.order.join()) {
    await nap(200)
    sound.whoosh()
    show({ order: rest.order })
    await nap(380)
    sound.land(0.6)
  }

  const gone = seats.filter((seat) => rows[seat].isOut && !now.rows[seat].isOut)
  if (gone.length > 0) {
    for (const seat of gone) change(seat, { isOut: true })
    show({})
    for (const seat of gone) if (row(seat)) move(row(seat)!, [{ filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }], 420, { easing: 'steps(6)' })
    sound.defeat(false)
    await nap(520)
  }

  if (isLive) return rest
  set(rest)
  if (to.stage !== 'over') await land()
  else if (to.champion !== null) {
    sound.win(row(to.champion)?.classList.contains('mine') ? 4 : 2)
    const winner = row(to.champion)
    if (winner) {
      kick(winner, 1.05, 320)
      burst(middle(winner), { n: 70, colors: [color(to.champion), '#f2b632', '#fff6d8'], speed: 4, up: 1.4, mark: 'any', life: 50, spread: window.innerWidth * 0.5 })
    }
    await nap(700)
  }
  return rest
}
