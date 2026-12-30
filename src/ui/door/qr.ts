/*
 * A QR code for a short text, such as the address of a room. As much of the standard (ISO 18004) as that takes: plain
 * bytes, medium error correction, and sizes 1 to 6, which is up to 106 letters.
 */

/** For each size: how many codewords there are, how many of each block repair mistakes, and how many blocks. */
const SIZES = [
  { all: 26, repair: 10, blocks: 1 },
  { all: 44, repair: 16, blocks: 1 },
  { all: 70, repair: 26, blocks: 1 },
  { all: 100, repair: 18, blocks: 2 },
  { all: 134, repair: 24, blocks: 2 },
  { all: 172, repair: 16, blocks: 4 },
]

/** Powers of 2 in the numbers that the repair codewords are calculated in, and back. */
const POWERS: number[] = []
const LOGS: number[] = []
for (let i = 0, value = 1; i < 255; i++) {
  POWERS[i] = value
  LOGS[value] = i
  value = value & 128 ? (value << 1) ^ 0x11d : value << 1
}
const times = (a: number, b: number) => (a && b ? POWERS[(LOGS[a] + LOGS[b]) % 255] : 0)

function repairFor(data: number[], count: number): number[] {
  let divisor = [1]
  for (let i = 0; i < count; i++) divisor = [...divisor, 0].map((value, at) => value ^ (at > 0 ? times(divisor[at - 1], POWERS[i]) : 0))
  const rest = [...data, ...Array<number>(count).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const first = rest[i]
    divisor.forEach((value, at) => (rest[i + at] ^= times(value, first)))
  }
  return rest.slice(data.length)
}

/** The codewords of a text, those of all blocks in turn. */
function codewords(text: string, size: number): number[] {
  const { all, repair, blocks } = SIZES[size - 1]
  const room = all - repair * blocks
  const bytes = [...new TextEncoder().encode(text)]
  const bits = [4, 4, bytes.length, 8, ...bytes.flatMap((byte) => [byte, 8])]
  let line = ''
  for (let i = 0; i < bits.length; i += 2) line += bits[i].toString(2).padStart(bits[i + 1], '0')
  line += '0'.repeat(Math.min(4, room * 8 - line.length))
  line = line.padEnd(Math.ceil(line.length / 8) * 8, '0')
  const data = line.match(/.{8}/g)!.map((byte) => parseInt(byte, 2))
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec)
  const each = room / blocks
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * each, (i + 1) * each))
  const repairs = parts.map((part) => repairFor(part, repair))
  return [
    ...Array.from({ length: each }, (_, i) => parts.map((part) => part[i])).flat(),
    ...Array.from({ length: repair }, (_, i) => repairs.map((part) => part[i])).flat(),
  ]
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

/** How hard a pattern is to read. The mask with the lowest number is used. */
function trouble(rows: boolean[][]): number {
  const width = rows.length
  const lines = [...rows, ...rows.map((_, x) => rows.map((row) => row[x]))].map((line) => line.map((on) => (on ? '1' : '0')).join(''))
  let sum = 0
  for (const line of lines) {
    for (const [run] of line.matchAll(/0{5,}|1{5,}/g)) sum += run.length - 2
    for (const finder of ['10111010000', '00001011101']) for (let at = line.indexOf(finder); at >= 0; at = line.indexOf(finder, at + 1)) sum += 40
  }
  let dark = 0
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      if (rows[y][x]) dark++
      if (x > 0 && y > 0 && rows[y][x] === rows[y - 1][x] && rows[y][x] === rows[y][x - 1] && rows[y][x] === rows[y - 1][x - 1]) sum += 3
    }
  }
  return sum + Math.floor(Math.abs((dark * 100) / width ** 2 - 50) / 5) * 10
}

/** The rows of the code, from the top. True is dark. */
export function qrCode(text: string): boolean[][] {
  const length = new TextEncoder().encode(text).length
  const size = SIZES.findIndex(({ all, repair, blocks }) => length + 2 <= all - repair * blocks) + 1
  if (size === 0) throw new Error('Too long for a QR code')
  const width = 17 + size * 4
  const rows = Array.from({ length: width }, () => Array<boolean>(width).fill(false))
  /** Everything that is not data. */
  const fixed = Array.from({ length: width }, () => Array<boolean>(width).fill(false))
  const put = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= width || y >= width) return
    rows[y][x] = on
    fixed[y][x] = true
  }
  for (let i = 0; i < width; i++) {
    put(6, i, i % 2 === 0)
    put(i, 6, i % 2 === 0)
  }
  /** Squares inside squares, around a middle. */
  const target = (middleX: number, middleY: number, reach: number, light: number[]) => {
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) put(middleX + x, middleY + y, !light.includes(Math.max(Math.abs(x), Math.abs(y))))
  }
  for (const [x, y] of [[3, 3], [width - 4, 3], [3, width - 4]]) target(x, y, 4, [2, 4])
  if (size > 1) target(width - 7, width - 7, 2, [1])
  const format = (mask: number) => {
    // Medium error correction is 00, so only the mask is in it.
    let rest = mask << 10
    for (let i = 14; i >= 10; i--) if (rest & (1 << i)) rest ^= 0x537 << (i - 10)
    const bits = ((mask << 10) | rest) ^ 0x5412
    const on = (i: number) => ((bits >> i) & 1) === 1
    for (let i = 0; i < 15; i++) {
      // Once around the corner at the top left, and once more along the other two.
      if (i < 8) put(8, i < 6 ? i : i + 1, on(i))
      else put(i === 8 ? 7 : 14 - i, 8, on(i))
      if (i < 8) put(width - 1 - i, 8, on(i))
      else put(8, width - 15 + i, on(i))
    }
    put(8, width - 8, true)
  }
  format(0)

  const bits = codewords(text, size).flatMap((word) => Array.from({ length: 8 }, (_, i) => ((word >> (7 - i)) & 1) === 1))
  let at = 0
  // Two columns at a time from the right, up and down in turn.
  for (let right = width - 1; right > 0; right -= 2) {
    if (right === 6) right--
    for (let i = 0; i < width; i++) {
      const y = ((right + 1) & 2) === 0 ? width - 1 - i : i
      for (const x of [right, right - 1]) if (!fixed[y][x]) rows[y][x] = bits[at++] ?? false
    }
  }

  const tries = MASKS.map((isTurned, mask) => {
    format(mask)
    const pattern = rows.map((row, y) => row.map((on, x) => (fixed[y][x] ? on : on !== isTurned(x, y))))
    return { pattern, trouble: trouble(pattern) }
  })
  return tries.reduce((best, each) => (each.trouble < best.trouble ? each : best)).pattern
}
