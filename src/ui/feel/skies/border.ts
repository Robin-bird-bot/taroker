import { clamp, newCanvas, noise, type Pen } from './pen'

/*
 * The borders of the rare Constellations, square for square. Rising, Ascended, the Planets and the Aurora are Wyatt's
 * patterns. The border goes round the table and round the card, at any size.
 */

/** 1 gold line, 2 toothed wall, 3 twisted rope, 4 glitch, 5 waves of light, 7 panels of a station, 8 corona, 9 phases of the moon, 10 dots and stars. */
export type Border = 1 | 2 | 3 | 4 | 5 | 7 | 8 | 9 | 10
type Ink = Record<string, string>
/** x, y, the letter of its colour, and how far round the border it is: 0 to 1, clockwise from the middle of the top. */
type Square = [x: number, y: number, ink: string, along: number]

const CORNERS: Record<Border, string[]> = {
  1: ['....s....', '....s....', '....a....', '...aba...', 'ssabbbass', '...aba...', '....a....', '....s....', '....s....'],
  2: ['.....a.....', '....aba....', '...abcba...', '..abcscba..', '.abcsssaba.', 'abcssssscba', '.abasssaba.', '..abcscba..', '...abcba...', '....aba....', '.....a.....'],
  3: ['...........', '....bbb....', '...baaab..s', '..baasaabss', '..baaaaass.', '..baaassb..', '.sssssaab..', 'sss.aaab...', 's...bbb....', '...........', '...........'],
  4: ['aaa.b...', 'a.....cc', 'a.bb....', '..b..i..', 'b...ii..', '.....i.a', 'cc......', '.b..a.a.'],
  5: ['....a....', '....a....', '...aqa...', '..aqsqa..', 'aaqsssqaa', '..aqsqa..', '...aqa...', '....a....', '....a....'],
  7: ['iiiiiiiii', 'iaaaaaaai', 'iacccccai', 'iacsssdai', 'iacsssdai', 'iacsssdai', 'iacdddcai', 'iaaaaaaai', 'iiiiiiiii'],
  8: ['...ccc...', '.cbaaabc.', '.bammmab.', 'cammmmmac', 'cammmmsac', 'cammmmmac', '.bammmab.', '.cbaaabc.', '...ccc...'],
  9: ['..aaaaa..', '.aasaaaa.', 'aasaaabaa', 'aaaaabbaa', 'aaaaaaaaa', 'aabaaaaaa', 'aabbaaaba', '.aaaaaaa.', '..aaaaa..'],
  10: ['...a...', '...a...', '..aba..', 'aabsbaa', '..aba..', '...a...', '...a...'],
}
/** How far in from each corner the sides begin. */
const CORNER_SIZE: Record<Border, number> = { 1: 9, 2: 11, 3: 12, 4: 8, 5: 9, 7: 9, 8: 9, 9: 9, 10: 7 }
/** The ones that move: how many pictures there are and how many of them pass in a second. */
const MOVES: Partial<Record<Border, [pictures: number, perSecond: number]>> = { 3: [12, 5], 5: [30, 9], 7: [8, 2.4], 8: [6, 7], 9: [1, 1], 10: [4, 0.8] }

function inkOf(border: Border, hue: number, saturation: number): Ink {
  const color = (light: number, k = 1, turn = 0) => `hsl(${hue + turn} ${saturation * k}% ${light}%)`
  switch (border) {
    case 1: return { a: '#ffd362', b: '#d1902c', i: '#8a5a22', s: '#fff6d0' }
    case 2: return { a: '#ffffff', b: `hsl(${hue} 90% 80%)`, c: `hsl(${hue} 85% 62%)`, i: `hsl(${hue} 75% 50%)`, s: '#ffffff' }
    case 3: return { a: color(74), b: color(48, 0.9), i: color(30, 0.74), s: color(88, 1, 14) }
    case 4: return { a: `hsl(${hue} 75% 74%)`, b: `hsl(${hue} 80% 42%)`, c: '#ff4f9a', i: `hsl(${hue} 70% 28%)`, s: '#ffffff' }
    case 5: return { a: '#a6ffcf', b: '#35e07c', c: '#1c9c62', p: '#d9a6ff', q: '#9a4fe0', r: '#5b2fa8', s: '#ffffff' }
    case 7: return { a: '#9fb0c8', b: '#2f4f8a', c: '#5f7090', d: '#46546e', i: '#1c2438', s: '#dfe8f4', l: '#ff3a4a', m: '#7a1c2a', q: '#4f7ac0' }
    case 8: return { a: '#fff0b8', b: '#ffb42e', c: '#b8641a', m: '#050308', s: '#fff', i: '#5a3010' }
    case 9: return { a: '#f0f2f8', b: '#a8b0c4', c: '#3a4056', i: '#6a7288', s: '#fff' }
    case 10: return { a: '#c8d0e4', b: '#7a84a0', s: '#fff', i: '#3a4258' }
  }
}

/** Puts one square of a side: how far along it, how far in from the edge, and its colour. */
type Put = (along: number, inward: number, ink: string) => void
/** Draws the pattern of one side of this length. `side` counts clockwise from the top. */
type Pattern = (length: number, put: Put, side: number, turn: number) => void

/** Two strands of light that wave round each other, and always travel the same way round. */
const waves: Pattern = (length, put, _side, turn) => {
  for (const isTop of [false, true]) {
    for (const [inks, way] of [['pqr', -1], ['abc', 1]] as const) {
      const height = (i: number) => 1.9 + 2.1 * way * Math.sin(((i - turn) * 6.2832) / 30)
      for (let i = 0; i < length; i++) {
        const from = Math.round(Math.min(height(i), height(i + 1)))
        const to = Math.max(from, Math.round(Math.max(height(i), height(i + 1))) - 1)
        if (isTop) for (let d = from; d <= to; d++) put(i, clamp(d, 0, 4), inks[clamp(Math.round(1 + 1.3 * Math.sin(i * 0.11 + way)), 0, 2)])
        else put(i, clamp(to, 0, 4) + 1, inks[2])
      }
    }
  }
}
/** Panels, and between them lights that blink. */
const panels: Pattern = (length, put, side, turn) => {
  for (let i = 0; i < length; i++) {
    const place = i % 26
    if (place < 20) {
      put(i, 0, 'a')
      put(i, 5, 'c')
      for (let d = 1; d < 5; d++) put(i, d, place % 5 === 0 ? 'c' : d === 3 ? 'i' : place % 5 === 2 && d === 1 ? 'q' : 'b')
      continue
    }
    ;['c', 'a', 'd', 'i'].forEach((ink, d) => put(i, d + 1, ink))
    if (place !== 23) continue
    const isOn = (Math.trunc(i / 26) * 3 + side * 2 + turn) % 8 < 2
    put(i, 2, isOn ? 'l' : 'm')
    if (isOn) for (const [x, d] of [[-1, 2], [1, 2], [0, 1], [0, 3]]) put(i + x, d, 'm')
  }
}
/** Fire on both sides of a black line. */
const corona: Pattern = (length, put, side, turn) => {
  for (let i = 0; i < length; i++) {
    const tall = Math.round(1 + 4 * noise(i * 2.6 + side * 60, turn * 9 + side * 7) ** 2)
    ;['a', 'm', 'm', 'a'].forEach((ink, d) => put(i, d + 2, ink))
    for (let d = 1; d <= Math.min(2, tall); d++) {
      put(i, 2 - d, d === 1 ? 'b' : 'c')
      if (noise(i * 7 + 90, turn * 13 + 3) > 0.35) put(i, 5 + d, d === 1 ? 'b' : 'c')
    }
  }
}
/** Every shape the moon can have, on a string. */
const phases: Pattern = (length, put, side) => {
  for (let i = 0; i < length; i++) put(i, 3, i % 2 ? 'i' : 'b')
  const moons = Math.max(1, Math.round(length / 15))
  for (let j = 0; j < moons; j++) {
    const middle = Math.round((length / moons) * (j + 0.5))
    const phase = ((j + side * 2) % 8) / 8
    for (let a = -3; a <= 3; a++) {
      for (let b = -3; b <= 3; b++) {
        if (a * a + b * b > 11) continue
        const shadow = Math.cos(phase * 6.283) * Math.sqrt(Math.max(0, 10.5 - b * b))
        const isLit = phase < 0.5 ? a > shadow : a < -shadow
        put(middle + a, 3 + b, isLit ? (a * a + b * b > 7 ? 'b' : 'a') : 'c')
      }
    }
  }
}
/** Hardly anything: dots, and here and there a star. */
const dots: Pattern = (length, put, side, turn) => {
  for (let i = 0; i < length; i += 4) put(i, 1, 'b')
  const stars = Math.max(2, Math.round(length / 44))
  for (let j = 0; j < stars; j++) {
    const middle = Math.round((length / stars) * (j + 0.5))
    put(middle, 1, 's')
    for (const [x, d] of [[-1, 1], [1, 1], [0, 0], [0, 2]]) put(middle + x, d, 'a')
    if ((j + side + turn) % 4 === 0) for (const [x, d] of [[-2, 1], [2, 1], [0, 3]]) put(middle + x, d, 'b')
  }
}
const ROUND: Partial<Record<Border, Pattern>> = { 5: waves, 7: panels, 8: corona, 9: phases, 10: dots }

/** Across the gold line, the wall or the rope at one place: how far in, and which colour. */
function strip(border: 1 | 2 | 3, i: number): [number, string][] {
  if (border === 1) return i % 3 ? [[0, 'a']] : [[0, 'a'], [1, 'b']]
  if (border === 2) return [...'abc'.slice(0, [2, 3, 2, 1][(i + 1) % 4])].map((ink, d) => [d, ink])
  const [over, under] = Math.trunc((i + 2) / 6) % 2 ? ['a', 'b'] : ['b', 'a']
  return ([[[0, over]], [[1, over]], [[0, under], [2, over]], [[0, under], [2, over]], [[1, under]], [[0, over]]] as [number, string][][])[(i + 2) % 6]
}

/** Every square of the border. `turn` is which picture of a moving one, `seed` breaks the glitch in another way, `inset` is how far in it lies. */
function squaresOf(border: Border, wide: number, high: number, turn: number, seed: number, inset: number): Square[] {
  const corner = CORNER_SIZE[border]
  const squares = new Map<number, Square>()
  const along = (x: number, y: number) => {
    const [down, up, left, right] = [y, high - 1 - y, x, wide - 1 - x]
    const nearest = Math.min(down, up, left, right)
    const way = nearest === down ? x - wide / 2 : nearest === right ? wide / 2 + y : nearest === up ? wide / 2 + high + right : wide * 1.5 + high + up
    return (way / (2 * (wide + high)) + 1) % 1
  }
  const put = (x: number, y: number, ink: string) => {
    if (x >= 0 && y >= 0 && x < wide && y < high) squares.set(y * wide + x, [x, y, ink, along(x, y)])
  }

  const pattern = ROUND[border]
  if (pattern) {
    const sides: Put[] = [
      (i, d, ink) => put(i, inset + d, ink), (i, d, ink) => put(wide - 1 - inset - d, i, ink),
      (i, d, ink) => put(wide - 1 - i, high - 1 - inset - d, ink), (i, d, ink) => put(inset + d, high - 1 - i, ink),
    ]
    sides.forEach((at, side) => {
      const length = (side % 2 ? high : wide) - 2 * corner
      pattern(length, (i, d, ink) => i >= 0 && i < length && d >= 0 && at(corner + i, d, ink), side, turn)
    })
  } else {
    let grain = seed * 7919
    const random = () => (grain = (grain * 16807) % 2147483647) / 2147483647
    const drawSide = (length: number, at: Put) => {
      const middle = (length - 1) >> 1
      let [off, left, isBroken] = [0, 0, false]
      for (let i = corner; i < length - corner; i++) {
        if (border !== 4) {
          for (const [d, ink] of strip(border as 1 | 2 | 3, border === 3 ? i + turn : Math.abs(i - middle))) at(i, d, ink)
          continue
        }
        // The glitch: pieces of a line that jump out of place, some with a gap behind them.
        if (left <= 0) {
          left = Math.trunc(6 + random() * 22)
          off = [0, 0, 0, 0, 1, 2, -1][Math.trunc(random() * 7)]
          isBroken = random() < 0.3
        }
        left--
        if (left < 2 && isBroken) continue
        at(i, 1 + off, 'a')
        if (off) at(i, 1, i % 2 ? 'b' : 'i')
        if (left === 3 && off) [1, 2].forEach((d) => at(i, 1 + off + d, 'c'))
        else if (i % 4 === 0 && !off) at(i, 2, 'b')
      }
    }
    drawSide(high, (i, d, ink) => put(inset + d, i, ink))
    drawSide(high, (i, d, ink) => put(wide - 1 - inset - d, i, ink))
    drawSide(wide, (i, d, ink) => put(i, inset + d, ink))
    drawSide(wide, (i, d, ink) => put(i, high - 1 - inset - d, ink))
    // A thin second line inside it.
    const inner = inset + (border === 1 ? 4 : 5)
    const from = corner + (border === 1 ? 0 : 1)
    const isDrawn = (i: number) => (border === 3 ? i % 2 === 0 : border === 4 ? i % 11 < 8 : true)
    for (let i = from; i < wide - from; i++) if (isDrawn(i)) [inner, high - 1 - inner].forEach((y) => put(i, y, 'i'))
    for (let i = from; i < high - from; i++) if (isDrawn(i)) [inner, wide - 1 - inner].forEach((x) => put(x, i, 'i'))
  }
  const edge = inset - (border < 4 || border === 5 ? 1 : 0)
  CORNERS[border].forEach((row, y) => [...row].forEach((ink, x) => {
    if (ink === '.') return
    for (const right of [false, true]) for (const bottom of [false, true]) put(right ? wide - 1 - edge - x : edge + x, bottom ? high - 1 - edge - y : edge + y, ink)
  }))
  return [...squares.values()]
}

/** Squares with a dark rim, so that they stand out from any picture. */
function paint(squares: Square[], wide: number, high: number, ink: Ink): HTMLCanvasElement {
  const canvas = newCanvas(wide, high)
  const pen = canvas.getContext('2d')!
  pen.fillStyle = 'rgb(4 3 10 / 62%)'
  for (const [x, y] of squares) pen.fillRect(x - 1, y - 1, 3, 3)
  for (const [x, y, letter] of squares) {
    pen.fillStyle = ink[letter]
    pen.fillRect(x, y, 1, 1)
  }
  return canvas
}

export interface BorderLook {
  border: Border
  hue: number
  saturation: number
}
/** The pictures of a border, each painted when it is first needed. */
function picturesOf({ border, hue, saturation }: BorderLook, wide: number, high: number, inset: number) {
  const ink = inkOf(border, hue, saturation)
  const pictures = new Map<number, HTMLCanvasElement>()
  return (turn: number, seed = 11) => {
    const key = turn * 100 + seed
    if (!pictures.has(key)) pictures.set(key, paint(squaresOf(border, wide, high, turn, seed, inset), wide, high, ink))
    return pictures.get(key)!
  }
}

/** Draws the border at a moment. `drawn` is how much of it is there yet: it grows from the middle of the top round both sides. */
export type DrawBorder = (pen: Pen, time: number, drawn: number) => void
/** How long the light that runs along the border is, and how fast it goes round. */
const [TAIL, ROUND_PER_SECOND] = [0.075, 0.055]
/** Other ways for the glitch to be broken. */
const BREAKS = [23, 37, 58]

export function tableBorder(look: BorderLook, wide: number, high: number): DrawBorder {
  const { border, hue } = look
  const pictureAt = picturesOf(look, wide, high, 2)
  const lit = squaresOf(border, wide, high, 0, 11, 2).filter(([, , ink]) => ink !== 'i').sort((a, b) => a[3] - b[3])
  const moves = MOVES[border]

  const runLight = (pen: Pen, time: number) => {
    // The rope turns, and its light runs against it.
    const [lights, way] = border === 3 ? [3, -1] : [2, 1]
    const length = Math.trunc(lit.length * TAIL)
    for (let j = 0; j < lights; j++) {
      const head = (((time * ROUND_PER_SECOND * way + j / lights) % 1) + 1) % 1
      const at = Math.max(0, lit.findIndex(([, , , along]) => along >= head))
      for (let i = 0; i < length; i++) {
        const [x, y] = lit[(at - way * i + lit.length * 2) % lit.length]
        const left = 1 - i / length
        pen.globalAlpha = left > 0.93 ? 1 : Math.round(left * left * 6) / 7
        pen.fillStyle = left > 0.8 ? '#fff' : `hsl(${hue} 100% 82%)`
        pen.fillRect(x, y, 1, 1)
      }
    }
    pen.globalAlpha = 1
  }

  const glitch = (pen: Pen, time: number) => {
    const roll = ((Math.trunc(time * 7) * 2654435761) >>> 0) % 100
    if (roll >= 9) return pen.drawImage(pictureAt(0), 0, 0)
    pen.drawImage(pictureAt(0, BREAKS[roll % 3]), 0, 0)
    for (let i = 0; i < 4; i++) {
      const tall = 8 + ((roll * 7 + i * 41) % 34)
      const y = (roll * 29 + i * 97) % Math.max(1, high - tall)
      pen.clearRect(0, y, wide, tall)
      pen.drawImage(pictureAt(0), 0, y, wide, tall, (roll + i) % 2 ? 3 : -3, y, wide, tall)
    }
  }

  return (pen, time, drawn) => {
    pen.clearRect(0, 0, wide, high)
    if (drawn < 1) {
      // As far as both ends have come: along the top, down the sides, along the bottom.
      const way = drawn * (wide + high)
      const [top, down, bottom] = [Math.min(way, wide / 2), clamp(way - wide / 2, 0, high), clamp(way - wide / 2 - high, 0, wide / 2)]
      pen.save()
      pen.beginPath()
      pen.rect(wide / 2 - top, 0, top * 2, 16)
      pen.rect(0, 16, 16, down)
      pen.rect(wide - 16, 16, 16, down)
      pen.rect(0, high - 16, bottom, 16)
      pen.rect(wide - bottom, high - 16, bottom, 16)
      pen.clip()
      pen.drawImage(pictureAt(0), 0, 0)
      pen.restore()
      pen.fillStyle = '#fff'
      for (const [x, y, , along] of lit) {
        const from = Math.min(along, 1 - along) * 2
        if (from <= drawn && from > drawn - 0.06) pen.fillRect(x, y, 1, 1)
      }
      return
    }
    if (border === 4) glitch(pen, time)
    else pen.drawImage(pictureAt(moves ? Math.trunc(time * moves[1]) % moves[0] : 0), 0, 0)
    if (border <= 4) runLight(pen, time)
  }
}
/** Whether anything about this border still moves once it is drawn. The gold line of Rising lies still. */
export const isMovingBorder = (border: Border) => border !== 1

/** The border of a card, which only shows its pictures: the light that runs along a card is drawn by the card. */
export function cardBorder(look: BorderLook, wide: number, high: number) {
  const pictureAt = picturesOf(look, wide, high, 3)
  const [pictures, perSecond] = MOVES[look.border] ?? [1, 1]
  return (time: number) => pictureAt(Math.trunc(time * perSecond) % pictures)
}
