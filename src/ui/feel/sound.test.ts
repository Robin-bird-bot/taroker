import { afterEach, describe, expect, it, vi } from 'vitest'
import { updateSettings, DEFAULTS } from '../settings'
import { later } from './run'
import { asked, inSecret, quietly, secret, sound } from './sound'

afterEach(() => vi.restoreAllMocks())

it('never stops the game, whatever goes wrong with a sound', () => {
  const said = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const wrong = () => {
    throw new TypeError('The provided float value is non-finite.')
  }
  expect(quietly(wrong, 'nothing')).toBe('nothing')
  expect(quietly(() => 'played', 'nothing')).toBe('played')
  expect(said).toHaveBeenCalledTimes(1)
})
it('makes every sound through that, also with numbers that make no sense', () => {
  // Some are followed by another one a little later, which is not waited for here.
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const play of Object.values(sound) as ((...how: unknown[]) => unknown)[]) for (const how of [NaN, -1, undefined, null, {}, 'loud']) expect(play(how, how)).toBe(undefined)
  vi.useRealTimers()
})

describe('Private Sounds', () => {
  /** Every sound that is asked for while something is shown, and for a moment after. */
  const heard = async (isOn: boolean, show: () => Promise<unknown>) => {
    updateSettings({ privateSounds: isOn })
    const all: string[] = []
    asked.by = (name, how) => all.push([name, ...how].join(' '))
    await show()
    await new Promise((done) => setTimeout(done, 60))
    asked.by = null
    return all
  }
  const shown = async () => {
    sound.click(1)
    later(40, () => sound.thud(1))
  }
  afterEach(() => updateSettings({ privateSounds: DEFAULTS.privateSounds }))
  it('are off at first, and then everything sounds as it is', async () => {
    expect(DEFAULTS.privateSounds).toBe(false)
    expect(await heard(false, () => inSecret(shown))).toEqual(['click 1', 'thud 1'])
    expect(await heard(false, async () => [1, 4].forEach((gem) => sound.pick(secret(gem, 1))))).toEqual(['pick 1', 'pick 4'])
  })
  it('make no sound for what nobody else is told about, also not a little later, and everything after it is heard again', async () => {
    expect(await heard(true, () => inSecret(shown))).toEqual([])
    expect(await heard(true, async () => (await inSecret(shown), sound.coin()))).toEqual(['coin'])
  })
  it('are heard again when a show breaks off', async () => {
    await heard(true, () => inSecret(() => Promise.reject(new Error('stopped'))).catch(() => {}))
    expect(await heard(true, shown)).toEqual(['click 1', 'thud 1'])
  })
  it('sound the same for a good thing and a bad one', async () => {
    const gem = (worth: number) => heard(true, async () => sound.pick(secret(worth, 1)))
    expect(await gem(4)).toEqual(await gem(1))
  })
})
