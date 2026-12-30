import { useRef, useState, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import type { Person } from '../../engine/people'
import { sound } from '../feel/sound'
import { go, goBack } from '../router'
import { useMyPeople } from '../table/people'
import { Seated } from '../table/Portrait'
import type { Screen } from '../table/screen'
import * as taroker from '../taroker/store'
import * as warot from '../warot/store'
import { BackButton, Night, useRollOpen } from './Night'

const TALL = { computer: 17.25, sideways: 12.9, upright: 13.8 }

/** After choosing a game: alone, or with friends. */
export function How({ game, onFriends }: { game: Game; onFriends: (game: Game) => Promise<string | null> }) {
  const back = () => goBack({ screen: 'menu' })
  return (
    <Night title={GAME_INFO[game].name} onBack={back}>
      {(screen) => <Ways game={game} screen={screen} onBack={back} onFriends={() => onFriends(game)} />}
    </Night>
  )
}

function Ways({ game, screen, onBack, onFriends }: { game: Game; screen: Screen; onBack: () => void; onFriends: () => Promise<string | null> }) {
  const [problem, setProblem] = useState('')
  const isBusy = useRef(false)
  const box = useRollOpen<HTMLDivElement>()
  const [you, ash, vesper] = useMyPeople()
  const canContinue = { taroker: taroker.useCanContinue(), warot: warot.useCanContinue() }[game]
  const alone = () => {
    sound.pick(3)
    // Taroker has settings to choose first, and its game goes on until the new one begins. Warot deals at once.
    if (game === 'taroker') return go({ screen: 'play', game, setup: 'all' })
    warot.leaveGame()
    go({ screen: 'play', game })
  }
  const way = (name: string, color: string, people: Person[], onClick: () => void) => (
    <button className="door-game" style={{ '--c': color } as CSSProperties} onClick={onClick}>
      <b>{name}</b>
      <Seated people={people} tall={TALL[screen.shape]} u={screen.u} />
    </button>
  )
  return (
    <div ref={box} className="door how">
      <header>
        <BackButton onBack={onBack} />
        <h2>{GAME_INFO[game].name}</h2>
      </header>
      <div className="door-games">
        {way('Alone', '#9a5fe0', [you], alone)}
        {way('With Friends', '#3fc79a', game === 'warot' ? [you, ash] : [ash, you, vesper], () => {
          if (isBusy.current) return
          isBusy.current = true
          sound.pick(6)
          setProblem('')
          void onFriends().then((wrong) => {
            isBusy.current = false
            if (!wrong) return
            sound.drop()
            setProblem(wrong)
          })
        })}
      </div>
      {canContinue && (
        <button
          className="door-small"
          style={{ '--c': '#f2b632' } as CSSProperties}
          onClick={() => {
            sound.pick(3)
            go({ screen: 'play', game })
          }}
        >
          <b>Continue your game</b>
        </button>
      )}
      {problem && (
        <p className="door-note" role="status">
          {problem}
        </p>
      )}
    </div>
  )
}
