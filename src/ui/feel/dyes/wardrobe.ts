import { rgbOf } from '../texture'
import { lookOf, type Dye } from './dyes'
import { eyeStrip } from './eyes'
import { TALL, WIDE } from './films'
import { TILE } from './patterns'

/*
 * What moves in a special colour is shown by the browser itself: dyes.css says how, and here are the pictures for it. Each is
 * painted once, when somebody first needs it, and then there is a rule with its address for everybody who wears it.
 */

let sheet: CSSStyleSheet | null = null
function addRule(text: string) {
  if (!sheet) {
    const style = document.createElement('style')
    document.head.append(style)
    sheet = style.sheet!
  }
  sheet.insertRule(text, sheet.cssRules.length)
}

/** Larger pictures are painted one after the other, in small pieces, so that nothing on the screen stands still for them. */
const waiting: (() => Promise<void>)[] = []
let isPainting = false
/** How long it works before it lets others go first, in milliseconds. */
const PIECE = 7
let since = 0
async function breathe() {
  if (performance.now() - since < PIECE) return
  await new Promise((done) => setTimeout(done, 4))
  since = performance.now()
}
async function paintAll() {
  if (isPainting) return
  isPainting = true
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    await breathe()
    await next()
  }
  isPainting = false
}
const addressOf = (canvas: HTMLCanvasElement) => new Promise<string>((done) => canvas.toBlob((blob) => done(blob ? URL.createObjectURL(blob) : canvas.toDataURL())))
const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height })

/** The pattern of a dye, either as a name is filled with it or as it lies over a character. */
function tileOf(dye: Dye, use: 'name' | 'coat'): string {
  const { tones, pattern, from, isEven, cover } = lookOf(dye)
  const shown = (use === 'coat' ? tones : tones.slice(from ?? (isEven ? 0 : 2))).map(rgbOf)
  const canvas = canvasOf(TILE.wide, TILE.tall)
  const pen = canvas.getContext('2d')!
  const picture = pen.createImageData(TILE.wide, TILE.tall)
  for (let y = 0, i = 0; y < TILE.tall; y++) {
    for (let x = 0; x < TILE.wide; x++, i += 4) {
      const value = pattern(x, y)
      const bright = use === 'coat' || isEven ? value : Math.min(1, 0.15 + value * 0.95)
      picture.data.set([...shown[Math.floor(Math.max(0, Math.min(shown.length - 1.001, bright * (shown.length - 1))))], use === 'coat' ? Math.round((cover?.(value) ?? 1) * 255) : 255], i)
    }
  }
  pen.putImageData(picture, 0, 0)
  return canvas.toDataURL()
}

const known = new Set<string>()
const isNew = (name: string) => {
  if (typeof document === 'undefined' || known.has(name)) return false
  known.add(name)
  return true
}

/** For a name and a frame in this colour. Gives back its class. */
export function dyeClass(dye: Dye): string {
  const name = `dye-${dye}`
  if (isNew(name)) {
    const { way, seconds } = lookOf(dye)
    addRule(`.${name} { --tile: url(${tileOf(dye, 'name')}); --way: dye-${way}; --time: ${seconds}s }`)
  }
  return name
}

/** For what moves over a character in this colour. */
export function coatClass(dye: Dye): string {
  const name = `coat-${dye}`
  if (!isNew(name)) return name
  const { film, blend, seconds } = lookOf(dye)
  addRule(`.${name} { --blend: ${blend}; --time: ${seconds}s }`)
  if (!film) {
    addRule(`.${name} { --film: url(${tileOf(dye, 'coat')}); --film-size: 50% 50%; --film-way: coat-across; --beat: steps(${TILE.wide}) }`)
    return name
  }
  const { frames, at, draw } = film
  addRule(`.${name} { --film-size: 100% ${frames * 100}%; --film-way: coat-film; --beat: steps(${frames}, jump-none); --x: ${at[0]}; --y: ${at[1]} }`)
  waiting.push(async () => {
    const canvas = canvasOf(WIDE, TALL * frames)
    const pen = canvas.getContext('2d')!
    for (let i = 0; i < frames; i++) {
      pen.save()
      pen.beginPath()
      pen.rect(0, TALL * i, WIDE, TALL)
      pen.clip()
      pen.translate(0, TALL * i)
      draw(pen, i / frames, i)
      pen.restore()
      await breathe()
    }
    addRule(`.${name} { --film: url(${await addressOf(canvas)}) }`)
  })
  void paintAll()
  return name
}

/** For the eyes of this character, on one layer of the portrait or on the square picture. */
export function eyesClass(dye: Dye, character: number, layer: number | 'square'): string {
  const name = `eyes-${dye}-${character}-${layer}`
  if (!isNew(name)) return name
  waiting.push(async () => {
    const strip = eyeStrip(dye, character, layer)
    if (strip) addRule(`.${name} { --eyes: url(${await addressOf(strip)}) }`)
  })
  void paintAll()
  return name
}
