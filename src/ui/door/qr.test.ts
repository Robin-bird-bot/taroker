import { expect, it } from 'vitest'
import { qrCode } from './qr'

/** This one was read with the camera software of a Mac, as were codes of all the other sizes. */
const READ = [
  'XXXXXXX....X.XXX..XXXXXXX',
  'X.....X..XXXXXXXX.X.....X',
  'X.XXX.X.XXXXXX.X..X.XXX.X',
  'X.XXX.X.X...X.XX..X.XXX.X',
  'X.XXX.X.X......XX.X.XXX.X',
  'X.....X.XX..X.....X.....X',
  'XXXXXXX.X.X.X.X.X.XXXXXXX',
  '........XXX...X.X........',
  'X.XXXXX..X..X.....XXXXX..',
  '.XXX.....XXX.XXX..XX...XX',
  'X...XXX.X.X..XXX..X.XX.XX',
  '..X....X.XX..X..X..XX...X',
  '..XXX.X.X...X.XX..X.X..XX',
  'X..XXX..X.X....XX....X.XX',
  'X.XXXXX..XXXX..X.X.X.X.XX',
  'X..X.X..X..X..XXXX...X..X',
  'X.X.X.XX...X...XXXXXX.X..',
  '........XX..XXXXX...XXX.X',
  'XXXXXXX..X...XXXX.X.XXXXX',
  'X.....X.X...XX..X...XX.X.',
  'X.XXX.X.XXX.X.XXXXXXXXXX.',
  'X.XXX.X.X.X.....XXX...X.X',
  'X.XXX.X.XXXXX..X..XX..X.X',
  'X.....X....X..XX..XXXX..X',
  'XXXXXXX.XXXX.......XXXXXX',
]
const drawn = (text: string) => qrCode(text).map((row) => row.map((on) => (on ? 'X' : '.')).join(''))

it('makes a QR code that has been read by a real reader', () => expect(drawn('HTTP://A.B/BCDF')).toEqual(READ))
it('is as large as the text needs, and refuses one that is far too long', () => {
  expect([10, 26, 40, 60, 80, 100].map((length) => qrCode('x'.repeat(length)).length)).toEqual([21, 25, 29, 33, 37, 41])
  expect(() => qrCode('x'.repeat(200))).toThrow()
})
