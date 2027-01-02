import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newBase } from '../online/base.testing'
import { stateAt } from '../online/history'
import type { Moment } from '../online/reports'
import { takeReport } from '../online/takeReport'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'
import { profilesHere } from './profiles.testing'

// The red flag in a real browser, and what arrives at the server.

const SIZES: Size[] = [{ width: 1440, height: 900, isPhone: false }, { width: 844, height: 390, isPhone: true }, { width: 375, height: 640, isPhone: true }]
const sizeName = ({ width, height }: Size) => `${width} x ${height}`
let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
const base = newBase()
let isOffline = false
beforeAll(async () => {
  site = await serveBuilt([profilesHere().plugin, {
    name: 'reports-here',
    configurePreviewServer({ middlewares }) {
      middlewares.use('/api/reports', (request, response) => {
        let text = ''
        request.on('data', (part: Buffer) => void (text += part))
        request.on('end', async () => {
          if (isOffline) return void response.writeHead(503).end()
          const answer = await takeReport(new Request('https://x/', { method: 'POST', body: text }), base.db, async () => ({ sender: 'one', username: null }), async () => null)
          response.writeHead(answer.status).end()
        })
      })
    },
  }])
  chrome = await openChrome()
}, 120_000)
afterAll(async () => {
  await chrome?.stop()
  await site?.stop()
})
const walk = (what: string, size: Size, test: (tab: Tab) => Promise<void>) =>
  it(`${what} (${sizeName(size)})`, async () => {
    const tab = await chrome.newTab(size)
    try {
      await test(tab)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  }, 90_000)
const isOpen = (tab: Tab) => tab.run<boolean>(`document.querySelector('.report-box') !== null`)
/** How many colours there are in the picture, looked at in a grid, and how large it is. */
const lookAt = (tab: Tab, picture: string) =>
  tab.run<{ width: number; height: number; colors: number }>(`(async () => {
    const image = new Image(); image.src = ${JSON.stringify(picture)}; await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
    const pen = canvas.getContext('2d'); pen.drawImage(image, 0, 0)
    const seen = new Set()
    for (let y = 5; y < image.height; y += 11) for (let x = 5; x < image.width; x += 11) { const [r, g, b] = pen.getImageData(x, y, 1, 1).data; seen.add([r >> 4, g >> 4, b >> 4].join()) }
    return { width: image.width, height: image.height, colors: seen.size }
  })()`)
const rows = () => base.rows('reports')

describe('the red flag', () => {
  for (const size of SIZES) {
    walk('in a menu: written, sent with a picture, and gone', size, async (tab) => {
      const before = rows().length
      await tab.open(`${site.address}#/settings/taroker`)
      await tab.press('.report-flag')
      await tab.until(`document.querySelector('.report-box')`, 'the window is open')
      await tab.press('.report-kinds button:nth-child(3)')
      await tab.run(`document.querySelector('.report-box textarea').focus(); 0`)
      await tab.type(`<img src=x onerror=alert(1)> ${'verylong'.repeat(30)}`)
      // Closed by mistake: it is all still there.
      await tab.key('Escape')
      expect(await isOpen(tab)).toBe(false)
      await tab.type('b')
      await tab.until(`document.querySelector('.report-box textarea').value.startsWith('<img')`, 'what was typed is still there')
      expect(await tab.run(`document.querySelector('.report-kinds [aria-pressed=true]').textContent`)).toBe('Idea')
      await tab.press('.report-send')
      await tab.until(`document.querySelector('.report-box')?.textContent.includes('Sent')`, 'it says so')
      await tab.until(`!document.querySelector('.report-box')`, 'it closes by itself')
      const row = rows().at(-1)!
      expect([rows().length, row.kind, (row.words as string).startsWith('<img src=x')]).toEqual([before + 1, 'idea', true])
      expect(JSON.parse(row.about as string).about).toMatchObject({ screen: '#/settings/taroker', size: `${size.width}x${size.height}` })
      const picture = row.picture as string
      expect(picture.length).toBeGreaterThan(2000)
      const { width, height, colors } = await lookAt(tab, picture)
      expect(width).toBeLessThanOrEqual(1600)
      expect(Math.abs(width / height - size.width / size.height)).toBeLessThan(0.02)
      // Not only an empty page.
      expect(colors).toBeGreaterThan(15)
    })
  }
  walk('in a game alone, in the middle of an animation: the game waits, and can be played again from the report', SIZES[0], async (tab) => {
    await tab.open(`${site.address}#/play/warot/setup`)
    await tab.press('.room-start')
    await tab.until(`document.querySelector('.table.wt')`, 'the game has begun')
    await tab.type('B')
    await tab.until(`document.querySelector('.report-box')`, 'the window is open')
    const save = () => tab.run<string>(`localStorage.getItem('taroker.game.warot')`)
    await new Promise((done) => setTimeout(done, 400))
    const stood = await save()
    // Keys in the window do nothing behind it.
    await tab.key('ArrowRight')
    await tab.type(' 1')
    await new Promise((done) => setTimeout(done, 1500))
    expect(await save()).toBe(stood)
    // They were written down, as the cursor is there from the start, and so is a B.
    await tab.type('bB')
    expect(await tab.run(`document.querySelector('.report-box textarea').value`)).toBe(' 1bB')
    await tab.press('.report-picture')
    await tab.press('.report-send')
    await tab.until(`!document.querySelector('.report-box')`, 'it is sent')
    const { moment: text, picture } = rows().at(-1)!
    const moment = JSON.parse(text as string) as Moment
    expect(picture).toBeNull()
    expect(moment).toMatchObject({ game: 'warot', seat: 0 })
    expect(JSON.stringify(stateAt('warot', moment))).toBe(JSON.stringify(moment.state))
  })
  walk('without a connection it waits, also when the page is closed, and arrives once', SIZES[1], async (tab) => {
    const before = rows().length
    isOffline = true
    await tab.open(`${site.address}#/game/taroker`)
    await tab.type('b')
    await tab.until(`document.querySelector('.report-box')`, 'the window is open')
    // Too few words: it stays open.
    await tab.press('.report-send')
    expect(await tab.run(`document.querySelector('.report-send') !== null`)).toBe(true)
    await tab.run(`document.querySelector('.report-box textarea').focus(); 0`)
    await tab.type('Nobody heard me')
    await tab.press('.report-send')
    await tab.until(`document.querySelector('.report-box')?.textContent.includes('Saved')`, 'it says that it waits')
    isOffline = false
    await tab.open(`${site.address}?again#/game/taroker`)
    for (let i = 0; i < 100 && rows().length === before; i++) await new Promise((done) => setTimeout(done, 100))
    await tab.open(`${site.address}?once-more#/game/taroker`)
    await new Promise((done) => setTimeout(done, 500))
    expect(rows().slice(before).map(({ words }) => words)).toEqual(['Nobody heard me'])
  })
  walk('with the keyboard alone, and with effects off', SIZES[0], async (tab) => {
    await tab.open(`${site.address}#/stats/warot`)
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ effects: 'off' })); 0`)
    await tab.open(`${site.address}?off#/stats/warot`)
    await tab.type('b')
    await tab.until(`document.activeElement?.matches('.report-box textarea')`, 'the cursor is in the box')
    await tab.type('Only keys')
    // Round and round, and never out of the window.
    for (let i = 0; i < 9; i++) {
      await tab.key('Tab')
      expect(await tab.run(`document.activeElement.closest('.report-box') !== null`)).toBe(true)
    }
    for (let i = 0; i < 9 && !(await tab.run(`document.activeElement.matches('.report-send')`)); i++) await tab.key('Tab')
    await tab.key('Enter')
    await tab.until(`!document.querySelector('.report-box')`, 'it is sent')
    expect(rows().at(-1)).toMatchObject({ words: 'Only keys', kind: 'bug' })
  })
  walk('B is a letter where somebody writes their name', SIZES[0], async (tab) => {
    await tab.open(`${site.address}#/you/taroker`)
    await tab.run(`document.querySelector('main input:not([type=range]), .who input, input[maxlength]').focus(); 0`)
    await tab.type('b')
    expect(await isOpen(tab)).toBe(false)
  })
})
