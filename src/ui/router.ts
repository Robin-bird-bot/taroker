import { useSyncExternalStore } from 'react'
import { GAMES, type Game } from '../data'
import { isCode } from '../online/messages'

/** Every screen has its own address after the #, so the phone's back gesture works. */
export type CardSet = 'tarots' | 'playing'
const SETUP_PAGES = ['players', 'rules', 'tarots', 'rituals', 'sky'] as const
export type SetupPage = (typeof SETUP_PAGES)[number]
export type Route =
  | { screen: 'menu' }
  /** Alone or with friends. */
  | { screen: 'how'; game: Game }
  /** Your name and character. */
  | { screen: 'you' }
  | { screen: 'join' }
  | { screen: 'settings' }
  /** With `setup`, Taroker's settings for a new game: all windows, or the page of one of them. */
  | { screen: 'play'; game: Game; setup?: SetupPage | 'all' }
  | { screen: 'cards'; game: Game; set: CardSet; card?: string }
  /** A room has an address of its own, `/KWTZ`, without a #, so that it can be read out. `page` is what is open in it. */
  | { screen: 'room'; code: string; page?: RoomPage }
/** Your name and character, or Taroker's settings. */
export type RoomPage = 'you' | 'all' | Exclude<SetupPage, 'players'>

const isGame = (value?: string): value is Game => GAMES.includes(value as Game)

type Screen = Exclude<Route, { screen: 'room' }>
export function parseRoute(hash: string): Screen {
  const [screen, game, set, card] = hash.replace(/^#?\/?/, '').split('/')
  if (screen === 'settings' || screen === 'you' || screen === 'join') return { screen }
  if (screen === 'how' && isGame(game)) return { screen, game }
  if (screen === 'play' && isGame(game)) return game === 'taroker' && set === 'setup' ? { screen, game, setup: SETUP_PAGES.find((page) => page === card) ?? 'all' } : { screen, game }
  if (screen === 'cards') {
    return {
      screen,
      game: isGame(game) ? game : 'taroker',
      set: set === 'playing' ? set : 'tarots',
      ...(card ? { card } : {}),
    }
  }
  return { screen: 'menu' }
}

/** The code in an address such as `/KWTZ`. */
export function codeIn(path: string): string | null {
  const code = path.slice(path.lastIndexOf('/') + 1).toUpperCase()
  return isCode(code) ? code : null
}
const roomRoute = (code: string, hash: string): Route => {
  const [screen, page] = hash.replace(/^#?\/?/, '').split('/')
  if (screen === 'you') return { screen: 'room', code, page: 'you' }
  if (screen === 'settings') return { screen: 'room', code, page: SETUP_PAGES.filter((each) => each !== 'players').find((each) => each === page) ?? 'all' }
  return { screen: 'room', code }
}
/** The route of a whole address. */
export function routeAt({ pathname, hash }: { pathname: string; hash: string }): Route {
  const code = codeIn(pathname)
  return code ? roomRoute(code, hash) : parseRoute(hash)
}
/** From wherever the page is now. The part before the # is only different for a room. */
export const addressOf = (route: Route) =>
  route.screen !== 'room' ? `./${routePath(route)}` : `./${route.code}${route.page ? `#/${route.page === 'you' ? 'you' : route.page === 'all' ? 'settings' : `settings/${route.page}`}` : ''}`

export function routePath(route: Screen): string {
  if (route.screen === 'menu') return '#/'
  if (route.screen === 'settings' || route.screen === 'you' || route.screen === 'join') return `#/${route.screen}`
  if (route.screen === 'how') return `#/how/${route.game}`
  if (route.screen === 'play') return ['#/play', route.game, route.setup && 'setup', route.setup !== 'all' && route.setup].filter(Boolean).join('/')
  return ['#/cards', route.game, route.set, route.card].filter(Boolean).join('/')
}

const listeners = new Set<() => void>()
/** How many screens deep we are inside the game. Zero means "back" would leave the site. */
const depth = (): number => history.state?.depth ?? 0

export function go(route: Route, { replace = false } = {}) {
  const state = { depth: replace ? depth() : depth() + 1, from: replace ? history.state?.from : addressOf(routeAt(location)) }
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
  if (depth() > 0) history.back()
  else go(parent, { replace: true })
}

/** Leaves this screen for good. When the next one is the one we came from, that is one step back, so that no screen is there twice. */
export function goOn(route: Route) {
  ask = null
  if (depth() > 0 && history.state.from === addressOf(route)) history.back()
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

const subscribe = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener('popstate', onPop)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('popstate', onPop)
  }
}

export function useRoute(): Route {
  const [pathname, hash] = useSyncExternalStore(subscribe, () => `${location.pathname} ${location.hash}`).split(' ')
  return routeAt({ pathname, hash })
}
