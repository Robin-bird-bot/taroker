import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (pattern: string) =>
  globSync(pattern)
    .filter((path) => !path.includes('.test.'))
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }))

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

  it('has no smooth corners, blurs, soft shadows or gradients', () => {
    expect(styles.length).toBeGreaterThan(5)
    for (const { path, text } of styles) {
      expect(text, path).not.toMatch(/border-radius|borderRadius|blur\(|gradient\(|box-shadow|boxShadow|text-shadow/)
    }
  })
  it('lets the browser shrink pixel images normally', () => {
    // The effects are drawn at a low resolution and enlarged, so there it is right.
    for (const { path, text } of styles.filter((style) => !style.path.includes('ui/feel/'))) expect(text, path).not.toMatch(/image-rendering|imageRendering/)
  })
  it('does not load the Most Wave font itself', () => {
    for (const { path, text } of styles) expect(text, path).not.toMatch(/MostWave/i)
  })
})
