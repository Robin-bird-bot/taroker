/*
 * Only for notifications. It never answers for a page or a file, so it cannot hold back a new version of the game.
 * What arrives is empty: with its own key the device asks the server what there is. docs/PROFILES.md, "Notifications"
 */
const at = (path) => new URL(path, self.registration.scope).href
const ask = async (path, body = {}) => {
  const answer = await fetch(at(`api/profile/push${path}`), { method: 'POST', body: JSON.stringify(body), credentials: 'same-origin' })
  if (!answer.ok) throw new Error(`The server said ${answer.status}.`)
  return answer.json()
}
/** In words, and where a tap leads to. */
const wordsFor = (news) =>
  news.kind === 'week'
    ? { title: 'New weekly bounties', body: 'For Taroker and Warot, until next Sunday.', tag: 'week', to: '#/bounties/taroker' }
    : { title: `${(news.face && news.face.name) || `@${news.username}`} is online`, body: `@${news.username}`, tag: `friend ${news.username}`, to: '#/friends/taroker' }

async function show() {
  let all = []
  try {
    all = (await ask('/news')).news.map(wordsFor)
  } catch {
    // No connection. Something has to be shown all the same, or the phone takes the permission away.
  }
  if (all.length === 0) all = [{ title: 'Taroker & Warot', body: 'Something new is waiting for you.', tag: 'something', to: '#/' }]
  for (const { title, body, tag, to } of all) await self.registration.showNotification(title, { body, tag, icon: at('icon-192.png'), data: { to } })
}
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('push', (event) => event.waitUntil(show()))

/** To the game, if it is open somewhere, or else in a new window. The game knows by itself whether it can leave what it is doing. */
async function open(to) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const [there] = windows.filter(({ url }) => url.startsWith(self.registration.scope))
  if (!there) return self.clients.openWindow(at(`./${to}`))
  there.postMessage({ to })
  return there.focus()
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(open((event.notification.data && event.notification.data.to) || '#/'))
})

/** The browser gives the device another address now and then. */
self.addEventListener('pushsubscriptionchange', (event) => {
  const { oldSubscription: old, newSubscription } = event
  const move = async () => {
    const next = newSubscription || (old && (await self.registration.pushManager.subscribe(old.options)))
    if (old && next) await ask('/moved', { old: old.endpoint, address: next.endpoint })
  }
  event.waitUntil(move().catch(() => {}))
})
