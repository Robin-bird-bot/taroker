import { useSyncExternalStore } from 'react'
import { GAMES, type Game } from '../data'
import { isRoomId } from '../online/messages'
import { isUsername } from '../profile/usernames'

/** Every screen has its own address after the #, so the phone's back gesture works. */
/** The tabs of each game's gallery. */
export const CARD_SETS = {
  taroker: ['tarots', 'burdens', 'rituals', 'constellations', 'playing'],
  warot: ['tarots', 'perks', 'spells', 'items', 'spoils', 'packs', 'playing'],
} as const
export type CardSet = (typeof CARD_SETS)[Game][number]
export const SETUP_PAGES = { taroker: ['players', 'rules', 'tarots', 'rituals', 'sky'], warot: ['rules', 'tarots', 'perks', 'spells', 'auction', 'fields'] } as const
/** The pages of Taroker's settings, and those of Warot's. */
export type SetupPage = (typeof SETUP_PAGES)['taroker'][number]
export type WarotPage = (typeof SETUP_PAGES)['warot'][number]
export const isPageOf = <Of extends Game>(game: Of, page?: string): page is (typeof SETUP_PAGES)[Of][number] => (SETUP_PAGES[game] as readonly string[]).includes(page ?? '')
export type Route =
  /** The first screen, with both games. */
  | { screen: 'menu' }
  /** Which profile plays. */
  | { screen: 'who' }
  /** The profile page: your own, or that of somebody with this username. */
  | { screen: 'profile'; game: Game; username?: string }
  /** The main menu of one game. */
  | { screen: 'game'; game: Game }
  /** Your name and character. The game only gives the window its colours, and a place to go back to. */
  | { screen: 'you'; game: Game }
  /** The open tables of a game. With `door`, the password of one of them is asked for. */
  | { screen: 'tables'; game: Game; door?: string }
  /** How the game looks and sounds, and the shop. Like in "You", the game gives the window its colours. */
  | { screen: 'settings' | 'shop' | 'stats' | 'bounties' | 'leaders' | 'decks'; game: Game }
  /** Your friends. With `door`, the password of the table that this one is at is asked for. */
  | { screen: 'friends'; game: Game; door?: string }
  /** What is new in every version. From a main menu it has the colours of its game. */
  | { screen: 'news'; game?: Game }
  /** What to play, before a game alone or with friends. */
  | { screen: 'modes'; game: Game; who: 'alone' | 'friends' }
  /** With `setup`, what comes before a new game: Taroker's settings, all windows or the page of one of them, or the table for Warot, whose settings open from there. */
  | { screen: 'play'; game: 'taroker'; setup?: SetupPage | 'all' }
  | { screen: 'play'; game: 'warot'; setup?: WarotPage | 'settings' | 'all' }
  | { screen: 'cards'; game: Game; set: CardSet; card?: string }
  /** A table with others has an address of its own, `/t/m4kq7wd2xv`, which is what its link and its QR code lead to. `page` is what is open in it. */
  | { screen: 'room'; id: string; page?: RoomPage; username?: string }
/** Your name and character, your decks, your friends, the profile of somebody with this username, or the settings of its game. */
export type RoomPage = 'you' | 'decks' | 'friends' | 'profile' | 'all' | Exclude<SetupPage, 'players'> | WarotPage

const isGame = (value?: string): value is Game => GAMES.includes(value as Game)

type Screen = Exclude<Route, { screen: 'room' }>
/** Pages of which each game has one, with nothing more to say about them. */
const PLAIN = ['game', 'you', 'settings', 'shop', 'stats', 'bounties', 'leaders', 'decks'] as const
export function parseRoute(hash: string): Screen {
  const [screen, game, set, card] = hash.replace(/^#?\/?/, '').split('/')
  if (isGame(game)) for (const each of PLAIN) if (screen === each) return { screen: each, game }
  if (screen === 'who') return { screen }
  if (screen === 'profile' && isGame(game)) return { screen, game, ...(isUsername(set) && { username: set }) }
  if (screen === 'friends' && isGame(game)) return { screen, game, ...(isUsername(set) && { door: set }) }
  if (screen === 'news') return { screen, ...(isGame(game) && { game }) }
  if (screen === 'modes' && isGame(game)) return { screen, game, who: set === 'friends' ? set : 'alone' }
  if (screen === 'tables' && isGame(game)) return { screen, game, ...(set ? { door: set } : {}) }
  if (screen === 'play' && game === 'taroker') return { screen, game, ...(set === 'setup' && { setup: isPageOf(game, card) ? card : 'all' }) }
  if (screen === 'play' && game === 'warot') return { screen, game, ...(set === 'setup' && { setup: isPageOf(game, card) || card === 'settings' ? card : 'all' }) }
  if (screen === 'cards' && isGame(game)) return { screen, game, set: CARD_SETS[game].find((each) => each === set) ?? 'tarots', ...(card ? { card } : {}) }
  return { screen: 'menu' }
}

/** The table in an address such as `/t/m4kq7wd2xv`. */
export function roomIn(path: string): string | null {
  const id = path.match(/\/t\/([^/]+)\/?$/)?.[1].toLowerCase()
  return id && isRoomId(id) ? id : null
}
const roomRoute = (id: string, hash: string): Route => {
  const [screen, page] = hash.replace(/^#?\/?/, '').split('/')
  if (screen === 'you' || screen === 'decks' || screen === 'friends') return { screen: 'room', id, page: screen }
  if (screen === 'profile' && isUsername(page)) return { screen: 'room', id, page: screen, username: page }
  if (screen === 'settings') return { screen: 'room', id, page: (isPageOf('taroker', page) && page !== 'players') || isPageOf('warot', page) ? page : 'all' }
  return { screen: 'room', id }
}
/** The route of a whole address. */
export function routeAt({ pathname, hash }: { pathname: string; hash: string }): Route {
  const id = roomIn(pathname)
  return id ? roomRoute(id, hash) : parseRoute(hash)
}
/** From the folder the app is in: see `<base>` in index.html. The part before the # is only different for a table. */
export const addressOf = (route: Route) =>
  route.screen !== 'room' ? `./${routePath(route)}` : `./t/${route.id}${route.page ? `#/${inRoom(route.page, route.username)}` : ''}`
const inRoom = (page: RoomPage, username?: string) => (page === 'you' || page === 'decks' || page === 'friends' ? page : page === 'profile' ? `profile/${username}` : page === 'all' ? 'settings' : `settings/${page}`)

export function routePath(route: Screen): string {
  if (route.screen === 'menu') return '#/'
  if (route.screen === 'who') return '#/who'
  if (route.screen === 'profile') return ['#/profile', route.game, route.username].filter(Boolean).join('/')
  if (route.screen === 'friends') return ['#/friends', route.game, route.door].filter(Boolean).join('/')
  if (route.screen === 'news') return ['#/news', route.game].filter(Boolean).join('/')
  if (route.screen === 'modes') return `#/modes/${route.game}/${route.who}`
  if (route.screen === 'tables') return ['#/tables', route.game, route.door].filter(Boolean).join('/')
  if (route.screen === 'play') return ['#/play', route.game, route.setup && 'setup', route.setup !== 'all' && route.setup].filter(Boolean).join('/')
  if (route.screen !== 'cards') return `#/${route.screen}/${route.game}`
  const { game, set, card } = route
  return ['#/cards', game, set, card].filter(Boolean).join('/')
}

const listeners = new Set<() => void>()
/** The screens behind this one. With none, "back" would leave the site. */
const trail = (): string[] => history.state?.trail ?? []

export function go(route: Route, { replace = false } = {}) {
  const state = { trail: replace ? trail() : [...trail(), addressOf(routeAt(location))] }
  if (replace) history.replaceState(state, '', addressOf(route))
  else history.pushState(state, '', addressOf(route))
  listeners.forEach((listener) => listener())
}

/** Asks before the browser's own Back leaves a game with others. */
let ask: (() => void) | null = null
export function askFirst(question: () => void) {
  ask = question
  return () => void (ask = null)
}
/** Goes back a screen, or to `parent` when this screen was opened straight from a link. */
export function goBack(parent: Route) {
  ask = null
  if (trail().length > 0) history.back()
  else go(parent, { replace: true })
}

/** Leaves this screen for good. When we have come through the next one, that is so many steps back, so that no screen is there twice. */
export function goOn(route: Route) {
  ask = null
  const at = trail().lastIndexOf(addressOf(route))
  if (at >= 0) history.go(at - trail().length)
  else go(route, { replace: true })
}

function onPop() {
  if (ask && routeAt(location).screen !== 'room') {
    // The page stays where it was.
    history.forward()
    return ask()
  }
  listeners.forEach((listener) => listener())
}

export const routeNow = () => routeAt(location)
export const onRoute = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener('popstate', onPop)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('popstate', onPop)
  }
}

export function useRoute(): Route {
  const [pathname, hash] = useSyncExternalStore(onRoute, () => `${location.pathname} ${location.hash}`).split(' ')
  return routeAt({ pathname, hash })
}
