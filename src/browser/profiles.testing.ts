import type { Plugin } from 'vite'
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
  const plugin: Plugin = {
    name: 'profiles-here',
    configurePreviewServer({ middlewares }) {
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
