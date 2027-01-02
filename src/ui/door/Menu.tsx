import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { TAROTS, type Game } from '../../data'
import { nameOf } from '../../engine/people'
import { asset } from '../assets'
import { sound } from '../feel/sound'
import { openTables } from '../lobby'
import { makeRoom, NO_SERVER } from '../online'
import { go, type Route } from '../router'
import { forgetDropped, useDroppedSaves } from '../saves'
import { Panel } from '../table/Panel'
import { COLORS, rollComputers, useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import * as taroker from '../taroker/store'
import { newOpponents } from '../warot/opponents'
import * as warot from '../warot/store'
import * as tournament from '../warot/tournament/store'
import { SPOTS } from './Backdrop'
import { Logo, wholePixels } from './Front'
import { BackButton } from './Night'

/** Moon and Sun, Death and Chariot. */
const CARDS: Record<Game, [alone: number, together: number]> = { taroker: [18, 19], warot: [13, 7] }

const MORE: { name: string; picture: 'gallery' | 'stats' | 'bag' | 'gear'; to: (game: Game) => Route }[] = [
  { name: 'Gallery', picture: 'gallery', to: (game) => ({ screen: 'cards', game, set: 'tarots' }) },
  { name: 'Stats', picture: 'stats', to: (game) => ({ screen: 'stats', game }) },
  { name: 'Shop', picture: 'bag', to: (game) => ({ screen: 'shop', game }) },
  { name: 'Settings', picture: 'gear', to: (game) => ({ screen: 'settings', game }) },
]

/** Where everything is, in u. */
function placesIn({ shape, u, full: width, height }: Screen) {
  const isUpright = shape === 'upright'
  const isSideways = shape === 'sideways'
  /** The edge of the table your character sits behind. */
  const edge = height * SPOTS[shape].base
  const pixel = wholePixels(((isUpright ? Math.min(43, height * 0.37) : isSideways ? 26.5 : 41.5) * u) / 88)
  const hero = { width: (102 * pixel) / u, height: (88 * pixel) / u }
  const card = isUpright ? Math.min(20.5, (height * 0.365 - 14.6) / 1.5) : isSideways ? 17.4 : 28
  /** From the middle to each card. */
  const gap = isUpright ? 1.8 : hero.width / 2 + (isSideways ? 5 : 5.5)
  return {
    edge, hero, card, pixel,
    title: { top: height * (isUpright ? 0.055 : isSideways ? 0.035 : 0.05), pixel: wholePixels((isUpright ? Math.min(width / 270, (height * 0.104) / 56) : height / (isSideways ? 250 : 300)) * u) },
    plate: edge + (isUpright ? 1.6 : isSideways ? 1.3 : 2),
    cardTop: height * (isUpright ? 0.605 : 0.27),
    cardLeft: [width / 2 - gap - card, width / 2 + gap],
  }
}
const units = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** The main menu of a game: your own character behind a table, and two large Tarot cards to choose from. */
export function Menu({ game, screen, onBack }: { game: Game; screen: Screen; onBack: () => void }) {
  const [you] = useMyPeople()
  const [isAsking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const [isBusy, setBusy] = useState(false)
  const isHere = useRef(true)
  const droppedSaves = useDroppedSaves()
  const dropped = droppedSaves.includes(game) || (game === 'warot' && droppedSaves.includes('tournament'))
  const areGoing = { taroker: taroker.useCanContinue(), warot: [warot.useCanContinue(), tournament.useCanContinue()].some(Boolean) }
  const canContinue = areGoing[game]
  const { edge, hero, card, title, plate, cardTop, cardLeft } = placesIn(screen)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
      // The message has been read once this screen is left.
      forgetDropped()
    }
  }, [])
  const toYou = () => {
    sound.pick(3)
    go({ screen: 'you', game })
  }
  const newGame = () => {
    // Taroker has settings to choose first, and Warot a table. The last game goes on until the new one begins.
    if (game === 'taroker') rollComputers()
    else newOpponents()
    go({ screen: 'play', game, setup: 'all' })
  }
  const alone = () => {
    sound.pick(3)
    if (canContinue) setAsking(true)
    else newGame()
  }
  /** To the open tables. With none of them open there is nothing to choose from, so a new one is made at once. */
  const together = async () => {
    if (isBusy) return
    sound.pick(3)
    setNote('')
    setBusy(true)
    const tables = await openTables(game)
    const id = tables?.length === 0 ? await makeRoom(game) : null
    if (!isHere.current) return
    setBusy(false)
    if (id) {
      sound.pick(6)
      go({ screen: 'room', id })
    } else if (tables?.length) go({ screen: 'tables', game })
    else {
      sound.drop()
      setNote(NO_SERVER)
    }
  }
  const face = (number: number) => <img src={asset(TAROTS[game][number].art)} alt="" draggable={false} />
  const cards = [
    { name: 'Singleplayer', onClick: alone },
    { name: 'Multiplayer', onClick: () => void together() },
  ]
  return (
    <div className="menu" style={{ '--c': COLORS[you.color] } as CSSProperties}>
      <BackButton onBack={onBack} />
      <span className="logo-place" style={{ left: '50%', top: units(title.top) }}>
        <Logo game={game} pixel={title.pixel} />
      </span>
      <button className="hero" onClick={toYou} aria-label="Your name and character" style={{ left: `calc(50% - ${units(hero.width / 2)})`, top: units(edge - hero.height) }}>
        <Sitter person={you} tall={hero.height} u={screen.u} />
      </button>
      <div className="menu-table" style={{ top: units(edge) }} />
      <button className="plate" onClick={toYou} style={{ top: units(plate) }}>
        <b>{nameOf(you)}</b>
        <PixelPicture name="pen" />
      </button>
      {cards.map(({ name, onClick }, i) => (
        <button
          key={name}
          className={`menu-card ${i === 1 && isBusy ? 'busy' : ''}`}
          style={{ left: units(cardLeft[i]), top: units(cardTop), width: units(card), '--card': card } as CSSProperties}
          onClick={onClick}
          onPointerEnter={(event) => event.pointerType === 'mouse' && sound.pick(2)}
        >
          {face(CARDS[game][i])}
          <b>{name}</b>
        </button>
      ))}
      <nav className="menu-more">
        {MORE.map(({ name, picture, to }) => (
          <button
            key={name}
            onClick={() => {
              sound.pick(3)
              go(to(game))
            }}
          >
            <PixelPicture name={picture} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      {(note || dropped) && (
        <p className="menu-note" role="status">
          {note || 'Your saved game was from an older version and could not be kept.'}
        </p>
      )}
      {isAsking && (
        <Panel label="Singleplayer" screen={screen} onClose={() => setAsking(false)} className="leave-panel">
          <h2>Singleplayer</h2>
          <p>A game is still going on.</p>
          <div>
            <button className="tb go named" onClick={() => (sound.pick(3), go({ screen: 'play', game }))}>
              Continue
            </button>
            <button className="tb named" onClick={() => (sound.pick(3), newGame())}>
              New Game
            </button>
          </div>
        </Panel>
      )}
    </div>
  )
}
