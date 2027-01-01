import { afterEach, expect, it, vi } from 'vitest'
import { quietly, sound } from './sound'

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
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const play of Object.values(sound) as ((...how: unknown[]) => unknown)[]) for (const how of [NaN, -1, undefined, null, {}, 'loud']) expect(play(how, how)).toBe(undefined)
})
