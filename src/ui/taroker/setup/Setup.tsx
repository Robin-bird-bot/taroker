import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { RITUALS, TAROTS } from '../../../data'
import { STANDARD, type GameSettings } from '../../../games/taroker/settings'
import { Card } from '../../cards/Card'
import { BackButton, Night, PageBox } from '../../door/Night'
import { level, move } from '../../feel/run'
import { drawOutline } from '../../feel/sky'
import { sound } from '../../feel/sound'
import { go, goBack, goOn, type RoomPage, type Route, type SetupPage } from '../../router'
import { resetComputers, useMyPeople } from '../../table/people'
import { Portrait } from '../../table/Portrait'
import type { Screen, Shape } from '../../table/screen'
import { Star } from '../../table/Star'
import { RitualItem } from '../layouts/Rituals'
import { newGame, useCanContinue } from '../store'
import { skyCard } from '../words'
import { choose, chooseSeats, chosen, NORMAL, useChosen } from './chosen'
import { PlayersPage, RitualsPage, RulesPage, TarotsPage } from './pages'
import { SkyPage } from './SkyPage'

/*
 * Before a game: six windows over the night sky. Each opens its own page, and Ready begins the game. A game that
 * is going on waits behind it until then.
 */

interface Window {
  id: SetupPage | 'ready'
  name: string
  color: string
}
const WINDOWS: Window[] = [
  { id: 'players', name: 'Players', color: '#e8843c' },
  { id: 'rules', name: 'Game Rules', color: '#f2b632' },
  { id: 'tarots', name: 'Tarots', color: '#d9554a' },
  { id: 'rituals', name: 'Rituals', color: '#9a5fe0' },
  { id: 'sky', name: 'Constellations', color: '#6f8fe8' },
  { id: 'ready', name: 'Ready', color: '#3fc79a' },
]
const PAGES: Record<SetupPage, (props: { screen: Screen }) => ReactNode> = { players: PlayersPage, rules: RulesPage, tarots: TarotsPage, rituals: RitualsPage, sky: SkyPage }
/** Which settings each page is about. */
const ABOUT: Record<SetupPage, (keyof GameSettings)[]> = {
  players: [],
  rules: ['wins', 'lastRound', 'hands', 'discards', 'handSize', 'timer'],
  tarots: ['burdens', 'tarots'],
  rituals: ['rituals', 'ritualsOff', 'picks', 'picksAfterLoss', 'places', 'locked'],
  sky: ['sky'],
}
/** In a room the settings are for its next game, and Ready is a button of the room. Only the host can change anything. */
export interface SetupRoom {
  id: string
  isHost: boolean
}
export function Setup({ page, room }: { page: SetupPage | null; room?: SetupRoom }) {
  const isGoing = useCanContinue()
  const all: Route = room ? { screen: 'room', id: room.id, page: 'all' } : { screen: 'play', game: 'taroker', setup: 'all' }
  const back = () => goBack(page ? all : room ? { screen: 'room', id: room.id } : isGoing ? { screen: 'play', game: 'taroker' } : { screen: 'game', game: 'taroker' })
  const windows = useRef<HTMLDivElement>(null)
  const leaving = useRef(false)
  const start = () => {
    if (leaving.current) return
    leaving.current = true
    sound.pick(6)
    const begin = () => {
      const { seats, settings } = chosen()
      newGame(seats - 1, settings)
      goOn({ screen: 'play', game: 'taroker' })
    }
    const room = windows.current?.closest('.table-room')
    if (level() && room) move(room, [{ opacity: 1 }, { opacity: 0 }], 260, { easing: 'steps(6)', fill: 'forwards' }).onfinish = begin
    else begin()
  }
  return (
    <Night title={room ? 'Settings of this table' : 'A new game of Taroker'} game="taroker" hasRing={false} onBack={back} className={room && !room.isHost ? 'look' : ''}>
      {(screen) =>
        page ? (
          <Page key={page} page={page} screen={screen} onBack={back} />
        ) : (
          <>
            <BackButton onBack={back} />
            <Windows
              list={windows}
              windows={room ? WINDOWS.filter(({ id }) => id !== 'players' && id !== 'ready') : WINDOWS}
              shape={screen.shape}
              onOpen={(id) => {
                if (id === 'ready') return start()
                sound.pick(3)
                go(room ? { screen: 'room', id: room.id, page: id as RoomPage } : { screen: 'play', game: 'taroker', setup: id })
              }}
            />
          </>
        )
      }
    </Night>
  )
}

function Windows({ list, windows, shape, onOpen }: { windows: Window[]; list: RefObject<HTMLDivElement | null>; shape: Shape; onOpen: (id: Window['id']) => void }) {
  // They slide in from both sides, one after another.
  useLayoutEffect(() => {
    if (!level()) return
    ;[...list.current!.children].forEach((each, i) =>
      move(each, [{ opacity: 0, translate: `${i % 2 ? 4 : -4}vw 0` }, { opacity: 1, translate: '0 0' }], 190, { delay: i * 35, fill: 'backwards', easing: 'steps(6)' }),
    )
  }, [])
  return (
    <div ref={list} className="setup-windows">
      {windows.map(({ id, name, color }) => (
        <button key={id} className={`setup-window ${id}`} style={{ '--c': color } as CSSProperties} onClick={() => onOpen(id)}>
          <b>{name}</b>
          <span aria-hidden="true">
            <Pictures of={id} shape={shape} />
          </span>
        </button>
      ))}
    </div>
  )
}

const FEW_TAROTS = [1, 10, 13, 16, 17, 18, 19].map((number) => TAROTS.taroker[number])
const FEW_RITUALS = [61, 50, 85, 237, 39, 97].map((id) => RITUALS.find((ritual) => ritual.id === id)!)
const FEW_SKIES = (['leo', 'orion', 'scorpius'] as const).map(skyCard)

/** What a window shows beside its name. */
function Pictures({ of, shape }: { of: Window['id']; shape: Shape }) {
  const { seats, settings } = useChosen()
  const people = useMyPeople()
  const isWide = shape === 'computer'
  switch (of) {
    case 'players':
      // You are last at the table.
      return [...people.slice(1, seats), people[0]].map((person) => <Portrait key={person.color} person={person} />)
    case 'rules':
      return Array.from({ length: Math.min(5, settings.wins) }, (_, i) => <Star key={i} on />)
    case 'tarots':
      return FEW_TAROTS.map((tarot, i) => (
        <span key={tarot.id} className="setup-card" style={{ rotate: `${(i - 3) * 2.5}deg`, translate: `0 ${Math.abs(i - 3) * 3}%` }}>
          <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="taroker" showText={false} decorative />
        </span>
      ))
    case 'rituals':
      return FEW_RITUALS.slice(0, isWide ? 6 : 5).map((ritual, i) => (
        <span key={ritual.id} className="setup-item" style={{ animationDelay: `${i * -700}ms` }}>
          <RitualItem ritual={ritual} />
        </span>
      ))
    case 'sky':
      return FEW_SKIES.slice(0, isWide ? 3 : 2).map((sky) => <Outline key={sky.id} sky={sky} />)
    case 'ready':
      return null
  }
}
function Outline({ sky }: { sky: (typeof FEW_SKIES)[number] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => drawOutline(canvas.current!, sky, 40), [sky])
  return <canvas ref={canvas} className="px" />
}

function Page({ page, screen, onBack }: { page: SetupPage; screen: Screen; onBack: () => void }) {
  const Contents = PAGES[page]
  const { name, color } = WINDOWS.find(({ id }) => id === page)!
  /** Starting over also closes whatever is open on the page. */
  const [resets, setResets] = useState(0)
  const reset = () => {
    sound.coin()
    setResets(resets + 1)
    if (page === 'players') {
      chooseSeats(NORMAL.seats)
      resetComputers()
    }
    choose(Object.fromEntries(ABOUT[page].map((setting) => [setting, STANDARD[setting]])))
  }
  const again = (
    <button className="setup-reset" onClick={reset}>
      Reset
    </button>
  )
  return (
    <PageBox name={name} color={color} className={page} onBack={onBack} right={again}>
      <Contents key={resets} screen={screen} />
    </PageBox>
  )
}
