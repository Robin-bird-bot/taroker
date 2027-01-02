import { existsSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BOT_CHARACTERS } from '../../data'
import { COLOR_NAMES, isReaper, nameOf, NEWCOMER, readPerson, REAPER, signOf } from '../../engine/people'
import { deckImages, DECK_THEMES } from '../cards/looks'
import { exhibits } from '../door/exhibits'
import { COLORS } from './people'
import { Portrait, Sitter } from './Portrait'

it('the Reaper cannot be chosen, sent, or given to a computer player', () => {
  expect(readPerson(REAPER)).toMatchObject({ character: NEWCOMER.character, color: NEWCOMER.color })
  for (const character of Object.values(BOT_CHARACTERS).flat()) expect(isReaper({ character })).toBe(false)
  expect(COLORS).toHaveLength(COLOR_NAMES.length + 1)
  expect(JSON.stringify(exhibits('warot', 'playing'))).not.toContain('Black Card Back')
})
it('he has "The" in his name, a colour, pictures and a card back of his own, and the sign of Death', () => {
  expect([nameOf(REAPER), COLORS[REAPER.color], signOf(REAPER.character), signOf(5)]).toEqual(['The Reaper', '#a9a2bd', 13, 5])
  const html = renderToStaticMarkup(<><Portrait person={REAPER} /><Sitter person={REAPER} tall={20} u={6} /></>)
  const pictures = [...html.matchAll(/url\(&quot;(.*?)&quot;\)/g)].map(([, address]) => address.replace(/^.*(?=art\/)/, 'public/'))
  expect(pictures.map((picture) => picture.split('/').at(-1))).toEqual(['22-reaper.png', '22-reaper-sheet.png'])
  const back = deckImages(DECK_THEMES[0]).back('warot', REAPER.color).replace(/^.*(?=art\/)/, 'public/')
  expect(back).toContain('back-black.png')
  for (const file of [...pictures, back]) expect(existsSync(file), file).toBe(true)
})
