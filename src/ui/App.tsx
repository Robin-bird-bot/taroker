import { lazy, Suspense } from 'react'
import { ComingSoon } from './ComingSoon'
import { Gallery } from './Gallery'
import { MainMenu } from './MainMenu'
import { useRoute } from './router'
import { SettingsScreen } from './SettingsScreen'
import { TarokerGame } from './taroker/TarokerGame'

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
    case 'play':
      return route.game === 'taroker' ? <TarokerGame /> : <ComingSoon game={route.game} />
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
