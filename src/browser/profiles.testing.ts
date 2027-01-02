import type { Plugin } from 'vite'
import type { ToLine } from '../profile/line'
import { newOffice } from '../profile/signing.testing'

/** Answers for the profiles the way the server does, with the same rules, but keeps them only as long as the test runs. */
export function profilesHere() {
  const office = newOffice()
  const here = {
    accounts: office.accounts,
    /** Whose letters get lost, and whose answers. Both look like a broken connection. */
    lost: new Set<string>(),
    unheard: new Set<string>(),
  }
  const lines: (NonNullable<Awaited<ReturnType<typeof office.connect>>> & { read: number })[] = []
  const plugin: Plugin = {
    name: 'profiles-here',
    configurePreviewServer({ middlewares }) {
      middlewares.use('/api/pretend-line', (request, response) => {
        let text = ''
        request.on('data', (part: Buffer) => void (text += part))
        request.on('end', async () => {
          const { n, open, say, leave } = JSON.parse(text) as { n: number; open?: string[]; say?: string; leave?: boolean }
          if (open) {
            const line = await office.connect(new Request('http://127.0.0.1/', { headers: { Cookie: request.headers.cookie ?? '', 'Sec-WebSocket-Protocol': open.join(', ') } }))
            if (!line) return void response.end('{"n":-1}')
            return void response.end(JSON.stringify({ n: lines.push({ ...line, read: 0 }) - 1 }))
          }
          const line = lines[n]
          if (leave) await line.leave()
          else if (say === 'ping') line.ping()
          else if (say) await line.say(JSON.parse(say) as ToLine)
          const { heard, closedWith } = line.socket
          const fresh = heard.slice(line.read)
          line.read = heard.length
          response.end(JSON.stringify({ fresh, closedWith }))
        })
      })
      middlewares.use('/api/profile', (request, response) => {
        let text = ''
        request.on('data', (part: Buffer) => void (text += part))
        request.on('end', async () => {
          const path = request.url!.replace(/^\/$/, '')
          const { id } = JSON.parse(text) as { id?: string }
          const isNoise = (those: Set<string>) => path === '' && id !== undefined && those.has(id)
          const answer = isNoise(here.lost) ? null : await office.handle(path, new Request(`http://${request.headers.host}/api/profile${path}`, { method: 'POST', body: text, headers: { Cookie: request.headers.cookie ?? '' } }))
          if (!answer || isNoise(here.unheard)) {
            response.statusCode = 503
            return void response.end()
          }
          response.statusCode = answer.status
          answer.headers.forEach((value, name) => response.setHeader(name, value))
          response.end(await answer.text())
        })
      })
    },
  }
  return { ...here, office, plugin }
}

/** For a page: its line to the profile asks the pretend server again and again, which has no real lines. Everything else stays as it is. */
export const PRETEND_LINE = `(() => {
  const Real = window.WebSocket
  const ask = (body) => fetch(new URL('/api/pretend-line', location.origin), { method: 'POST', body: JSON.stringify(body) }).then((answer) => answer.json())
  class Line {
    readyState = 0
    constructor(protocols) {
      ask({ open: protocols }).then(({ n }) => {
        if (n < 0) return this.end(1006)
        this.n = n
        this.readyState = 1
        this.onopen?.()
        this.timer = setInterval(() => this.hear({}), 60)
      })
    }
    end(code) {
      clearInterval(this.timer)
      this.readyState = 3
      this.onclose?.({ code })
    }
    async hear(more) {
      const { fresh, closedWith } = await ask({ n: this.n, ...more })
      for (const each of fresh) this.onmessage?.({ data: JSON.stringify(each) })
      if (more.say === 'ping') this.onmessage?.({ data: 'pong' })
      if (closedWith && this.readyState === 1) this.end(closedWith)
    }
    send(say) { this.hear({ say }) }
    close() { clearInterval(this.timer); this.readyState = 3; this.hear({ leave: true }) }
  }
  window.WebSocket = new Proxy(Real, { construct: (_, [address, protocols]) => String(address).endsWith('/api/line') ? new Line(protocols) : new Real(address, protocols) })
})()`
