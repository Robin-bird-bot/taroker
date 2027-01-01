import { useState } from 'react'
import { GAME_INFO } from '../../data'
import type { Person } from '../../engine/people'
import type { RoomSeat } from '../../online/messages'
import { sound } from '../feel/sound'
import { go, goBack, goOn } from '../router'
import { useMyPeople } from '../table/people'
import type { Screen } from '../table/screen'
import { addOpponent, keepOpponents, MOST_OPPONENTS, removeOpponent, useOpponents } from '../warot/opponents'
import { beginAgainst } from '../warot/tournament/store'
import { Night, PageBox } from './Night'
import { AddSeat, GAME_COLORS, Seat } from './Seats'

/** The largest somebody can be, in u, so that everyone and Start fit. */
function tallFor({ shape, height }: Screen, count: number, isInFours: boolean) {
  if (shape === 'computer') return isInFours ? 17.6 : count > 4 ? 19 : 23.3
  if (shape === 'sideways') return isInFours ? Math.min(13, 92 / count) : 15.6
  if (isInFours) return 9
  const rows = Math.ceil(count / 2)
  return Math.max(9, Math.min(18.2, (0.94 * height - 28) / rows - 7))
}

/** The table for a new game of Warot on this device: you, and one to seven computer players. From two of them on it is a tournament. */
export function Alone() {
  const [you] = useMyPeople()
  // You may come back from choosing another character.
  useState(keepOpponents)
  const opponents = useOpponents()
  /** The last one who came. */
  const [newest, setNewest] = useState<Person | null>(null)
  const back = () => goBack({ screen: 'game', game: 'warot' })
  const start = () => {
    sound.pick(6)
    beginAgainst(opponents)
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
      {(screen) => (
        <PageBox name={opponents.length > 1 ? 'Warot Tournament' : GAME_INFO.warot.name} color={GAME_COLORS.warot} className={`room alone ${seats.length > 4 ? 'in-fours' : ''}`} onBack={back} right={settings}>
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
                onRemove={i > 0 && opponents.length > 1 ? () => (sound.drop(), removeOpponent(i - 1)) : undefined}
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
