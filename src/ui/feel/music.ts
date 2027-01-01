import { useEffect } from 'react'
import type { Game } from '../../data'
import type { SkyTier } from '../../data/skies'
import { asset } from '../assets'
import { onSettings, settings } from '../settings'
import { PIECES, SIDES, TIERS, type Mix, type Part, type Piece } from './pieces'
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

const load = (context: AudioContext) => async (part: Part) => {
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
