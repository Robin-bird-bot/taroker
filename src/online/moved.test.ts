import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Named like this, the app's own type check stays out of the server's folder.
const file = '../../server/moved'
const { moving, newHome } = (await import(/* @vite-ignore */ file)) as { newHome: (request: Request) => string | null; moving: (home: string) => Response }
const home = (address: string, method = 'GET') => newHome(new Request(address, { method }))

describe('the address of the game', () => {
  it('has moved from taroker.taroker to multiplayer.taroker', () => {
    expect(home('https://taroker.taroker.workers.dev/t/m4kq7wd2xv?test')).toBe('https://multiplayer.taroker.workers.dev')
  })
  it('stays where it is at the new address and on this computer', () => {
    expect(['https://multiplayer.taroker.workers.dev/', 'http://localhost:8787/', 'http://192.168.1.20:8787/t/m4kq7wd2xv'].map((address) => home(address))).toEqual([null, null, null])
    expect(home('https://taroker.taroker.workers.dev/', 'POST')).toBeNull()
  })
  it('the old one sends people on, and asks the new one to take in what it kept', async () => {
    const answer = moving('https://multiplayer.taroker.workers.dev')
    const page = await answer.text()
    // A browser that remembers this page would go on moving after it is gone.
    expect(answer.headers.get('Cache-Control')).toBe('no-store')
    expect(page).toContain('location.replace(home + location.pathname + location.search + location.hash)')
    expect(page).toContain("home + '/move-in.html'")
    expect(readFileSync('public/move-in.html', 'utf8')).toContain("if (origin !== old) return")
  })
  it('both Workers have the names that the addresses need', () => {
    const names = ['wrangler.jsonc', 'wrangler.address.jsonc'].map((path) => readFileSync(path, 'utf8').match(/^ {2}"name": "(\w+)"/m)?.[1])
    expect(names).toEqual(['taroker', 'multiplayer'])
    expect(readFileSync('wrangler.address.jsonc', 'utf8')).toContain('"service": "taroker"')
  })
})
