import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { TAROTS, type Game } from '../../data'
import { asset } from '../assets'
import { move } from '../feel/run'
import { sound } from '../feel/sound'
import { openTables } from '../lobby'
import { chooseMode, type Mode as PlayMode } from '../mode'
import { makeRoom, NO_SERVER } from '../online'
import { hasReadyDeck } from '../profile/store'
import { go, goBack } from '../router'
import { rollComputers } from '../table/people'
import { newOpponents } from '../warot/opponents'
import { BackButton, Night } from './Night'
import './modes.css'

type Who = 'alone' | 'friends'
interface Mode {
  id: PlayMode | 'campaign' | 'ranked'
  name: string
  note: string
  /** The number of the Tarot on it. */
  tarot: number
  /** It has its place, but cannot be played yet. True, or in which game. */
  isSoon?: true | Game
}
const BASIC: Mode = { id: 'basic', name: 'Basic', tarot: 10, note: 'Everyone plays with the same cards.' }
const DECKS: Mode = { id: 'decks', name: 'Decks', tarot: 1, note: 'Everyone brings their own deck.', isSoon: 'warot' }
const MODES: Record<Who, Mode[]> = {
  alone: [BASIC, DECKS, { id: 'campaign', name: 'Campaign', tarot: 0, note: 'A journey of its own.', isSoon: true }],
  friends: [BASIC, DECKS, { id: 'ranked', name: 'Ranked', tarot: 11, note: 'Equal terms. Win to climb.', isSoon: true }],
}
const NAMES: Record<Who, string> = { alone: 'Singleplayer', friends: 'Multiplayer' }

/** What to play, on three large cards, after Singleplayer and after Multiplayer. */
export function Modes({ game, who }: { game: Game; who: Who }) {
  const [note, setNote] = useState('')
  const [isBusy, setBusy] = useState(false)
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => void (isHere.current = false)
  }, [])
  const back = () => goBack({ screen: 'game', game })

  /** Taroker has settings to choose first, and Warot a table. The last game goes on until the new one begins. */
  const alone = (mode: PlayMode) => {
    sound.pick(3)
    chooseMode(game, mode)
    if (game === 'taroker') rollComputers()
    else newOpponents()
    go({ screen: 'play', game, setup: 'all' })
  }
  /** To the open tables. With none of them open there is nothing to choose from, so a new one is made at once. */
  const together = async (mode: PlayMode) => {
    if (isBusy) return
    sound.pick(3)
    chooseMode(game, mode)
    setNote('')
    setBusy(true)
    const tables = await openTables(game)
    const id = tables?.length === 0 ? await makeRoom(game, mode) : null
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
  return (
    <Night title={NAMES[who]} game={game} onBack={back}>
      {() => (
        <section className="modes" aria-label={NAMES[who]} data-inside>
          <header>
            <BackButton onBack={back} />
            <h2>{NAMES[who]}</h2>
          </header>
          <div className="modes-all">
            {MODES[who].map(({ id, name, note: what, tarot, isSoon: soon }, i) => {
              const isSoon = soon === true || soon === game
              return (
                <button
                  key={id}
                  data-mode={id}
                  className={`mode-card ${isSoon ? 'soon' : ''} ${isBusy ? 'busy' : ''}`}
                  aria-disabled={isSoon}
                  style={{ '--wait': `${-i * 1.4}s` } as CSSProperties}
                  onPointerEnter={(event) => !isSoon && event.pointerType === 'mouse' && sound.pick(2)}
                  onClick={({ currentTarget }) => {
                    if (!isSoon && (id === 'basic' || id === 'decks')) {
                      // A deck that cannot be played with is finished first.
                      if (id === 'decks' && !hasReadyDeck(game)) return void (sound.drop(), chooseMode(game, id), go({ screen: 'decks', game }))
                      return who === 'alone' ? alone(id) : void together(id)
                    }
                    sound.drop()
                    move(currentTarget, { rotate: ['0deg', '-1.5deg', '1.5deg', '-.7deg', '0deg'] }, 260, { easing: 'steps(6)' })
                  }}
                >
                  <span>
                    <img className="px" src={asset(TAROTS[game][tarot].art)} alt="" draggable={false} />
                    {isSoon && <em>Soon</em>}
                  </span>
                  <b>{name}</b>
                  <small>{what}</small>
                </button>
              )
            })}
          </div>
          {note && <p role="status">{note}</p>}
        </section>
      )}
    </Night>
  )
}
