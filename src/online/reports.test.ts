import { beforeEach, describe, expect, it } from 'vitest'
import { createGame } from '../games/taroker/rules'
import { newBase } from './base.testing'
import { began } from './history'
import { A_DAY_EACH, A_DAY_IN_ALL, DAYS_KEPT, LARGEST_PICTURE, LONGEST_REPORT, momentIn, readReport, type Report } from './reports'
import { takeReport } from './takeReport'

const state = createGame(['Anna', 'Ben'], 5)
const moment = momentIn('taroker', state, began(state), 0, null, null)
const PICTURE = 'data:image/webp;base64,UklGRg=='
const report = (change: Partial<Report> = {}): Report => ({
  id: 'aaaaaaaa-0001', kind: 'bug', words: 'The card was gone', at: '2027-01-02T10:00:00.000Z', version: 'A 1.0', build: 'index-abc',
  about: { screen: '#/play/taroker', size: '1440x900', browser: 'A browser', language: 'en', settings: { speed: 'fast' } },
  profile: null, picture: PICTURE, moment, table: null, ...change,
})

describe('what can be a report', () => {
  it('one that the app sends stays as it is', () => {
    const sent = report({ profile: 'a'.repeat(32) })
    expect(readReport(JSON.parse(JSON.stringify(sent)))).toEqual(sent)
    expect(JSON.stringify(sent.moment)).not.toMatch(/Anna|Ben/)
  })
  it('needs a few words, unless it points at a move', () => {
    expect(readReport(report({ words: ' a ' }))).toBeNull()
    expect(readReport(report({ words: '', kind: 'move' }))).toMatchObject({ words: '' })
  })
  it('words are cut, and stay words: line breaks and signs of code stay, what hides or turns text around goes', () => {
    expect(readReport(report({ words: 'x'.repeat(5000) }))!.words).toHaveLength(LONGEST_REPORT)
    expect(readReport(report({ words: '<script>alert(1)</script>\r\nnext\u202e\u0000 line' }))!.words).toBe('<script>alert(1)</script>\nnext   line')
  })
  it('a picture or a game that cannot be read is left out, and the words still count', () => {
    for (const picture of ['https://somewhere.else/a.png', 'data:text/html;base64,AAAA', `data:image/webp;base64,${'A'.repeat(LARGEST_PICTURE)}`, 7]) expect(readReport({ ...report(), picture })).toMatchObject({ picture: null, words: 'The card was gone' })
    for (const bad of [{ ...moment, game: 'chess' }, { ...moment, moves: 'none' }, { ...moment, state: null }, { ...moment, seat: 'x' }, 'x']) expect(readReport({ ...report(), moment: bad })!.moment).toBeNull()
  })
  it('a table is one that can be, and everything else is not taken', () => {
    expect(readReport(report({ table: { room: 'm4kq7wd2xv', key: 'k', move: 3 } }))!.table).toEqual({ room: 'm4kq7wd2xv', key: 'k', move: 3 })
    expect(readReport(report({ table: { room: '../x', key: 'k', move: 3 } }))!.table).toBeNull()
    for (const bad of [null, 'x', {}, { ...report(), id: 'x y' }, { ...report(), kind: 'order' }, { ...report(), at: 'yesterday' }, { ...report(), about: null }, { ...report(), version: 'x'.repeat(99) }, { ...report(), words: 7 }]) expect(readReport(bad)).toBeNull()
  })
})

describe('what the server keeps', () => {
  let base = newBase()
  let now = Date.parse('2027-01-02T12:00:00Z')
  const send = (body: unknown, sender = 'one') =>
    takeReport(new Request('https://x/api/reports', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), base.db, async () => ({ sender, username: null }), async ({ key }) => (key === 'mine' ? { ...moment, seat: 1 } : null), now).then(({ status }) => status)
  const numbered = (i: number) => report({ id: `aaaaaaaa-${1000 + i}`, moment: null, picture: null })
  beforeEach(() => {
    base = newBase()
    now = Date.parse('2027-01-02T12:00:00Z')
  })

  it('the words as they are, with everything that belongs to them', async () => {
    const words = `"); DROP TABLE reports; --\n<b>${'long'.repeat(50)}</b>`
    expect(await send(report({ words }))).toBe(200)
    const [row] = base.rows('reports')
    expect(row).toMatchObject({ number: 1, kind: 'bug', words, sender: 'one', username: null, picture: PICTURE })
    expect(JSON.parse(row.about as string)).toMatchObject({ version: 'A 1.0', about: { size: '1440x900' } })
    expect(JSON.parse(row.moment as string)).toEqual(moment)
    expect(JSON.stringify(row)).not.toMatch(/profile|"table"/)
  })
  it('the same one twice is one', async () => {
    expect([await send(report()), await send(report()), base.rows('reports').length]).toEqual([200, 200, 1])
  })
  it('at a table the game comes from the room, and nobody else’s word counts for it', async () => {
    await send(report({ table: { room: 'm4kq7wd2xv', key: 'mine', move: null } }))
    await send(report({ id: 'aaaaaaaa-0002', table: { room: 'm4kq7wd2xv', key: 'other', move: null } }))
    expect(base.rows('reports').map((row) => row.moment && (JSON.parse(row.moment as string) as { seat: number }).seat)).toEqual([1, null])
  })
  it(`${A_DAY_EACH} a day from one person, ${A_DAY_IN_ALL} a day in all, and more on the next day`, async () => {
    for (let i = 0; i < A_DAY_EACH; i++) expect(await send(numbered(i))).toBe(200)
    expect(await send(numbered(500))).toBe(429)
    // One that is there already is still there.
    expect(await send(numbered(3))).toBe(200)
    for (let i = A_DAY_EACH; i < A_DAY_IN_ALL; i++) expect(await send(numbered(i), `person ${i % 30}`)).toBe(200)
    expect(await send(numbered(501), 'somebody new')).toBe(429)
    now += 864e5
    expect(await send(numbered(500))).toBe(200)
  })
  it('they are gone after half a year, and a full database keeps only words', async () => {
    await send(numbered(1))
    now += (DAYS_KEPT + 1) * 864e5
    base.grow(400_000_000)
    await send(report())
    expect(base.rows('reports')).toMatchObject([{ number: 2, picture: null, moment: null, words: 'The card was gone' }])
  })
  it('nothing else is taken', async () => {
    expect([await send('not json'), await send({}), await send(`"${'x'.repeat(1_700_000)}"`)]).toEqual([400, 400, 400])
    expect(base.rows('reports')).toEqual([])
  })
})
