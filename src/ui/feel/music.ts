import { useEffect } from 'react'
import type { Game } from '../../data'
import type { SkyTier } from '../../data/skies'
import { asset } from '../assets'
import { onSettings, settings } from '../settings'
import { AUCTION, ONCE, PIECES, SHOPS, SIDES, TIERS, type Mix, type Part, type Piece } from './pieces'
import { playerFor } from './player'
import { audio, onAudio, quietly } from './sound'

/*
 * Which music is heard where. Every screen says what it wants; it only starts once a browser allows sound, after the first
 * click or key. Its volume is separate from the sounds, and at 0 nothing is loaded.
 */

let player: ReturnType<typeof playerFor> | null = null
let wanted: { piece: Piece; mix: Mix } | null = null

/** Loudness is not heard in even steps, so the lower half of the slider is spread out. */
const loudness = () => (settings().music / 100) ** 1.4 * 0.9

/** Those that are played once are short, and are kept: they have to begin on time. */
const kept = new Map<Part, Promise<AudioBuffer>>()
const load = (context: AudioContext) => (part: Part) => {
  const known = kept.get(part)
  if (known) return known
  const file = fetchPart(context, part)
  if (ONCE.includes(part)) {
    kept.set(part, file)
    file.catch(() => kept.delete(part))
  }
  return file
}
async function fetchPart(context: AudioContext, part: Part) {
  const answer = await fetch(asset(`audio/music/${part}.mp3`))
  if (!answer.ok) throw new Error(answer.statusText)
  return context.decodeAudioData(await answer.arrayBuffer())
}

const update = (seconds = 1.2) => quietly(() => change(seconds), undefined)
function change(seconds: number) {
  const context = audio()
  if (!context) return
  if (!wanted || settings().music === 0) return player?.stop()
  player ??= playerFor(context, load(context))
  player.setVolume(loudness())
  if (isAlone) return
  player.play(wanted.piece, wanted.mix, seconds)
}
onAudio(() => update())
let volume = settings().music
onSettings(() => {
  if (volume === (volume = settings().music)) return
  update()
})

/** Changes to a piece of music. If it is already playing it simply goes on. */
export function playMusic(piece: Piece, mix: Mix = PIECES[piece].mix) {
  if (wanted?.piece === piece && wanted.mix === mix) return
  wanted = { piece, mix }
  update()
}
/** For a screen: its piece plays from when it opens, and on until another screen asks for something else. Null leaves it as it is. */
export function useMusic(piece: Piece | null) {
  useEffect(() => {
    // A game that goes on keeps its Constellation's mix.
    if (piece && wanted?.piece !== piece) playMusic(piece)
  }, [piece])
}

/** The shop opens: its own tune comes in over the piece of the menu. What it gives back is for when it closes: the piece goes on, and never starts again. */
export function musicOfShop(game: Game) {
  const piece = `menu-${game}` as const
  const change = (mix: Mix) => {
    wanted = { piece, mix }
    update(1)
  }
  change(SHOPS[game])
  return () => {
    if (wanted?.mix === SHOPS[game]) change(PIECES[piece].mix)
  }
}

/** Warot's table on the day of an auction: it gets a little louder, and with the cloth another part takes over. */
export function musicOfAuction(at: keyof typeof AUCTION) {
  if (wanted?.piece !== 'table-warot' || wanted.mix === AUCTION[at]) return
  wanted = { piece: 'table-warot', mix: AUCTION[at] }
  update(at === 'off' ? 2 : 1.5)
}

/** Something that is played once has all the speakers to itself. */
let isAlone = false
/** Loads a file that is played once, before it is needed. */
export const readyMusic = (part: Part) =>
  quietly(() => {
    const context = audio()
    if (context && settings().music > 0) void load(context)(part).catch(() => {})
  }, undefined)
/** Plays a file once instead of the music. Null if it cannot be heard. What it gives back ends it, and the music comes back. */
export const musicOnce = (part: Part) =>
  quietly(() => {
    if (!audio() || settings().music === 0) return null
    update()
    if (!player) return null
    isAlone = true
    const end = player.once(part)
    return () => {
      end(0.5)
      isAlone = false
      update()
    }
  }, null)

/** On the first screen: the side somebody points at comes forward. */
export const musicOfSide = (side: Game | null) => playMusic('first', side ? SIDES[side] : PIECES.first.mix)

/** At Taroker's table: there is more of it for the higher Constellations. The change takes a while. */
export function musicOfSky(tier: SkyTier) {
  if (wanted?.piece !== 'table-taroker' || wanted.mix === TIERS[tier]) return
  wanted = { piece: 'table-taroker', mix: TIERS[tier] }
  update(3)
}

/** Goes down while something else has the stage, and then comes back. */
export const duckMusic = (seconds: number, to = 0.14) => quietly(() => player?.duck(seconds, to), undefined)
export const unduckMusic = () => quietly(() => player?.unduck(), undefined)
