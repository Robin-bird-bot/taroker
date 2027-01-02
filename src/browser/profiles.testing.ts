import type { Plugin } from 'vite'
import { answered, newAccount, readLetter, type Account } from '../profile/account'
import { CODE_LENGTH, CODE_TIME, newCode, readCode, worthOf } from '../profile/move'
import { today } from '../ui/profile/day'

/** Answers for the profiles the way the server does, with the same rules, but keeps them only as long as the test runs. */
export function profilesHere() {
  const accounts = new Map<string, Account>()
  const here = {
    accounts,
    /** Whose letters get lost, and whose answers. Both look like a broken connection. */
    lost: new Set<string>(),
    unheard: new Set<string>(),
  }
  const plugin: Plugin = {
    name: 'profiles-here',
    configurePreviewServer({ middlewares }) {
      const codes = new Map<string, { id: string; secret: string; person: unknown }>()
      const moving = (path: string, from: { id: string; secret: string; person: unknown; code?: string; take?: boolean }) => {
        if (path === '/code') {
          const code = newCode(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)))
          codes.set(code, { id: from.id, secret: from.secret, person: from.person })
          return { code, until: Date.now() + CODE_TIME }
        }
        const code = readCode(from.code)
        const found = code && codes.get(code)
        if (!found) return { no: 'wrong' }
        if (from.take) codes.delete(code)
        return from.take ? found : { yours: worthOf(accounts.get(from.id)!.profile), theirs: worthOf(accounts.get(found.id)!.profile) }
      }
      middlewares.use('/api/profile', (request, response) => {
        let text = ''
        request.on('data', (part: Buffer) => void (text += part))
        request.on('end', () => {
          const path = request.url!.replace(/^\/$/, '')
          if (path) {
            response.setHeader('content-type', 'application/json')
            return void response.end(JSON.stringify(moving(path, JSON.parse(text))))
          }
          const letter = readLetter(JSON.parse(text))
          if (!letter || here.lost.has(letter.id)) {
            response.statusCode = 503
            return void response.end()
          }
          const now = Date.now()
          const [account, reply] = answered(accounts.get(letter.id) ?? newAccount('', now, today(now)), letter, now, Math.random)
          accounts.set(letter.id, account)
          if (here.unheard.has(letter.id)) {
            response.statusCode = 503
            return void response.end()
          }
          response.setHeader('content-type', 'application/json')
          response.end(JSON.stringify(reply))
        })
      })
    },
  }
  return { ...here, plugin }
}
