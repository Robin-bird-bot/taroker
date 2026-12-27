import { lazy, Suspense } from 'react'
import { ComingSoon } from './ComingSoon'
import { Gallery } from './Gallery'
import { MainMenu } from './MainMenu'
import { RotateNotice } from './RotateNotice'
import { useRoute } from './router'
import { SettingsScreen } from './SettingsScreen'
import { TarokerGame } from './taroker/TarokerGame'

// A test page with every card at every size. Only exists while developing, never in the finished build.
const CardCheck = import.meta.env.DEV ? lazy(() => import('./dev/CardCheck')) : null

function Screen() {
  const route = useRoute()
  if (CardCheck && location.hash === '#/check') {
    return (
      <Suspense>
        <CardCheck />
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
    <>
      <div className="app">
        <Screen />
      </div>
      <RotateNotice />
    </>
  )
}
