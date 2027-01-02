/* The line to the server for everything about profiles. */

/** How long an answer may take. */
const SLOW = 12_000
/** The page on GitHub has no server, and neither has the app while it is being built. There the device answers by itself. */
export const hasServer = typeof location !== 'undefined' && !import.meta.env.DEV && !location.hostname.endsWith('.github.io')

/** The server cannot make anything of it, and never will. */
export class Nonsense extends Error {}
/** This device may not do that: it was signed out, or the passcode is asked for first. */
export class NotYours extends Error {}
export async function post<Answer>(path: string, body: unknown): Promise<Answer> {
  const response = await fetch(new URL(`./api/profile${path}`, document.baseURI), { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(SLOW) })
  if (response.status === 400) throw new Nonsense()
  if (response.status === 403) throw new NotYours()
  if (!response.ok) throw new Error(`The server said ${response.status}.`)
  return response.json() as Promise<Answer>
}
