/*
 * The Worker behind the address `multiplayer.taroker.workers.dev`. It holds the app, and passes everything for the server on to
 * the other Worker, `taroker`, where the rooms are: `index.ts`. So the rooms did not have to move when the address changed.
 * How to put both online: docs/ONLINE.md.
 */

interface Env {
  SERVER: Fetcher
}

export default { fetch: (request: Request, { SERVER }: Env): Promise<Response> => SERVER.fetch(request) }
