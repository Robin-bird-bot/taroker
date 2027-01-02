import { readdirSync, statSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUCTION, ONCE, OVERLAP, PIECES, SHOPS, SIDES, TIERS, type Mix, type Part, type Piece } from './pieces'
import { playerFor } from './player'

const FILES = 'public/audio/music'
const LOAD = 300

/** Speakers that only write down what they are told. Their clock follows the pretended time. */
function speakers() {
  const began = Date.now()
  const sources: { part: Part; at: number; from: number; loopStart: number; loopEnd: number; loop: boolean; isPlaying: boolean }[] = []
  const param = () => ({ value: 1, goal: 1, cancelScheduledValues() {}, setTargetAtTime(to: number) { this.goal = to } })
  const node = () => ({ connect() {}, disconnect() {} })
  const context = {
    get currentTime() { return (Date.now() - began) / 1000 },
    destination: node(),
    createGain: () => ({ ...node(), gain: param() }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBufferSource: () => {
      const source = {
        ...node(), buffer: null as unknown as { part: Part }, loop: false, loopStart: 0, loopEnd: 0,
        start(at: number, from: number) { sources.push({ part: source.buffer.part, at, from, loop: source.loop, loopStart: source.loopStart, loopEnd: source.loopEnd, isPlaying: true }); source.mine = sources.at(-1)! },
        stop() { if (source.mine) source.mine.isPlaying = false },
        mine: undefined as (typeof sources)[number] | undefined,
      }
      return source
    },
  }
  return { context: context as unknown as AudioContext, sources, playing: () => sources.filter(({ isPlaying }) => isPlaying).map(({ part }) => part).sort() }
}

let loaded: Part[] = []
let isOnline = true
const load = async (part: Part) => {
  await new Promise((done) => setTimeout(done, LOAD))
  if (!isOnline) throw new Error('No connection')
  loaded.push(part)
  return { part } as unknown as AudioBuffer
}
const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)
const start = () => {
  const out = speakers()
  return { ...out, player: playerFor(out.context, load) }
}
const partsIn = (mix: Mix) => Object.keys(mix).sort()

beforeEach(() => {
  vi.useFakeTimers()
  loaded = []
  isOnline = true
})
afterEach(() => vi.useRealTimers())

describe('the files', () => {
  it('are all there, all used, and as long as each other within a piece', () => {
    const files = readdirSync(FILES).map((file) => file.replace('.mp3', '')).sort()
    const mixes = [...Object.values(PIECES).map(({ mix }) => mix), ...Object.values(SIDES), ...Object.values(TIERS), ...Object.values(AUCTION), ...Object.values(SHOPS)]
    expect([...new Set([...mixes.flatMap(partsIn), ...ONCE])].sort()).toEqual(files)
    const sizes = (mix: Mix[]) => new Set(mix.flatMap(partsIn).map((part) => statSync(`${FILES}/${part}.mp3`).size))
    expect(sizes([PIECES.first.mix]).size).toBe(1)
    expect(sizes(Object.values(TIERS)).size).toBe(1)
    expect(sizes(Object.values(AUCTION)).size).toBe(1)
    for (const mix of Object.values(SHOPS)) expect(sizes([mix]).size).toBe(1)
  })
})

describe('the music', () => {
  it('goes round without a gap, whatever the piece', async () => {
    for (const piece of Object.keys(PIECES) as Piece[]) {
      const { player, sources } = start()
      player.play(piece, PIECES[piece].mix, 1)
      await wait(1)
      expect(sources.map(({ part }) => part).sort()).toEqual(partsIn(PIECES[piece].mix))
      for (const source of sources) {
        expect(source).toMatchObject({ loop: true, loopStart: OVERLAP, from: OVERLAP })
        expect(source.loopEnd - source.loopStart).toBe(PIECES[piece].length)
      }
    }
  })
  it('has all four layers of Taroker’s table together, even when one joins after ten minutes', async () => {
    const { player, sources, playing } = start()
    const { length } = PIECES['table-taroker']
    player.play('table-taroker', TIERS.basic, 1)
    await wait(247.3)
    player.play('table-taroker', TIERS.ascended, 3)
    await wait(355.9)
    player.play('table-taroker', TIERS.planet, 3)
    await wait(1)
    expect(playing()).toHaveLength(4)
    const [first, ...others] = sources
    for (const { at, from } of others) expect(from - OVERLAP).toBeCloseTo((at - first.at) % length, 6)
  })
  it('lets go of a layer that cannot be heard any more, and keeps one that comes back in time', async () => {
    const { player, playing } = start()
    player.play('table-taroker', TIERS.planet, 3)
    await wait(1)
    player.play('table-taroker', TIERS.basic, 3)
    await wait(2)
    player.play('table-taroker', TIERS.rising, 3)
    await wait(20)
    expect(playing()).toEqual(['table-rising', 'table-taroker'])
    expect(loaded.filter((part) => part === 'table-rising')).toHaveLength(1)
  })
  it('never leaves two pieces playing, however quickly somebody goes in and out of menus', async () => {
    const { player, playing } = start()
    const way: Piece[] = ['first', 'menu-taroker', 'table-taroker', 'menu-taroker', 'first', 'menu-warot', 'table-warot', 'menu-warot']
    for (const pause of [0, 0.1, 0.35, 0.9, 1.5]) {
      for (let i = 0; i < 24; i++) {
        const piece = way[i % way.length]
        player.play(piece, PIECES[piece].mix, 1)
        await wait(pause)
      }
      await wait(4)
      expect(playing()).toEqual(partsIn(PIECES['menu-warot'].mix))
    }
    player.stop()
    await wait(4)
    expect(playing()).toEqual([])
  })
  it('the shop comes in over the menu, which never starts again', async () => {
    for (const game of ['taroker', 'warot'] as const) {
      const { player, sources, playing } = start()
      const piece = `menu-${game}` as const
      player.play(piece, PIECES[piece].mix, 1)
      await wait(20)
      player.play(piece, SHOPS[game], 1)
      await wait(2)
      expect(playing()).toEqual([`menu-${game}`, `shop-${game}`])
      // The new one joins in at the place where the other is.
      const [menu, shop] = sources
      expect((shop.from - OVERLAP + PIECES[piece].length - (shop.at - menu.at)) % PIECES[piece].length).toBeCloseTo(0, 5)
      player.play(piece, PIECES[piece].mix, 1)
      await wait(5)
      expect([playing(), sources.length]).toEqual([[`menu-${game}`], 2])
    }
  })
  it('goes on without a file that cannot be loaded, and tries again later', async () => {
    const { player, playing } = start()
    isOnline = false
    player.play('menu-warot', PIECES['menu-warot'].mix, 1)
    await wait(1)
    expect(playing()).toEqual([])
    isOnline = true
    player.play('menu-warot', PIECES['menu-warot'].mix, 1)
    await wait(1)
    expect(playing()).toEqual(['menu-warot'])
  })

  it('plays a file once by itself, and joins in where it would be when that took a while to load', async () => {
    const { player, sources, playing } = start()
    player.play('table-warot', PIECES['table-warot'].mix, 1)
    await wait(6)
    const end = player.once('victory')
    await wait(2)
    expect(playing()).toEqual(['victory'])
    expect(sources.at(-1)).toMatchObject({ part: 'victory', loop: false })
    expect(sources.at(-1)!.from).toBeCloseTo(LOAD / 1000)
    end(1)
    await wait(2)
    expect(playing()).toEqual([])
  })
  it('does not begin with a file that nobody wants any more', async () => {
    const { player, playing } = start()
    player.once('victory')(0.2)
    await wait(2)
    expect(playing()).toEqual([])
  })
})
