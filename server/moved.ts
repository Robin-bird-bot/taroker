/*
 * The game moved on 1 January 2027, from `taroker.taroker.workers.dev` to `multiplayer.taroker.workers.dev`. Whoever still opens
 * the old address is brought to the new one, to the same table, and what their browser kept there comes along:
 * `public/move-in.html` takes it in. A browser would not show it to another address by itself.
 */

const OLD = /^taroker\./

/** Where a page that somebody opens is now. Null if it has not moved. */
export function newHome(request: Request): string | null {
  const { protocol, host } = new URL(request.url)
  return request.method === 'GET' && OLD.test(host) ? `${protocol}//${host.replace(OLD, 'multiplayer.')}` : null
}

export const moving = (home: string) =>
  new Response(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#17131c">
<title>Taroker &amp; Warot</title>
<style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; text-align: center; background: #17131c; color: #e8dfc8; font: 18px/1.6 Georgia, serif }
a { color: #e7b84b }
iframe { display: none }
</style>
<p>The game has a new address.<br><a href="${home}/">${new URL(home).host}</a></p>
<script>
const home = ${JSON.stringify(home)}
const go = () => location.replace(home + location.pathname + location.search + location.hash)
const all = (storage) => { try { return { ...window[storage] } } catch { return {} } }
addEventListener('message', ({ origin, data, source }) => {
  if (origin !== home) return
  if (data === 'ready') source.postMessage({ local: all('localStorage'), session: all('sessionStorage') }, home)
  if (data === 'done') go()
})
const frame = document.createElement('iframe')
frame.src = home + '/move-in.html'
document.body.append(frame)
// Without their things is better than not at all.
setTimeout(go, 6000)
</script>
</html>
`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )
