import { lazy, Suspense, useEffect } from 'react'
import type { Game } from '../data'
import { How } from './door/How'
import { Join } from './door/Join'
import { Room } from './door/Room'
import { You } from './door/You'
import { Gallery } from './Gallery'
import { MainMenu } from './MainMenu'
import { enter, joinRoom, leaveRoom, makeRoom } from './online'
import { go, useRoute } from './router'
import { SettingsScreen } from './SettingsScreen'
import { TarokerGame } from './taroker/TarokerGame'
import { WarotGame } from './warot/WarotGame'

// Test pages: every card at every size, and the fan with any hand. They only exist while developing, never in the finished build.
const checks = import.meta.env.DEV
  ? { cards: lazy(() => import('./dev/CardCheck')), fan: lazy(() => import('./dev/FanCheck')) }
  : null

/** Straight from the menu into a room that has just been made, or was found by its code. Says what went wrong. */
async function withFriends(game: Game): Promise<string | null> {
  const made = await makeRoom(game)
  return 'code' in made ? intoRoom(made.code) : made.problem
}
async function intoRoom(code: string): Promise<string | null> {
  const problem = await joinRoom(code)
  if (problem === null) go({ screen: 'room', code }, { replace: true })
  return problem
}

function Screen() {
  const route = useRoute()
  // The address says which room this device is in. Going anywhere else leaves it.
  const code = route.screen === 'room' ? route.code : null
  useEffect(() => {
    if (code) enter(code)
    else leaveRoom()
  }, [code])
  const Check = checks && (location.hash === '#/check' ? checks.cards : location.hash.startsWith('#/check/fan') ? checks.fan : null)
  if (Check) {
    return (
      <Suspense>
        <Check />
      </Suspense>
    )
  }
  switch (route.screen) {
    case 'menu':
      return <MainMenu />
    case 'how':
      return <How game={route.game} onFriends={withFriends} />
    case 'you':
      return <You />
    case 'join':
      return <Join onCode={intoRoom} />
    case 'play':
      return route.game === 'taroker' ? <TarokerGame setup={route.setup} /> : <WarotGame />
    case 'cards':
      return <Gallery game={route.game} set={route.set} cardId={route.card} />
    case 'settings':
      return <SettingsScreen />
    case 'room':
      return <Room code={route.code} page={route.page} onCode={intoRoom} />
  }
}

export function App() {
  return (
    <div className="app">
      <Screen />
    </div>
  )
}
