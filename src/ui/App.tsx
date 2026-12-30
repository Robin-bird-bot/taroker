import { lazy, Suspense } from 'react'
import { How } from './door/How'
import { Join } from './door/Join'
import { You } from './door/You'
import { Gallery } from './Gallery'
import { MainMenu } from './MainMenu'
import { useRoute } from './router'
import { SettingsScreen } from './SettingsScreen'
import { TarokerGame } from './taroker/TarokerGame'
import { WarotGame } from './warot/WarotGame'

// Test pages: every card at every size, and the fan with any hand. They only exist while developing, never in the finished build.
const checks = import.meta.env.DEV
  ? { cards: lazy(() => import('./dev/CardCheck')), fan: lazy(() => import('./dev/FanCheck')) }
  : null

function Screen() {
  const route = useRoute()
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
      return <How game={route.game} onFriends={() => {}} />
    case 'you':
      return <You />
    case 'join':
      return <Join onCode={async () => 'There is no such room'} />
    case 'play':
      return route.game === 'taroker' ? <TarokerGame setup={route.setup} /> : <WarotGame />
    case 'cards':
      return <Gallery game={route.game} set={route.set} cardId={route.card} />
    case 'settings':
      return <SettingsScreen />
  }
}

export function App() {
  return (
    <div className="app">
      <Screen />
    </div>
  )
}
