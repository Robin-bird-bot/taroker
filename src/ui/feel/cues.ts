import { asset } from '../assets'
import { duckMusic, unduckMusic } from './music'
import { isSkipping, lasting, onSkip, onStop } from './run'
import { quietly, speakers } from './sound'

/*
 * The recorded music of the rare Constellations: one file for each cue, loaded once its Constellation has been drawn.
 * It has its own way to the speakers, because the small sounds would be pushed down by it.
 */

/** How loud each cue is next to the others. */
const LOUDNESS = {
  calm: 0.5, star: 0.5, lines: 0.5, swell: 0.6, settle: 0.7, rising: 1, dread: 1, fullmoon: 0.95, rise: 0.7, ascended: 1.12,
  devour: 1, ignite: 1.12, release: 0.95, flicker: 0.75, saucer: 0.9, beam: 0.6, gone: 0.75, invasion: 1.05, aurora: 1,
  'blood-moon': 1, uranus: 1, neptune: 1, jupiter: 1, saturn: 1, mars: 1, pluto: 1, venus: 1, mercury: 1, comet: 1, supernova: 1,
  'false-star': 1, eclipse: 1, 'super-moon': 1, 'micro-moon': 0.85,
}
export type Cue = keyof typeof LOUDNESS
export const isCue = (name: string): name is Cue => name in LOUDNESS

const recordings = new Map<Cue, Promise<AudioBuffer | null>>()
function load(name: Cue, context: AudioContext): Promise<AudioBuffer | null> {
  let recording = recordings.get(name)
  if (!recording) {
    recording = fetch(asset(`audio/constellations/${name}.mp3`))
      .then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(answer.statusText))))
      .then((bytes) => context.decodeAudioData(bytes))
      .catch(() => {
        // No connection. The reveal goes on without it, and it is tried again next time.
        recordings.delete(name)
        return null
      })
    recordings.set(name, recording)
  }
  return recording
}
/** Loads some cues before they are needed, but never waits longer than `patience` milliseconds for them. */
export async function loadCues(names: Cue[], patience: number) {
  const on = speakers()
  if (!on) return
  await Promise.race([Promise.all(names.map((name) => load(name, on.context))), new Promise((done) => setTimeout(done, patience))])
}

let out: GainNode | null = null
function outOf(context: AudioContext, volume: number): GainNode {
  if (!out) {
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -4
    limiter.knee.value = 3
    limiter.ratio.value = 14
    limiter.attack.value = 0.003
    limiter.release.value = 0.16
    out = context.createGain()
    out.connect(limiter)
    limiter.connect(context.destination)
  }
  out.gain.value = volume * 1.25
  return out
}

/** Something that plays. `stop` fades it out over this many milliseconds. */
export interface Playing {
  stop: (ms: number) => void
}
const playing = new Set<Playing>()

/**
 * Plays a cue. One that is still loading joins in at the place it would have reached by then. Music cannot go faster or
 * slower with the Speed setting, so where its big moment `lands`, in milliseconds, it starts further on or a little later.
 */
export const cue = (name: Cue, how: { v?: number; rate?: number; lands?: number } = {}): Playing => quietly(() => start(name, how), { stop: () => {} })
function start(name: Cue, { v = 1, rate = 1, lands = 0 }: { v?: number; rate?: number; lands?: number }): Playing {
  const on = speakers()
  if (!on || isSkipping()) return { stop: () => {} }
  const { context, volume } = on
  const loudness = context.createGain()
  loudness.gain.value = v * LOUDNESS[name]
  loudness.connect(outOf(context, volume))
  let source: AudioBufferSourceNode | null = null
  let isOver = false
  const asked = context.currentTime + (lasting(lands) - lands) / 1000
  const mine: Playing = {
    stop(ms) {
      if (isOver) return
      isOver = true
      playing.delete(mine)
      quietly(() => {
        const end = context.currentTime + ms / 1000
        loudness.gain.cancelScheduledValues(context.currentTime)
        loudness.gain.setValueAtTime(loudness.gain.value, context.currentTime)
        loudness.gain.linearRampToValueAtTime(0, end)
        source?.stop(end + 0.03)
      }, undefined)
    },
  }
  playing.add(mine)
  void load(name, context).then((recording) => {
    const late = (context.currentTime - asked) * rate
    if (isOver || !recording || late > recording.duration) return void playing.delete(mine)
    source = context.createBufferSource()
    source.buffer = recording
    source.playbackRate.value = rate
    source.connect(loudness)
    source.onended = () => {
      playing.delete(mine)
      loudness.disconnect()
    }
    source.start(Math.max(0, asked), late < 0.03 ? 0 : late)
    // The music behind everything makes room for the longer ones.
    const long = (recording.duration - Math.max(0, late)) / rate
    if (recording.duration > 2.4) duckMusic(long - 0.6)
  }).catch((reason) => {
    playing.delete(mine)
    console.warn('A sound could not be played.', reason)
  })
  return mine
}

/** Semitones of a scale in which no two notes sound wrong together. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27]
/** The stars climb it, one after another. */
export const starCue = (i: number, stars: number) =>
  cue('star', { v: 0.5 + (0.4 * i) / stars, rate: 2 ** ((SCALE[Math.min(11, Math.round((i * 11) / Math.max(stars - 1, 1)))] - 10) / 12) })

/** How long all music takes to fade when the player skips. */
const FADE = 200
const quiet = () => {
  if (playing.size > 0) unduckMusic()
  for (const each of [...playing]) each.stop(FADE)
}
onSkip(quiet)
onStop(quiet)
