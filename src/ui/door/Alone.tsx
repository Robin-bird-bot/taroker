import { useState } from 'react'
import { GAME_INFO } from '../../data'
import type { Person } from '../../engine/people'
import type { RoomSeat } from '../../online/messages'
import { chosenDeck } from '../../profile/brings'
import { sound } from '../feel/sound'
import { useMode } from '../mode'
import { hasReadyDeck, useProfile } from '../profile/store'
import { go, goBack, goOn } from '../router'
import { chooseBot, chooseEveryBot, forgetBot, useChosenBots } from '../table/bots'
import { useMyPeople } from '../table/people'
import type { Screen } from '../table/screen'
import { addOpponent, keepOpponents, MOST_OPPONENTS, removeOpponent, useOpponents } from '../warot/opponents'
import { beginAgainst } from '../warot/tournament/store'
import { BotWindow } from './BotWindow'
import { Night, PageBox } from './Night'
import { AddSeat, GAME_COLORS, Seat } from './Seats'

/** The largest somebody can be, in u, so that everyone, the plates below them and Start fit. */
function tallFor({ shape, height }: Screen, count: number, isInFours: boolean) {
  if (shape === 'computer') return isInFours ? 13.4 : count > 4 ? 19 : 23.3
  if (shape === 'sideways') return isInFours ? Math.min(12, 92 / count) : 15.6
  if (isInFours) return 9
  const rows = Math.ceil(count / 2)
  return Math.max(9, Math.min(18.2, (0.94 * height - 28) / rows - 12.5))
}

/** The table for a new game of Warot on this device: you, and one to seven computer players. From two of them on it is a tournament. */
export function Alone() {
  const [you] = useMyPeople()
  // You may come back from choosing another character.
  useState(keepOpponents)
  const opponents = useOpponents()
  const bots = useChosenBots('warot', opponents.length)
  /** The one whose window is open. */
  const [open, setOpen] = useState<number | null>(null)
  /** The last one who came. */
  const [newest, setNewest] = useState<Person | null>(null)
  const back = () => goBack({ screen: 'game', game: 'warot' })
  const isDecks = useMode('warot') === 'decks'
  const isReady = hasReadyDeck('warot')
  const mine = chosenDeck(useProfile(), 'warot')
  const toDecks = () => go({ screen: 'decks', game: 'warot' })
  const start = () => {
    // A deck that cannot be played with is finished first.
    if (isDecks && !isReady) return void (sound.drop(), toDecks())
    sound.pick(6)
    beginAgainst(opponents, undefined, isDecks)
    goOn({ screen: 'play', game: 'warot' })
  }
  const settings = (
    <button className="setup-reset" onClick={() => (sound.pick(3), go({ screen: 'play', game: 'warot', setup: 'settings' }))}>
      Settings
    </button>
  )
  const seats: RoomSeat[] = [you, ...opponents].map((person, i) => ({ person, kind: i === 0 ? 'person' : 'computer', away: null }))
  return (
    <Night title="A new game of Warot" game="warot" onBack={back}>
      {(screen) => open !== null && opponents[open] ? (
        <BotWindow
          key="bot"
          game="warot"
          person={opponents[open]}
          chosen={bots[open]}
          screen={screen}
          onChoose={(chosen) => chooseBot('warot', open, chosen)}
          onEvery={opponents.length > 1 ? () => chooseEveryBot('warot', bots[open]) : undefined}
          onBack={() => (sound.drop(), setOpen(null))}
        />
      ) : (
        <PageBox key="table" name={`${opponents.length > 1 ? 'Warot Tournament' : GAME_INFO.warot.name}${isDecks ? ', Decks' : ''}`} color={GAME_COLORS.warot} className={`room alone ${seats.length > 4 ? 'in-fours' : ''}`} onBack={back} right={settings}>
          <ul className="room-seats">
            {seats.map((seat, i) => (
              <Seat
                // Nobody has the same character twice.
                key={i === 0 ? 'you' : seat.person.character}
                seat={seat}
                place={i}
                u={screen.u}
                tall={tallFor(screen, Math.min(seats.length + 1, MOST_OPPONENTS + 1), seats.length > 4)}
                isNew={seat.person === newest}
                onYou={i === 0 ? () => (sound.pick(3), go({ screen: 'you', game: 'warot' })) : undefined}
                deck={isDecks && i === 0 ? { says: isReady ? mine.name : 'Not ready', isBad: !isReady, onOpen: () => (sound.pick(3), toDecks()) } : undefined}
                onRemove={i > 0 && opponents.length > 1 ? () => (sound.drop(), forgetBot('warot', i - 1), removeOpponent(i - 1)) : undefined}
                kind={i > 0 ? { game: 'warot', chosen: bots[i - 1], onOpen: () => (sound.pick(3), setOpen(i - 1)) } : undefined}
              />
            ))}
            {opponents.length < MOST_OPPONENTS && <AddSeat onAdd={() => (sound.pick(4), setNewest(addOpponent()))} />}
          </ul>
          <button className="room-start" onClick={start}>
            <b>Start</b>
          </button>
        </PageBox>
      )}
    </Night>
  )
}
