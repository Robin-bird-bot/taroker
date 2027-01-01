import { OVERLAP, PIECES, type Mix, type Part, type Piece } from './pieces'

/*
 * Plays one piece of music at a time, in a loop without a gap. An <audio> element leaves one, so this uses Web Audio.
 * Knows nothing about screens or settings: see music.ts.
 */

interface Voice {
  gain: GainNode
  /** Null until the file has been loaded. */
  source: AudioBufferSourceNode | null
  /** Lets go of it once it cannot be heard any more. */
  ends?: ReturnType<typeof setTimeout>
}
interface Running {
  piece: Piece
  gain: GainNode
  mix: Mix
  voices: Map<Part, Voice>
  /** When the piece began, on the clock of the speakers. Every file joins at the place where the others are. */
  began: number | null
}

/** How long one piece fades into the next, and how long a file takes to come in, in seconds. */
const FADE = 1
const COME_IN = 0.8
const partsOf = (mix: Mix) => Object.entries(mix) as [Part, number][]

export function playerFor(context: AudioContext, load: (part: Part) => Promise<AudioBuffer>) {
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 6
  limiter.ratio.value = 8
  limiter.attack.value = 0.004
  limiter.release.value = 0.25
  const volume = context.createGain()
  volume.gain.value = 0
  /** Goes down while something else has the stage. */
  const room = context.createGain()
  volume.connect(room)
  room.connect(limiter)
  limiter.connect(context.destination)

  let now: Running | null = null
  let quiet: ReturnType<typeof setTimeout> | undefined

  function fade({ gain }: GainNode, to: number, seconds: number) {
    gain.cancelScheduledValues(context.currentTime)
    gain.setTargetAtTime(to, context.currentTime, seconds / 3)
  }

  async function join(running: Running, part: Part, seconds: number) {
    const voice: Voice = { gain: context.createGain(), source: null }
    voice.gain.gain.value = 0
    voice.gain.connect(running.gain)
    running.voices.set(part, voice)
    const file = await load(part).catch(() => null)
    // In the meantime it may have gone on to something else.
    if (now !== running || running.voices.get(part) !== voice) return
    // No connection. It is tried again the next time something changes.
    if (!file) return void running.voices.delete(part)
    const { length } = PIECES[running.piece]
    const at = context.currentTime + 0.05
    running.began ??= at
    const source = context.createBufferSource()
    source.buffer = file
    source.loop = true
    source.loopStart = OVERLAP
    source.loopEnd = OVERLAP + length
    source.connect(voice.gain)
    source.start(at, OVERLAP + ((at - running.began) % length))
    voice.source = source
    fade(voice.gain, running.mix[part] ?? 0, seconds)
  }

  function leave(running: Running, part: Part, voice: Voice) {
    clearTimeout(voice.ends)
    voice.source?.stop()
    voice.gain.disconnect()
    running.voices.delete(part)
  }

  /** Brings the files of the piece that is playing to another loudness. */
  function blend(mix: Mix, seconds: number) {
    if (!now) return
    const running = now
    running.mix = mix
    for (const [part, loud] of partsOf(mix)) if (loud > 0 && !running.voices.has(part)) void join(running, part, seconds)
    for (const [part, voice] of running.voices) {
      const loud = mix[part] ?? 0
      fade(voice.gain, loud, seconds)
      clearTimeout(voice.ends)
      // A minute of music takes about 25 MB once it is loaded, so nothing is kept that cannot be heard.
      if (loud === 0) voice.ends = setTimeout(() => leave(running, part, voice), seconds * 2500)
    }
  }

  function stop(seconds = FADE) {
    if (!now) return
    const running = now
    now = null
    fade(running.gain, 0, seconds)
    for (const { ends } of running.voices.values()) clearTimeout(ends)
    setTimeout(() => {
      for (const [part, voice] of [...running.voices]) leave(running, part, voice)
      running.gain.disconnect()
    }, seconds * 2200)
  }

  return {
    /** What is playing now, for the tests. */
    now: () => now && { piece: now.piece, parts: [...now.voices.keys()] },
    /** This piece, in this mix. The one before fades out while it comes in. */
    play(piece: Piece, mix: Mix, seconds: number) {
      if (now?.piece === piece) return blend(mix, seconds)
      stop()
      const gain = context.createGain()
      gain.connect(volume)
      now = { piece, gain, mix, voices: new Map(), began: null }
      for (const [part, loud] of partsOf(mix)) if (loud > 0) void join(now, part, COME_IN)
    },
    stop,
    /** Plays a file once, by itself. One that is still loading joins in where it would be by then. Gives back what ends it. */
    once(part: Part): (seconds: number) => void {
      stop(0.25)
      const gain = context.createGain()
      gain.connect(volume)
      const asked = context.currentTime
      let source: AudioBufferSourceNode | null = null
      let isOver = false
      void load(part).then((file) => {
        const late = context.currentTime - asked
        if (isOver || late > file.duration) return
        source = context.createBufferSource()
        source.buffer = file
        source.connect(gain)
        source.start(0, late < 0.03 ? 0 : late)
      }, () => {})
      return (seconds) => {
        if (isOver) return
        isOver = true
        fade(gain, 0, seconds)
        setTimeout(() => {
          source?.stop()
          gain.disconnect()
        }, seconds * 1500)
      }
    },
    setVolume: (to: number) => void volume.gain.setTargetAtTime(to, context.currentTime, 0.08),
    /** Makes room for something else for so many seconds. */
    duck(seconds: number, to: number) {
      fade(room, to, 0.35)
      clearTimeout(quiet)
      quiet = setTimeout(() => fade(room, 1, 2.2), seconds * 1000)
    },
    /** Whatever that was is over sooner. */
    unduck() {
      if (quiet === undefined) return
      clearTimeout(quiet)
      quiet = undefined
      fade(room, 1, 2.2)
    },
  }
}
