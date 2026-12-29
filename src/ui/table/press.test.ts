import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { clicked, letGoOf, topLayer, type Layer } from './press'

/* Clicks on a card in a lane while something is in the way or going on. All of these once made Warot ignore a click. */

const card = (place: string, use?: string): Layer => ({ inFan: false, place, use: use ?? null })
const fan: Layer = { inFan: true, place: null }
const window: Layer = { inFan: false, place: null }
const mine = card('you-1')
/** Presses here, lets go there, and says what came of it. Both are everything under the pointer, topmost first. */
const press = (down: Layer[], up: Layer[], isDrag = false, target: string | null = null) => {
  const on = topLayer(down)
  return on ? letGoOf({ on, isDrag }, topLayer(up), target) : { do: 'nothing' }
}

describe('a click on a card in play', () => {
  it('works while the hand is still sliding down over it', () => {
    expect(press([fan, fan, mine], [mine])).toEqual({ do: 'tap', place: 'you-1' })
    expect(press([fan, mine], [fan, mine])).toEqual({ do: 'tap', place: 'you-1' })
  })
  it('works when the table is drawn again between press and release', () => {
    // The very same place, but nothing of what was pressed is still on the page.
    expect(press([mine], [card('you-1')])).toEqual({ do: 'tap', place: 'you-1' })
    expect(press([card('you-1', 'joker')], [card('you-1', 'joker')])).toEqual({ do: 'use', use: 'joker' })
  })
  it('works when a shaky hand turned it into a drag, and picks the card', () => {
    expect(press([mine], [mine], true)).toEqual({ do: 'pick' })
    expect(press([mine], [card('them-0')], true, 'them-0')).toEqual({ do: 'hit', target: 'them-0' })
    expect(press([mine], [window], true)).toEqual({ do: 'putBack' })
  })
  it('does nothing when it ends somewhere else', () => {
    expect(press([mine], [card('you-2')])).toEqual({ do: 'nothing' })
    expect(press([mine], [])).toEqual({ do: 'nothing' })
    expect(clicked(card('you-1', 'joker'), mine)).toBeNull()
    expect(clicked(mine, card('you-1', 'joker'))).toEqual({ place: 'you-1', use: null })
  })
  it('works under the window that says what changes a card, which lets every press through', () => {
    const css = readFileSync(new URL('../warot/layouts/warot-table.css', import.meta.url), 'utf8')
    const rule = (selector: string) => css.split('\n').join(' ').match(new RegExp(`(?:^|[}/]) *${selector.replace(/[.():]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? ''
    expect(rule('.window')).toContain('pointer-events: none')
    // It only takes presses when there is a button to press, and nothing inside it asks for them by itself.
    expect(rule('.window:has(button)')).toContain('pointer-events: auto')
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (selector.includes('.window') && !selector.includes(':has(button)')) expect(body).not.toMatch(/pointer-events: auto/)
    }
  })
})
