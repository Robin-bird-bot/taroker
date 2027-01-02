import { LARGEST_PICTURE } from '../../online/reports'

/*
 * A picture of the game for a report, drawn from the page itself: nobody is asked whether the screen may be recorded, and
 * nothing but the game can be in it. First a copy of the page is made, in a moment, with everything where it is right now. Only
 * when the report is sent does that become a picture: the copy goes into an SVG with its styles, and that onto a canvas.
 */

/** In pixels. */
const WIDEST = 1600
/** What is never in the picture: the window of the report, and whatever is marked as a secret. */
const LEFT_OUT = '.report, script, noscript, link, style'
const SECRET = '[data-secret], input[type=password]'

export interface Shot {
  page: HTMLElement
  width: number
  height: number
  ratio: number
  /** Canvases as they were, and the pictures in the copy that take their places. */
  canvases: { place: HTMLImageElement; pixels: HTMLCanvasElement }[]
}

/** How far every moving thing has got, as plain values. */
function inMotion(): Map<Element, string[]> {
  const moving = new Map<Element, string[]>()
  for (const { effect } of document.getAnimations?.() ?? []) {
    if (!(effect instanceof KeyframeEffect) || !effect.target || effect.pseudoElement) continue
    const what = effect.getKeyframes().flatMap((frame) => Object.keys(frame)).filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
    moving.set(effect.target, [...new Set([...(moving.get(effect.target) ?? []), ...what])])
  }
  return moving
}

/** The page as it is right now. */
export function takeShot(): Shot | null {
  try {
    const page = document.documentElement.cloneNode(true) as HTMLElement
    const real = [...document.documentElement.querySelectorAll<HTMLElement>('*')]
    const copies = [...page.querySelectorAll<HTMLElement>('*')]
    if (real.length !== copies.length) return null
    const moving = inMotion()
    const canvases: Shot['canvases'] = []
    const gone: Element[] = []
    real.forEach((element, i) => {
      const copy = copies[i]
      if (element.matches(LEFT_OUT)) return void gone.push(copy)
      const frozen = moving.get(element)
      if (frozen && copy.style) {
        const now = getComputedStyle(element)
        for (const key of frozen) copy.style.setProperty(key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), now[key as 'opacity'], 'important')
      }
      if (element.matches(SECRET)) {
        copy.textContent = ''
        copy.removeAttribute('value')
      } else if (element instanceof HTMLTextAreaElement) copy.textContent = element.value
      else if (element instanceof HTMLInputElement) {
        copy.setAttribute('value', element.value)
        copy.toggleAttribute('checked', element.checked)
      } else if (element instanceof HTMLCanvasElement && element.width > 0 && element.height > 0) {
        const pixels = document.createElement('canvas')
        Object.assign(pixels, { width: element.width, height: element.height })
        pixels.getContext('2d')!.drawImage(element, 0, 0)
        const place = document.createElement('img')
        for (const { name, value } of copy.attributes) if (name !== 'width' && name !== 'height') place.setAttribute(name, value)
        // A canvas is as large as it says, unless a style says otherwise.
        const { width, height } = getComputedStyle(element)
        Object.assign(place.style, { width, height })
        copy.replaceWith(place)
        canvases.push({ place, pixels })
      } else if (element instanceof HTMLImageElement) {
        copy.removeAttribute('srcset')
        copy.removeAttribute('loading')
        copy.setAttribute('src', element.currentSrc || element.src)
      }
      const { scrollLeft, scrollTop } = element
      if (scrollLeft || scrollTop) for (const child of copy.children) (child as HTMLElement).style?.setProperty('translate', `${-scrollLeft}px ${-scrollTop}px`)
    })
    gone.forEach((element) => element.remove())
    return { page, width: innerWidth, height: innerHeight, ratio: devicePixelRatio || 1, canvases }
  } catch (error) {
    console.error('No picture', error)
    return null
  }
}

const asText = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })
const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))

const LINKS = /url\((['"]?)(.*?)\1\)/g
/** Everything a style points at is put into it, because a picture may not load anything. */
async function filled(css: string, base: string, files: Map<string, Promise<string>>): Promise<string> {
  const wanted = new Map<string, string>()
  for (const [, , link] of css.matchAll(LINKS)) {
    if (link.startsWith('data:') || link.startsWith('#')) continue
    const address = new URL(link, base).href
    if (!files.has(address)) files.set(address, fetch(address).then((answer) => answer.blob()).then(asText).catch(() => 'data:,'))
    wanted.set(link, await files.get(address)!)
  }
  return css.replace(LINKS, (whole, _, link: string) => (wanted.has(link) ? `url("${wanted.get(link)}")` : whole))
}

/** Words that only make sense on a living page. Without them a selector says which elements it is about. */
const STATES = /::?(before|after|hover|focus-visible|focus-within|focus|active|placeholder|selection|marker|backdrop|-webkit-[\w-]+|-moz-[\w-]+)/g
/** The styles the copy needs, as text. Those for other screens are left out. */
function stylesFor(page: HTMLElement, rules: CSSRuleList, fonts: Set<string>): string {
  let css = ''
  for (const rule of rules) {
    if (rule instanceof CSSKeyframesRule) continue
    if (rule instanceof CSSFontFaceRule) fonts.add(rule.cssText)
    else if (rule instanceof CSSStyleRule) {
      const about = rule.selectorText.replace(STATES, '')
      let isNeeded = true
      try {
        isNeeded = about.includes(':root') || /^\s*$|,\s*,|,\s*$|^\s*,/.test(about) || page.matches(about) || page.querySelector(about) !== null
      } catch {
        // Better one too many than one too few.
      }
      // The root of the picture is the SVG, not the page.
      if (isNeeded) css += `${rule.cssText.replaceAll(':root', 'html')}\n`
    } else if ('cssRules' in rule && 'conditionText' in rule) {
      const inside = stylesFor(page, rule.cssRules as CSSRuleList, fonts)
      const kind = rule instanceof CSSMediaRule ? '@media' : rule instanceof CSSSupportsRule ? '@supports' : '@container'
      if (inside) css += `${kind} ${rule.conditionText as string} {\n${inside}}\n`
    } else css += `${rule.cssText}\n`
  }
  return css
}

const isSafari = () => /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent)

/** The picture as text, small enough to send. Null if this browser cannot do it. */
export async function develop({ page, width, height, ratio, canvases }: Shot): Promise<string | null> {
  const files = new Map<string, Promise<string>>()
  const fonts = new Set<string>()
  let css = ''
  for (const sheet of document.styleSheets) css += await filled(stylesFor(page, sheet.cssRules, fonts), sheet.href ?? document.baseURI, files)
  for (const font of fonts) css += await filled(font, document.baseURI, files)
  for (const { place, pixels } of canvases) {
    const blob = await toBlob(pixels, 'image/png')
    place.src = blob ? await asText(blob) : 'data:,'
  }
  for (const image of page.querySelectorAll('img')) if (!image.src.startsWith('data:')) image.setAttribute('src', (await filled(`url("${image.src}")`, document.baseURI, files)).slice(5, -2))
  for (const element of page.querySelectorAll<HTMLElement>('[style*="url("]')) element.setAttribute('style', await filled(element.getAttribute('style')!, document.baseURI, files))
  const style = document.createElement('style')
  // Everything stands still: what was moving has its values written on it.
  style.textContent = `${css}\n*, *::before, *::after { animation: none !important; transition: none !important; }\nhtml, body { display: block; width: ${width}px; height: ${height}px; }`
  page.querySelector('head')!.append(style)
  const text = new XMLSerializer().serializeToString(page).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="${width}" height="${height}">${text}</foreignObject></svg>`)}`
  await image.decode()

  const canvas = document.createElement('canvas')
  for (const [size, quality] of [[1, 0.8], [1, 0.55], [0.7, 0.55], [0.5, 0.45]] as const) {
    const scale = Math.min(ratio, WIDEST / width) * size
    Object.assign(canvas, { width: Math.round(width * scale), height: Math.round(height * scale) })
    const pen = canvas.getContext('2d')!
    pen.fillStyle = getComputedStyle(document.documentElement).backgroundColor
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.drawImage(image, 0, 0, canvas.width, canvas.height)
    if (isSafari()) {
      // The pictures inside come a moment after the page around them.
      await new Promise((done) => setTimeout(done, 250))
      pen.drawImage(image, 0, 0, canvas.width, canvas.height)
    }
    // Not every browser can write WebP. It gives something else then, and a JPEG is smaller than that.
    let blob = await toBlob(canvas, 'image/webp', quality)
    if (blob?.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality)
    const picture = blob && (await asText(blob))
    if (picture && picture.length <= LARGEST_PICTURE) return picture
  }
  return null
}
