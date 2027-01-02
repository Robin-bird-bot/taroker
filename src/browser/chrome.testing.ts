import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, preview, type Plugin } from 'vite'

/* A real browser for tests: the Chrome of this computer, without a window and with a profile of its own. It clicks and scrolls
   the way a person does, at a spot on the screen, so it notices when something lies on top or takes no clicks. */

const PLACES = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']

export const wait = (time: number) => new Promise((done) => setTimeout(done, time))

export interface Size {
  width: number
  height: number
  isPhone: boolean
}

/** Builds the game into a folder of its own and serves it. `plugins`: what else answers there, such as `profilesHere`. */
export async function serveBuilt(plugins: Plugin[] = []) {
  const outDir = mkdtempSync(join(tmpdir(), 'taroker-built-'))
  // Exactly as it goes online. In a test it would otherwise be built like the one for development, which asks no server.
  const before = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } }).finally(() => void (process.env.NODE_ENV = before))
  const server = await preview({ logLevel: 'error', plugins, build: { outDir }, preview: { port: 0, host: '127.0.0.1' } })
  const { port } = server.httpServer.address() as { port: number }
  return {
    address: `http://127.0.0.1:${port}/`,
    async stop() {
      await server.close()
      rmSync(outDir, { recursive: true, force: true })
    },
  }
}

const KEYS = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ArrowRight: 39 }
/** Otherwise Chrome 159 and later draws nothing in a tab that it believes to be covered by another one. */
const ALWAYS_DRAW = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling']

export async function openChrome() {
  const path = PLACES.find((place) => place && existsSync(place))
  if (!path) throw new Error('This test needs Google Chrome. Install it, or put the path to it in the variable CHROME.')
  const profile = mkdtempSync(join(tmpdir(), 'taroker-chrome-'))
  const chrome = spawn(path, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--hide-scrollbars', ...ALWAYS_DRAW, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  // Also when a test is cut short.
  process.once('exit', () => chrome.kill())
  const line = await new Promise<string>((found, failed) => {
    let said = ''
    chrome.stderr.on('data', (data) => {
      said += data
      const address = said.match(/ws:\/\/\S+/)
      if (address) found(address[0])
    })
    chrome.on('exit', () => failed(new Error(`Chrome did not start: ${said}`)))
  })
  const socket = new WebSocket(line)
  await new Promise((open) => (socket.onopen = open))
  let last = 0
  const open = new Map<number, { done: (result: any) => void; failed: (error: Error) => void }>()
  /** What went wrong in each tab. */
  const wrong = new Map<string, string[]>()
  /** Who waits for the number of a page's service worker. */
  const registrations = new Map<string, (id: string) => void>()
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data as string)
    if (method === 'Runtime.exceptionThrown') wrong.get(sessionId)?.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'ServiceWorker.workerRegistrationUpdated') for (const { registrationId } of params.registrations) registrations.get(sessionId)?.(registrationId)
    if (error) open.get(id)?.failed(new Error(error.message))
    else open.get(id)?.done(result)
    open.delete(id)
  }
  const ask = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<any>((done, failed) => {
      open.set(++last, { done, failed })
      socket.send(JSON.stringify({ id: last, method, params, sessionId }))
    })
  return {
    /** A tab that shares nothing with the others, neither saves nor settings. */
    async newTab(size: Size) {
      const { browserContextId } = await ask('Target.createBrowserContext')
      const { targetId } = await ask('Target.createTarget', { url: 'about:blank', browserContextId, width: size.width, height: size.height })
      const { sessionId } = await ask('Target.attachToTarget', { targetId, flatten: true })
      const errors: string[] = []
      wrong.set(sessionId, errors)
      const tab = await inTab((method, params) => ask(method, params, sessionId), size)
      return {
        ...tab,
        errors,
        close: () => ask('Target.disposeBrowserContext', { browserContextId }),
        /** What the browser answers when a page asks. */
        allow: (name: string, setting: 'granted' | 'denied') => ask('Browser.setPermission', { permission: { name }, setting, browserContextId }),
        /** Something empty arrives for the service worker of a page. */
        async push(address: string) {
          const found = new Promise<string>((done) => registrations.set(sessionId, done))
          await ask('ServiceWorker.enable', {}, sessionId)
          await ask('ServiceWorker.deliverPushMessage', { origin: new URL(address).origin, registrationId: await found, data: '' }, sessionId)
        },
      }
    },
    async stop() {
      const gone = new Promise((done) => chrome.once('exit', done))
      chrome.kill()
      await gone
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    },
  }
}
export type Chrome = Awaited<ReturnType<typeof openChrome>>
export type Tab = Awaited<ReturnType<Chrome['newTab']>>

/** What a person can do in a tab. */
async function inTab(send: (method: string, params?: object) => Promise<any>, { width, height, isPhone }: Size) {
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: isPhone })
  await send('Emulation.setTouchEmulationEnabled', { enabled: isPhone })

  /** Runs something in the page and gives back what comes out. */
  const run = async <Result,>(code: string): Promise<Result> => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  /** Waits until something is true in the page. */
  const until = async (code: string, what = code, time = 6_000) => {
    for (const end = Date.now() + time; Date.now() < end; await wait(40)) if (await run<boolean>(`!!(${code})`)) return
    throw new Error(`Did not happen: ${what}. The page is at ${await run('location.hash')}`)
  }
  /** The middle of something, once it has come to rest. Fails if a click there would hit something else. */
  const spot = async (selector: string) => {
    const find = `document.querySelector(${JSON.stringify(selector)})`
    await until(find, `${selector} is there`)
    const look = () => run<{ x: number; y: number; hit: string | null }>(`(async () => {
      const it = ${find}
      if (!it) return { x: 0, y: 0, hit: 'gone' }
      const at = () => { const { x, y, width, height } = it.getBoundingClientRect(); return [x + width / 2, y + height / 2] }
      let now = at()
      // Only if it has to: a hand of cards hangs over the edge of the screen on purpose.
      if (now[0] < 0 || now[1] < 0 || now[0] > innerWidth || now[1] > innerHeight || it.closest('.setup-page')) it.scrollIntoView({ block: 'nearest' })
      now = at()
      // A window that is still opening moves in steps, and stands still between them.
      const isMoving = () => { for (let box = it; box; box = box.parentElement) if (box.getAnimations().some((move) => move.playState === 'running' && move.effect.getComputedTiming().endTime !== Infinity)) return true; return false }
      for (let i = 0, same = 0; i < 90 && same < 4; i++) {
        await new Promise(requestAnimationFrame)
        const next = at()
        same = next[0] === now[0] && next[1] === now[1] && !isMoving() ? same + 1 : 0
        now = next
      }
      if (!it.isConnected) return { x: 0, y: 0, hit: 'gone' }
      const top = document.elementFromPoint(...now)
      return { x: now[0], y: now[1], hit: it.contains(top) ? null : top ? top.tagName + ' ' + top.className : 'nothing' }
    })()`)
    // It can be drawn anew in just that moment, and something that flies away can still be in front of it.
    let found = await look()
    for (const end = Date.now() + 2_000; found.hit !== null && Date.now() < end; ) {
      await wait(50)
      found = await look()
    }
    if (found.hit !== null) throw new Error(`A click on ${selector} lands on ${found.hit}`)
    return found
  }
  return {
    run, until,
    /** Anything else Chrome can do, like slowing down the processor. */
    send,
    /** Turns the phone, or makes the window another size. */
    size: (to: { width: number; height: number }) => send('Emulation.setDeviceMetricsOverride', { ...to, deviceScaleFactor: 1, mobile: isPhone }),
    go: (address: string) => send('Page.navigate', { url: address }),
    async open(address: string) {
      await send('Page.navigate', { url: address })
      await until(`location.href.startsWith('http') && document.readyState === 'complete' && document.querySelector('#root > *')`, 'the page is there', 20_000)
    },
    /** Keeps what it looks like. */
    async picture(path: string, clip?: object) {
      writeFileSync(path, (await send('Page.captureScreenshot', { format: path.endsWith('png') ? 'png' : 'jpeg', ...(clip && { clip, captureBeyondViewport: true }) })).data, 'base64')
    },
    async press(selector: string) {
      const { x, y } = await spot(selector)
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    },
    /** A short touch with a finger. */
    async tap(selector: string) {
      const { x, y } = await spot(selector)
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    },
    /** Drags one thing onto another, with a finger on a phone. `hold` keeps it there without letting go. */
    async drag(from: string, to: string, hold = false) {
      const [a, b] = [await spot(from), await spot(to)]
      const at = (part: number) => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part })
      const mouse = (type: string, part: number) => send('Input.dispatchMouseEvent', { type, ...at(part), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 })
      const touch = (type: string, part: number) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [at(part)] })
      await (isPhone ? touch('touchStart', 0) : mouse('mousePressed', 0))
      for (let i = 1; i <= 12; i++) {
        await (isPhone ? touch('touchMove', i / 12) : mouse('mouseMoved', i / 12))
        await wait(16)
      }
      if (!hold) await (isPhone ? touch('touchEnd', 1) : mouse('mouseReleased', 1))
    },
    /** Writes with the keyboard, wherever the cursor is. */
    async type(text: string) {
      for (const key of text) for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, ...(type === 'keyDown' && { text: key }) })
    },
    /** Presses one key that is no letter, such as Tab. */
    async key(key: keyof typeof KEYS) {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: KEYS[key], ...(key === 'Enter' && type === 'keyDown' && { text: '\r' }) })
    },
    /** Moves the mouse over something. */
    async point(selector: string) {
      const { x, y } = await spot(selector)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    },
    /** Turns the wheel over something and says how far it went. If everything fits, nothing has to move. */
    async scroll(selector: string) {
      const { x, y } = await run<{ x: number; y: number }>(`(() => { const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2 } })()`)
      await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 160 })
      const look = () => run<{ room: number; moved: number }>(`(() => { const it = document.querySelector(${JSON.stringify(selector)}); return { room: it.scrollHeight - it.clientHeight, moved: it.scrollTop } })()`)
      await wait(250)
      // A busy computer can need longer.
      for (let i = 0; i < 30; i++) {
        const { room, moved } = await look()
        if (room <= 0 || moved > 0) break
        await wait(100)
      }
      return look()
    },
  }
}
