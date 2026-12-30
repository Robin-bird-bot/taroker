import { useSyncExternalStore } from 'react'
import { GAMES, type Game } from '../data'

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

const isGame = (value?: string): value is Game => GAMES.includes(value as Game)

export function parseRoute(hash: string): Route {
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

export function routePath(route: Route): string {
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
  const state = { depth: replace ? depth() : depth() + 1, from: replace ? history.state?.from : location.hash }
  if (replace) history.replaceState(state, '', routePath(route))
  else history.pushState(state, '', routePath(route))
  listeners.forEach((listener) => listener())
}

/** Goes back a screen, or to `parent` when this screen was opened straight from a link. */
export function goBack(parent: Route) {
  if (depth() > 0) history.back()
  else go(parent, { replace: true })
}

/** Leaves this screen for good. When the next one is the one we came from, that is one step back, so that no screen is there twice. */
export function goOn(route: Route) {
  if (depth() > 0 && history.state.from === routePath(route)) history.back()
  else go(route, { replace: true })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, () => location.hash))
