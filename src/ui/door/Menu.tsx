import { useEffect, useState, type CSSProperties } from 'react'
import { TAROTS, type Game } from '../../data'
import { nameOf } from '../../engine/people'
import { asset } from '../assets'
import { Dyed } from '../feel/dyes/Dyed'
import { lineOf } from '../feel/dyes/dyes'
import { sound } from '../feel/sound'
import { go, type Route } from '../router'
import { forgetDropped, useDroppedSaves } from '../saves'
import { toCollect } from '../../profile/bounties'
import { AskForName } from '../profile/AskForName'
import { useFriends } from '../profile/befriend'
import { hasServer, useProfile } from '../profile/store'
import { Tickets } from '../profile/Tickets'
import { Panel } from '../table/Panel'
import { useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait, Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import * as taroker from '../taroker/store'
import * as warot from '../warot/store'
import * as tournament from '../warot/tournament/store'
import { SPOTS } from './Backdrop'
import { Logo, wholePixels } from './Front'
import { NewMark } from './NewMark'
import { BackButton } from './Night'
import { VersionTag } from './WhatIsNew'

/** Moon and Sun, Death and Chariot. */
const CARDS: Record<Game, [alone: number, together: number]> = { taroker: [18, 19], warot: [13, 7] }

/** Each in a color of its own, with its picture from art/shop/tabs.png, in the same order. */
const MORE: { name: string; color: string; to: (game: Game) => Route }[] = [
  { name: 'Gallery', color: '#c99a3a', to: (game) => ({ screen: 'cards', game, set: 'tarots' }) },
  { name: 'Decks', color: '#4a7fd0', to: (game) => ({ screen: 'decks', game }) },
  { name: 'Stats', color: '#4fae6e', to: (game) => ({ screen: 'stats', game }) },
  { name: 'Shop', color: '#d8605a', to: (game) => ({ screen: 'shop', game }) },
  { name: 'Settings', color: '#8a98b0', to: (game) => ({ screen: 'settings', game }) },
]
/** How far down the top of each character is, in the 88 pixels of their picture, where their own square picture hangs over it. */
const TOPS = [12, 13, 6, 4, 4, 3, 20, 21, 4, 5, 10, 5, 3, 1, 7, 4, 6, 13, 5, 6, 6, 20]

/** Where everything is, in u. */
function placesIn({ shape, u, full: width, height }: Screen) {
  const isUpright = shape === 'upright'
  const isSideways = shape === 'sideways'
  /** The edge of the table your character sits behind. */
  const edge = height * SPOTS[shape].base
  const pixel = wholePixels(((isUpright ? Math.min(33, height * 0.262) : isSideways ? 26.5 : 34) * u) / 88)
  const hero = { width: (102 * pixel) / u, height: (88 * pixel) / u }
  /** From the middle to the buttons at the side of a sideways phone. */
  const room = width / 2 - 16.4
  const card = isUpright ? Math.min(20.5, (height * 0.365 - 18.4) / 1.5) : isSideways ? Math.min(17.4, room - hero.width / 2 - 1.5) : 28
  /** From the middle to each card. */
  const gap = isUpright ? 1.8 : isSideways ? Math.min(hero.width / 2 + 5, room - card) : hero.width / 2 + 5.5
  return {
    edge, hero, card, pixel,
    // On an upright phone it is below two rows of buttons.
    title: { top: isUpright ? Math.max(height * 0.118, 12.4) : height * (isSideways ? 0.035 : 0.05), pixel: wholePixels((isUpright ? Math.min(width / 270, (height * 0.104) / 56) : height / (isSideways ? 250 : 300)) * u) },
    /** A short phone has no room for the square picture over their head. It stands on the table beside them. */
    isBeside: isUpright && height < 98,
    plate: edge + (isUpright ? 1.6 : isSideways ? 1.3 : 2),
    cardTop: height * (isUpright ? 0.605 : 0.27),
    cardLeft: [width / 2 - gap - card, width / 2 + gap],
    /** One pixel of the small pictures on the buttons. */
    tab: wholePixels(isUpright ? (width * u * 0.117) / 26 : ((isSideways ? 4.1 : 6.6) * u) / 22),
  }
}
const units = (size: number) => `calc(${size.toFixed(3)} * var(--u))`

/** The main menu of a game: your own character behind a table, and two large Tarot cards to choose from. */
export function Menu({ game, screen, onBack }: { game: Game; screen: Screen; onBack: () => void }) {
  const [you] = useMyPeople()
  const [isAsking, setAsking] = useState(false)
  const droppedSaves = useDroppedSaves()
  const dropped = droppedSaves.includes(game) || (game === 'warot' && droppedSaves.includes('tournament'))
  const areGoing = { taroker: taroker.useCanContinue(), warot: [warot.useCanContinue(), tournament.useCanContinue()].some(Boolean) }
  const canContinue = areGoing[game]
  const { edge, hero, card, title, isBeside, plate, cardTop, cardLeft, pixel, tab } = placesIn(screen)
  const { tickets, board, weekly, looked } = useProfile()
  const friends = useFriends()
  const online = friends?.friends.filter(({ isOnline }) => isOnline).length ?? 0
  const isUpright = screen.shape === 'upright'
  const ready = [board, weekly].flatMap(toCollect).length
  useEffect(() => {
    // The message has been read once this screen is left.
    return forgetDropped
  }, [])
  const toYou = () => {
    sound.pick(3)
    go({ screen: 'you', game })
  }
  /** Your picture leads to your page, where others see it too. */
  const toPage = () => {
    sound.pick(3)
    go(hasServer ? { screen: 'profile', game } : { screen: 'you', game })
  }
  const toModes = (who: 'alone' | 'friends') => {
    sound.pick(3)
    go({ screen: 'modes', game, who })
  }
  const face = (number: number) => <img src={asset(TAROTS[game][number].art)} alt="" draggable={false} />
  const cards = [
    { name: 'Singleplayer', onClick: () => (canContinue ? (sound.pick(3), setAsking(true)) : toModes('alone')) },
    { name: 'Multiplayer', onClick: () => toModes('friends') },
  ]
  return (
    <div className="menu" data-flag="beside" style={{ '--c': lineOf(you) } as CSSProperties}>
      <VersionTag game={game} />
      <BackButton onBack={onBack} />
      <span className="logo-place" style={{ left: '50%', top: units(title.top) }}>
        <Logo game={game} pixel={title.pixel} />
      </span>
      <button className="hero" onClick={toYou} aria-label="Your name and character" style={{ left: `calc(50% - ${units(hero.width / 2)})`, top: units(edge - hero.height) }}>
        <Sitter person={you} tall={hero.height} u={screen.u} around />
      </button>
      <button
        className="menu-face"
        onClick={toPage}
        aria-label="Your profile"
        style={screen.shape === 'sideways' ? undefined : isBeside ? { left: units(7), bottom: `calc(100% - ${units(edge)})` } : { left: '50%', bottom: `calc(100% - ${units(edge - hero.height)} - ${(((TOPS[you.character] ?? 8) - 2) * pixel).toFixed(1)}px)` }}
      >
        <Portrait person={you} />
      </button>
      <div className="menu-table" style={{ top: units(edge) }} />
      <button className="plate" onClick={toYou} style={{ top: units(plate) }}>
        <b><Dyed of={you}>{nameOf(you)}</Dyed></b>
        <PixelPicture name="pen" />
      </button>
      {cards.map(({ name, onClick }, i) => (
        <button
          key={name}
          className="menu-card"
          style={{ left: units(cardLeft[i]), top: units(cardTop), width: units(card), '--card': card } as CSSProperties}
          onClick={onClick}
          onPointerEnter={(event) => event.pointerType === 'mouse' && sound.pick(2)}
        >
          {face(CARDS[game][i])}
          <b>{name}</b>
        </button>
      ))}
      <div className="menu-purse">
        {hasServer && (
          <button aria-label={isUpright ? 'Friends' : undefined} onClick={() => (sound.pick(3), go({ screen: 'friends', game }))}>
            {isUpright ? <PixelPicture name="pals" /> : 'Friends'}
            {online > 0 && <em aria-label={`${online} online`}>{online}</em>}
            {(friends?.asks.length ?? 0) > 0 && <NewMark />}
          </button>
        )}
        <button onClick={() => (sound.pick(3), go({ screen: 'bounties', game }))}>
          Bounties
          {ready > 0 && <em aria-label={`${ready} to collect`}>{ready}</em>}
          {looked.bounties < board.day && <NewMark />}
        </button>
        <button aria-label="Leaderboard" onClick={() => (sound.pick(3), go({ screen: 'leaders', game }))}>
          {isUpright ? <PixelPicture name="crown" /> : screen.shape === 'computer' ? 'Leaderboard' : 'Leaders'}
        </button>
        <Tickets count={tickets} isMine />
      </div>
      <nav className="menu-more" style={{ '--tab': `${tab}px`, '--tabs': `url("${asset('art/shop/tabs.png')}")` } as CSSProperties}>
        {MORE.map(({ name, color, to }, i) => (
          <button
            key={name}
            style={{ '--own': color } as CSSProperties}
            onClick={() => {
              sound.pick(3)
              go(to(game))
            }}
          >
            <i style={{ backgroundPosition: `${i * 25}% 0` }} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      {dropped && (
        <p className="menu-note" role="status">
          Your saved game was from an older version and could not be kept.
        </p>
      )}
      <AskForName game={game} screen={screen} />
      {isAsking && (
        <Panel label="Singleplayer" screen={screen} onClose={() => setAsking(false)} className="leave-panel">
          <h2>Singleplayer</h2>
          <p>A game is still going on.</p>
          <div>
            <button className="tb go named" onClick={() => (sound.pick(3), go({ screen: 'play', game }))}>
              Continue
            </button>
            <button className="tb named" onClick={() => toModes('alone')}>
              New Game
            </button>
          </div>
        </Panel>
      )}
    </div>
  )
}
