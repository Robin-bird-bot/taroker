import { lazy, Suspense, useEffect } from 'react'
import { Backdrop } from './door/Backdrop'
import { Front } from './door/Front'
import { Gallery } from './door/Gallery'
import { Modes } from './door/Modes'
import { WhatIsNew } from './door/WhatIsNew'
import { Room } from './door/Room'
import { Settings } from './door/Settings'
import { Shop } from './shop/Shop'
import { Soon } from './door/Soon'
import { Tables } from './door/Tables'
import { You } from './door/You'
import { enter, leaveRoom } from './online'
import { Bounties } from './profile/Bounties'
import { Decks } from './profile/Decks'
import { Friends } from './profile/Friends'
import { RibbonHere } from './profile/RibbonHere'
import { ProfilePage } from './profile/ProfilePage'
import { Stats } from './profile/Stats'
import { Gate, useGate, Who } from './profile/Who'
import { ReportFlag, ReportWindow } from './report/Report'
import { goBack, useRoute } from './router'
import { TarokerGame } from './taroker/TarokerGame'
import { WarotGame } from './warot/WarotGame'

// Test pages: every card at every size, and the fan with any hand. They only exist while developing, never in the finished build.
const checks = import.meta.env.DEV
  ? { cards: lazy(() => import('./dev/CardCheck')), fan: lazy(() => import('./dev/FanCheck')) }
  : null

function Screen() {
  const route = useRoute()
  // The address says which room this device is in. Going anywhere else leaves it.
  const id = route.screen === 'room' ? route.id : null
  useEffect(() => {
    if (id) enter(id)
    else leaveRoom()
  }, [id])
  const shut = useGate()
  const Check = checks && (location.hash === '#/check' ? checks.cards : location.hash.startsWith('#/check/fan') ? checks.fan : null)
  if (Check) {
    return (
      <Suspense>
        <Check />
      </Suspense>
    )
  }
  // The first screen has its own way to ask.
  if (shut?.username && route.screen !== 'menu' && route.screen !== 'who') return <Gate place={shut} />
  switch (route.screen) {
    // One and the same screen, so that the first one can turn into a menu and back.
    case 'menu':
    case 'game':
      return <Front game={route.screen === 'game' ? route.game : null} />
    case 'who':
      return <Who />
    case 'profile':
      return <ProfilePage key={route.username} game={route.game} username={route.username} />
    case 'friends':
      return <Friends game={route.game} door={route.door} onBack={() => goBack({ screen: 'game', game: route.game })} />
    case 'you':
      return <You game={route.game} />
    case 'tables':
      return <Tables game={route.game} door={route.door} />
    case 'play':
      return route.game === 'taroker' ? <TarokerGame setup={route.setup} /> : <WarotGame setup={route.setup} />
    case 'cards':
      return <Gallery game={route.game} set={route.set} cardId={route.card} />
    case 'settings':
      return <Settings game={route.game} />
    case 'shop':
      return <Shop game={route.game} />
    case 'news':
      return <WhatIsNew game={route.game} />
    case 'modes':
      return <Modes game={route.game} who={route.who} />
    case 'bounties':
      return <Bounties game={route.game} />
    case 'leaders':
      return <Soon game={route.game} name="Leaderboard" picture="crown" note="Opens with Ranked" />
    case 'decks':
      return <Decks game={route.game} onBack={() => goBack({ screen: 'game', game: route.game })} />
    case 'stats':
      return <Stats game={route.game} />
    case 'room':
      return <Room id={route.id} page={route.page} username={route.username} />
  }
}

export function App() {
  return (
    <div className="app">
      <Backdrop />
      <Screen />
      <ReportFlag />
      <RibbonHere />
      <ReportWindow />
    </div>
  )
}
