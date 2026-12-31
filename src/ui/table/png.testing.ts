import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

/** Reads a picture point by point, for tests: its size, and red, green, blue and how solid it is for every point. */
export function readPng(file: string): { wide: number; tall: number; points: Uint8Array } {
  const from = readFileSync(file)
  let wide = 0, tall = 0, kind = 0
  let palette = Buffer.alloc(0), clear = Buffer.alloc(0)
  const packed: Buffer[] = []
  for (let at = 8; at < from.length; ) {
    const size = from.readUInt32BE(at)
    const name = from.toString('latin1', at + 4, at + 8)
    const data = from.subarray(at + 8, at + 8 + size)
    if (name === 'IHDR') {
      ;[wide, tall, kind] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]]
      if (data[8] !== 8 || data[12] !== 0) throw new Error(`${file} is a kind of picture this cannot read`)
    } else if (name === 'PLTE') palette = data
    else if (name === 'tRNS') clear = data
    else if (name === 'IDAT') packed.push(data)
    at += size + 12
  }
  const each = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind]!
  const raw = inflateSync(Buffer.concat(packed))
  const line = wide * each
  const bytes = new Uint8Array(line * tall)
  for (let y = 0; y < tall; y++) {
    const filter = raw[y * (line + 1)]
    for (let x = 0; x < line; x++) {
      const left = x >= each ? bytes[y * line + x - each] : 0
      const up = y ? bytes[(y - 1) * line + x] : 0
      const corner = y && x >= each ? bytes[(y - 1) * line + x - each] : 0
      const guess = left + up - corner
      const [a, b, c] = [left, up, corner].map((value) => Math.abs(guess - value))
      const nearest = a <= b && a <= c ? left : b <= c ? up : corner
      bytes[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, left, up, (left + up) >> 1, nearest][filter]
    }
  }
  const points = new Uint8Array(wide * tall * 4)
  for (let i = 0; i < wide * tall; i++) {
    const [r, g = r, b = r, solid = 255] = bytes.subarray(i * each, (i + 1) * each)
    if (kind === 3) points.set([...palette.subarray(r * 3, r * 3 + 3), clear[r] ?? 255], i * 4)
    else if (kind === 4) points.set([r, r, r, g], i * 4)
    else if (kind === 0) points.set([r, r, r, 255], i * 4)
    else points.set([r, g, b, solid], i * 4)
  }
  return { wide, tall, points }
}
/** A piece of it. What cannot be seen is empty, whatever colour it has. */
export function cut({ wide, points }: ReturnType<typeof readPng>, left: number, top: number, width: number, height: number): Uint8Array {
  const piece = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) piece.set(points.subarray(((top + y) * wide + left) * 4, ((top + y) * wide + left + width) * 4), y * width * 4)
  for (let i = 0; i < piece.length; i += 4) if (piece[i + 3] === 0) piece.fill(0, i, i + 4)
  return piece
}
