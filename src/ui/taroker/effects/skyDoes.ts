import { float, kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { isSkipping, level, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle, type Spot } from '../../feel/stage'
import { handKey } from '../spots'
import { signed, skyCard } from '../words'
import { flyMark } from './loose'
import { flashSky, skyLight } from './reveal'
import type { Entry } from './strike'
import { inFan, onTable, portrait } from './table'

type Did = Entry<'sky'>

const counted = (count: number, word: string) => `${signed(count)} ${word}${Math.abs(count) === 1 ? '' : 's'}`
/** What it did, in as few words as fit above a portrait. */
export function inShort({ did, cards = 0, tarots = 0, points = 0, plays = 0, places = 0, wins = 0 }: Did): string {
  switch (did) {
    case 'gave':
      if (plays) return counted(plays, 'play turn')
      if (places) return counted(places, 'hand slot')
      if (tarots) return counted(tarots, 'Tarot')
      return points ? signed(points) : counted(cards, 'card')
    case 'took':
      if (wins) return `-${wins} victory`
      return tarots ? counted(-tarots, 'Tarot') : `-${points}`
    case 'back':
      return counted(tarots, 'Tarot')
    case 'helped':
      return 'No hand'
    case 'stuck':
      return 'Out'
    case 'won':
      return `${points}!`
    case 'changed':
    case 'threw':
    case 'rests':
      return ''
  }
}

/** The Constellation lights up in the table, and what it did appears at each player it did it to. */
export async function skyDoes(entries: Did[], you: number) {
  if (!level() || isSkipping()) return
  flashSky()
  sound.glow()
  const light = skyLight(skyCard(entries[0].sky).hue)
  await Promise.all(
    entries.map(async (entry, i) => {
      const { seat, did, on } = entry
      await nap(i * 110)
      const face = portrait(seat)
      if (!face || isSkipping()) return
      const at: Spot = middle(face)
      if (on) {
        // The Sword flies from its owner to the hand it lands on.
        const hand = onTable(handKey(on.seat, on.hand))
        const fan = seat === you ? inFan() : []
        const from = fan.length > 0 ? middle(fan[Math.floor(fan.length / 2)]) : at
        if (hand) await flyMark(from, middle(hand.row), light)
        return
      }
      const isBad = did === 'took' || did === 'stuck'
      const words = inShort(entry)
      if (words) float(at, words, isBad ? 'bad' : 'fx', 0.9)
      kick(face, did === 'won' ? 1.2 : 1.1, 240)
      burst(at, { n: did === 'won' ? 50 : 14, colors: [light, WHITE], speed: did === 'won' ? 3.4 : 2, up: 1, life: 30, spread: face.clientWidth })
      if (did === 'won') ring(at, light, 90, 3)
    }),
  )
  await nap(entries.some(({ seat }) => seat === you) ? 380 : 220)
}
