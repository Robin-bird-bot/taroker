import { expect, test } from 'vitest'
import { kindsAfter, type Kinds } from './keys'

const [both, playing, special, none]: Kinds[] = [{ playing: true, special: true }, { playing: true, special: false }, { playing: false, special: true }, { playing: false, special: false }]

test('A and the left arrow switch the playing cards, D and the right arrow the others', () => {
  for (const key of ['a', 'A', 'ArrowLeft']) {
    expect(kindsAfter(key, both)).toEqual(special)
    expect(kindsAfter(key, special)).toEqual(both)
  }
  for (const key of ['d', 'D', 'ArrowRight']) {
    expect(kindsAfter(key, both)).toEqual(playing)
    expect(kindsAfter(key, playing)).toEqual(both)
  }
})

test('the space bar goes round: only playing cards, only the others, both', () => {
  expect(kindsAfter(' ', both)).toEqual(playing)
  expect(kindsAfter(' ', playing)).toEqual(special)
  expect(kindsAfter(' ', special)).toEqual(both)
  expect(kindsAfter(' ', none)).toEqual(both)
})

test('other keys do nothing', () => {
  for (const key of ['Enter', 'Escape', 'w', 'ArrowUp', 'Shift']) expect(kindsAfter(key, both)).toBeNull()
})
