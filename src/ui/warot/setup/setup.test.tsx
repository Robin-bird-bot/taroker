import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { chooseMode } from '../../mode'
import { PERKS, TAROTS, WAROT_ECONOMY } from '../../../data'
import { isReady, NORMAL, readSettings, SETTING_KEYS, type WarotSettings } from '../../../games/warot/settings'
import type { WarotPage } from '../../router'
import { HELP } from '../../setup/help'
import { choose, chooseFor, chosen, parseChosen, textOf } from './chosen'
import { labelOf } from './pages'
import { PAGES, SHOWN } from './Setup'

const draw = (page: WarotPage) => renderToStaticMarkup(<>{PAGES[page].contents()}</>)
afterEach(() => {
  chooseFor(null)
  choose(NORMAL)
})

describe('the settings of Warot', () => {
  it('have a window for every part of the game that is there, and none for the others', () => {
    expect(SHOWN.slice(0, 3)).toEqual(['rules', 'tarots', 'perks'])
    for (const [key, page] of [['spell', 'spells'], ['auc', 'auction'], ['field', 'fields']] as const) expect(SHOWN.includes(page), page).toBe(isReady(key))
    for (const page of SHOWN) expect(renderToStaticMarkup(<>{PAGES[page].pictures()}</>), page).toContain('<img')
  })
  it('have a place for every setting of a part that is there, with its question mark', () => {
    const html = SHOWN.map(draw).join()
    for (const { key, tab } of WAROT_ECONOMY.settings) {
      const isOwnSwitch = ['spell', 'auc', 'field'].includes(key)
      if (!SHOWN.includes(tab as WarotPage) || isOwnSwitch) continue
      const label = labelOf(key as (typeof SETTING_KEYS)[number])
      expect(html, label).toContain(label)
      expect(html.includes(`What does ${label} do?`), label).toBe(label in HELP)
    }
  })
  it('say what each thing that can be left out does', () => {
    const [tarots, perks] = [draw('tarots'), draw('perks')]
    for (const { id, name } of TAROTS.warot) if (!['hierophant', 'wheel-of-fortune'].includes(id) || isReady('spell')) expect(tarots, id).toContain(name.replace('The ', ''))
    for (const { id, name } of PERKS) if (id !== 'shrug-off' || isReady('spell')) expect(perks, id).toContain(name)
  })
  it('have nothing but their own switch while a part of the game is off', () => {
    choose({ tar: 0, perk: 0 })
    expect(draw('tarots')).not.toContain('Tarots at once')
    expect(draw('perks')).not.toContain('Sturdy')
  })
})

describe('the settings where everyone brings a deck', () => {
  it('say nothing about what is in the decks, and keep the rest', () => {
    choose({ tar: 0, perk: 0, spell: 0, field: 0 })
    chooseMode('warot', 'decks')
    const [rules, tarots, spells, auction, fields] = (['rules', 'tarots', 'spells', 'auction', 'fields'] as const).map(draw)
    chooseMode('warot', 'basic')
    expect(rules).not.toContain(labelOf('deck'))
    expect(rules).not.toContain(labelOf('joke'))
    expect(rules).toContain(labelOf('hand'))
    for (const [html, title, rest] of [[tarots, 'Tarots in the game', 'most'], [spells, 'Spells in the game', 'slots'], [fields, 'Banners in the game', 'wstart']] as const) {
      expect(html).not.toContain(title)
      expect(html).toContain(labelOf(rest))
    }
    expect(auction).toContain('Packs in the game')
    expect(draw('tarots')).not.toContain(labelOf('most'))
  })
})

describe('what was chosen', () => {
  it('is remembered, with everything that cannot be as usual', () => {
    const wanted = readSettings({ deck: 44, off: { perks: ['lamb'] } })
    expect(parseChosen(textOf(wanted))).toEqual(wanted)
    for (const bad of [null, '', 'oops', '[]', 'null', '{"deck":1000}']) expect(parseChosen(bad)).toEqual(NORMAL)
  })
  it('does not count what is still being built as switched off', () => {
    const kept = JSON.parse(textOf(NORMAL)) as Record<string, unknown>
    for (const key of SETTING_KEYS) expect(key in kept, key).toBe(isReady(key))
  })
  it('stays within the limits', () => {
    expect(choose({ deck: 31 })).toBe(true)
    expect(choose({ deck: 500 })).toBe(false)
    expect(chosen().deck).toBe(31)
  })
  it('belongs to the room while there is one, and only its host changes it', () => {
    const settings = readSettings({ deck: 22 })
    chooseFor({ settings, onChange: null })
    expect(choose({ deck: 40 })).toBe(false)
    expect(chosen().deck).toBe(22)
    const sent: WarotSettings[] = []
    chooseFor({ settings, onChange: (now) => void sent.push(now) })
    expect(choose({ deck: 40 })).toBe(true)
    expect(sent.map(({ deck }) => deck)).toEqual([40])
  })
})

describe('question marks', () => {
  it('say something short, and what each choice does', () => {
    for (const [name, { what, choices = [] }] of Object.entries(HELP)) {
      expect(what.length, name).toBeGreaterThan(15)
      expect(what.length, name).toBeLessThan(140)
      for (const [choice, does] of choices) expect([choice, does].every(Boolean), name).toBe(true)
    }
  })
})
