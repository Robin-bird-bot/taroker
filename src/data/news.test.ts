import { expect, it } from 'vitest'
import { UPDATES, VERSION } from '.'

const number = (version: string) => version.split(' ')[1].split('.').map(Number)

it('the change log has the newest version on top, and every one is counted on from the one before it', () => {
  const all = UPDATES.flatMap(({ version, minor }) => [...minor.map((each) => each.version), version])
  expect(VERSION).toBe(all[0])
  for (const version of all) expect(version).toMatch(/^[AB] \d+\.\d+$/)
  for (const [i, version] of all.slice(0, -1).entries()) {
    const [[major, minor], [before, last]] = [number(version), number(all[i + 1])]
    expect(major === before ? minor - last : minor === 0 ? major - before : NaN, version).toBe(1)
  }
})
it('only large updates have a name, and there is always something to read', () => {
  for (const { name, version, date, sections, minor } of UPDATES) {
    expect([name, date].every(Boolean)).toBe(true)
    expect(number(version)[1]).toBe(0)
    for (const each of [{ sections }, ...minor]) for (const { title, lines } of each.sections) expect([title !== '', lines.length > 0, lines.every((line) => line.trim() !== '' && !line.endsWith('.'))], title).toEqual([true, true, true])
  }
})
