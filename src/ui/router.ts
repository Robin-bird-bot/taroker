import { useSyncExternalStore } from 'react'
import { GAMES, type Game } from '../data'

/** Every screen has its own address after the #, so the phone's back gesture works. */
export type CardSet = 'tarots' | 'playing'
export type Route =
  | { screen: 'menu' }
  | { screen: 'settings' }
  | { screen: 'play'; game: Game }
  | { screen: 'cards'; game: Game; set: CardSet; card?: string }

const isGame = (value?: string): value is Game => GAMES.includes(value as Game)

export function parseRoute(hash: string): Route {
  const [screen, game, set, card] = hash.replace(/^#?\/?/, '').split('/')
  if (screen === 'settings') return { screen }
  if (screen === 'play' && isGame(game)) return { screen, game }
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
  if (route.screen === 'settings') return '#/settings'
  if (route.screen === 'play') return `#/play/${route.game}`
  return ['#/cards', route.game, route.set, route.card].filter(Boolean).join('/')
}

const listeners = new Set<() => void>()
/** How many screens deep we are inside the game. Zero means "back" would leave the site. */
const depth = (): number => history.state?.depth ?? 0

export function go(route: Route, { replace = false } = {}) {
  const state = { depth: replace ? depth() : depth() + 1 }
  if (replace) history.replaceState(state, '', routePath(route))
  else history.pushState(state, '', routePath(route))
  listeners.forEach((listener) => listener())
}

/** Goes back a screen, or to `parent` when this screen was opened straight from a link. */
export function goBack(parent: Route) {
  if (depth() > 0) history.back()
  else go(parent, { replace: true })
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
