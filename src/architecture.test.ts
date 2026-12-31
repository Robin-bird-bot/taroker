import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (pattern: string) =>
  globSync(pattern)
    .filter((path) => !path.includes('.test.'))
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }))

/** Splits at commas, or at something else, but never inside brackets. */
function splitList(text: string, at = /,/): string[] {
  const parts = ['']
  let depth = 0
  for (const letter of text) {
    if (letter === '(') depth++
    if (letter === ')') depth--
    if (depth === 0 && at.test(letter)) parts.push('')
    else parts[parts.length - 1] += letter
  }
  return parts.filter((part) => part.trim())
}
/** Everything up to the bracket that closes the one before `from`. */
function insideOf(text: string, from: number): string {
  let depth = 1
  let end = from
  while (depth > 0) {
    if (text[end] === '(') depth++
    if (text[end] === ')') depth--
    end++
  }
  return text.slice(from, end - 1)
}

describe('architecture rules from CLAUDE.md', () => {
  const rules = read('src/{engine,games}/**/*.{ts,tsx}')

  it('rules never touch the screen', () => {
    for (const { path, text } of rules) {
      expect(text, path).not.toMatch(/from ['"](react|.*\/ui\/)/)
      expect(text, path).not.toMatch(/\b(document|window|localStorage)\./)
    }
  })
  it('rules never use unseeded randomness', () => {
    for (const { path, text } of rules) expect(text, path).not.toContain('Math.random')
  })
  it('table layouts only draw: no rules, no moves, no saved game', () => {
    const layouts = read('src/ui/*/layouts/*.tsx')
    expect(layouts.length).toBeGreaterThan(0)
    for (const { path, text } of layouts) expect(text, path).not.toMatch(/from ['"].*(\/games\/|\/engine\/|store|useTable)/)
  })
  it('the two games never import from each other', () => {
    for (const { path, text } of read('src/games/taroker/**/*.ts')) expect(text, path).not.toMatch(/from .*warot/)
    for (const { path, text } of read('src/games/warot/**/*.ts')) expect(text, path).not.toMatch(/from .*taroker/)
  })
})

describe('pixel art look from docs/UI.md', () => {
  const styles = read('src/**/*.{css,tsx}').map(({ path, text }) => ({
    path,
    text: text.replace(/\/\*[\s\S]*?\*\//g, ''), // ignore comments
  }))

  it('has no smooth corners or blurs', () => {
    expect(styles.length).toBeGreaterThan(5)
    for (const { path, text } of styles) expect(text, path).not.toMatch(/border-radius(?!: 0;)|borderRadius|(?<!\.)blur\(|boxShadow|textShadow/)
  })
  it('only has shadows with hard edges', () => {
    for (const { path, text } of styles) {
      for (const [, value] of text.matchAll(/(?:box|text)-shadow:([^;]+);/g)) {
        for (const shadow of splitList(value)) {
          // The third length is the blur.
          const [, , blur = '0'] = splitList(shadow.trim(), /\s/).filter((part) => /^(calc\(|var\(--(o|q|u)|-?[\d.])/.test(part))
          expect(value.includes('none') || blur === '0', `${path}: ${shadow}`).toBe(true)
        }
      }
    }
  })
  it('only has gradients made of flat bands, where each colour starts where the last one ended', () => {
    for (const { path, text } of styles) {
      for (const start of text.matchAll(/gradient\(/g)) {
        const from = start.index + start[0].length
        const bands = splitList(insideOf(text, from)).map((part) => part.trim())
        const stops = bands.filter((part, i) => i > 0 || !/^(-?[\d.]+(deg|turn)|to |from |circle|ellipse|at |calc)/.test(part))
        let last = ''
        for (const stop of stops) {
          const [begins, ends] = splitList(stop, /\s/).filter(Boolean).slice(-2)
          expect(ends !== undefined && /^(-?[\d.]|calc|var)/.test(begins) && /^(-?[\d.]|calc|var)/.test(ends), `${path}: ${stop}`).toBe(true)
          if (last) expect(begins, `${path}: ${stop}`).toBe(last)
          last = ends
        }
      }
    }
  })
  it('keeps small pixel art sharp, by the folder it is in', () => {
    const rule = styles.find(({ path }) => path.endsWith('ui/feel/pixels.css'))!.text.split('image-rendering: pixelated')[0]
    for (const folder of ['rituals', 'burdens', 'constellations', 'effects']) {
      expect(rule).toContain(`img[src*='art/${folder}/']`)
    }
  })
  it('lets the browser shrink the large pictures of cards normally', () => {
    // Everything that is drawn at a low resolution and enlarged has its style in `feel/`, so only there it is right.
    for (const { path, text } of styles.filter((style) => !style.path.includes('ui/feel/'))) expect(text, path).not.toMatch(/image-rendering|imageRendering/)
  })
  it('does not load the Most Wave font itself', () => {
    for (const { path, text } of styles) expect(text, path).not.toMatch(/MostWave/i)
  })
})

describe('stylesheets', () => {
  /** One thing each, whose looks are in one stylesheet and its place in another. */
  const IN_TWO_PARTS = ['altar-lock', 'altar-stone', 'banner-figure', 'circle-portal', 'circle-ring', 'hand', 'kinds', 'portrait']

  // They are all loaded together. The gallery once took no clicks, because `.behind` was also the name of something in a Tarot's show.
  it('never use the same class name for two things', () => {
    const files = new Map<string, Set<string>>()
    for (const { path, text } of read('src/**/*.css')) {
      for (const [, selectors] of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)) {
        for (const selector of splitList(selectors)) {
          const name = selector.trim().match(/^\.([\w-]+)$/)?.[1]
          if (name) files.set(name, (files.get(name) ?? new Set()).add(path))
        }
      }
    }
    expect(files.size).toBeGreaterThan(100)
    expect([...files].filter(([name, { size }]) => size > 1 && !IN_TWO_PARTS.includes(name)).map(([name, paths]) => [name, ...paths])).toEqual([])
  })
})
