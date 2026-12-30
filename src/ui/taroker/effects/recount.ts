import { burst, WHITE } from '../../feel/particles'
import { float, kick } from '../../feel/moves'
import { level, move, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle } from '../../feel/stage'
import { colorOf } from '../../table/people'
import { rollScore } from '../scoring'
import { handKey } from '../spots'
import type { TarokerScene } from '../tableData'
import { signed } from '../words'
import { countTo } from './onHand'
import { onTable, withPlayer, type SetScene } from './table'

/* Hands that are on the table already, and scores that change because of something else. */

/** Every hand and every score that is not what the rules say any more counts to its new number. */
export async function recount(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  let scene = from
  for (const [seat, { played, score }] of to.players.entries()) {
    const old = scene.players[seat]
    const changed = played.flatMap((after, i) => (old.played[i] && old.played[i].total !== after.total ? [{ i, before: old.played[i].total, after: after.total }] : []))
    if (level()) {
      await Promise.all(
        changed.map(async ({ i, before, after }) => {
          const place = onTable(handKey(seat, i))
          if (!place) return
          float(middle(place.score), signed(after - before), after > before ? 'fx' : 'bad', 0.9)
          kick(place.score, 1.35, 260)
          await countTo(place.score, before, after)
        }),
      )
    }
    if (old.played.length === played.length && old.played.some((hand, i) => hand !== played[i])) scene = withPlayer(scene, seat, () => ({ played }))
    if (scene.players[seat].score !== score) {
      await rollScore(seat, scene.players[seat].score, score, seat === to.you)
      scene = withPlayer(scene, seat, () => ({ score }))
    }
  }
  if (scene !== from) set(scene)
  return scene
}

/** The round is over: hands that lay face down are turned over, one after another, and count. */
export async function turnHandsUp(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  let scene = from
  for (const [seat, { played }] of to.players.entries()) {
    for (const [i, hand] of played.entries()) {
      if (!scene.players[seat].played[i]?.faceDown) continue
      const cards = onTable(handKey(seat, i))?.all ?? []
      if (level()) {
        for (const card of cards) move(card, [{ scale: '1 1' }, { scale: '0 1.05' }], 110, { fill: 'forwards', easing: 'ease-in' })
        await nap(112)
      }
      // Yours counted from the start. Nobody knew what the others were worth.
      const isNew = scene.players[seat].played[i].cards.length === 0
      scene = withPlayer(scene, seat, (player) => ({ played: player.played.map((each, j) => (j === i ? { ...hand, faceDown: undefined } : each)) }))
      set(scene)
      const place = onTable(handKey(seat, i))
      if (!place || !level()) continue
      place.all.forEach((card, j) => {
        move(card, [{ scale: '0 1.05', filter: 'brightness(2.2)' }, { scale: '1 1', filter: 'none' }], 200, { delay: j * 40, fill: 'backwards' })
        sound.turn(j)
      })
      burst(middle(place.row), { n: 18, colors: [colorOf(seat), WHITE], speed: 2.2, up: 0.8, life: 28, spread: place.row.offsetWidth * 0.7 })
      kick(place.score, 1.4, 280)
      await nap(420)
      if (!isNew) continue
      const { score } = scene.players[seat]
      await rollScore(seat, score, score + hand.total, false)
      scene = withPlayer(scene, seat, () => ({ score: score + hand.total }))
      set(scene)
    }
  }
  return scene
}
