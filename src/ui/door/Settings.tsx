import { useState, type CSSProperties } from 'react'
import type { Game } from '../../data'
import { sound } from '../feel/sound'
import { MoveBox } from '../profile/MoveBox'
import { goBack } from '../router'
import { DEFAULTS, updateSettings, useSettings, type Settings as All } from '../settings'
import { SMALLEST } from '../table/fanLayout'
import { screenStyle, type Screen } from '../table/screen'
import { Veil } from '../table/Veil'
import { LEAST_SOLID } from '../taroker/layouts/View'
import { Name, Pick } from '../setup/controls'
import { Night, PageBox, TINTS } from './Night'
import './settings.css'

/* How the game looks and sounds, for this player on this device only. The rules of a game are on its setup screen. */

const SHARED = ['music', 'sound', 'privateSounds', 'effects', 'speed', 'botTalk', 'straight', 'fanSize', 'showCardText'] as const
/** Only Taroker's table has these. */
const TAROKERS = ['solidHands', 'skyShows', 'planets'] as const
const shownIn = (game: Game): readonly (keyof All)[] => (game === 'taroker' ? [...SHARED, ...TAROKERS] : SHARED)

/** The largest the cards can be made here. On the table there may be room for more. */
const LARGEST = 1.3
const hundredths = (value: number) => Math.round(value * 100) / 100

interface SlideProps {
  label: string
  value: number
  /** What the two ends stand for. */
  ends?: [least: number, most: number]
  onSlide: (value: number) => void
}
/** A slider that fills up from the left. */
function Slide({ label, value, ends: [least, most] = [0, 100], onSlide }: SlideProps) {
  const full = Math.round(((Math.min(most, Math.max(least, value)) - least) / (most - least)) * 100)
  return (
    <label className="setting-slide">
      <Name of={label} />
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={full}
        aria-valuetext={`${Math.round(most > 2 ? value : value * 100)}%`}
        style={{ '--full': `${full}%` } as CSSProperties}
        onChange={({ target }) => onSlide(hundredths(least + (Number(target.value) / 100) * (most - least)))}
      />
    </label>
  )
}

/** The window itself, in front of the sky or over a table. Every change counts at once. `onMove`: to another device. That is not for the middle of a game. */
export function SettingsBox({ game, onBack, onMove }: { game: Game; onBack: () => void; onMove?: () => void }) {
  const now = useSettings()
  /** Sets a slider, with a tick that is higher the further it is. */
  const slide = (name: 'sound' | 'fanSize' | 'solidHands') => (value: number) => {
    updateSettings({ [name]: value })
    sound.tick(name === 'sound' ? value / 8 : value * 8)
  }
  const pick = <Name extends keyof All>(name: Name) => (value: All[Name]) => updateSettings({ [name]: value } as Partial<All>)
  const reset = () => {
    updateSettings(Object.fromEntries(shownIn(game).map((name) => [name, DEFAULTS[name]])))
    sound.coin()
  }
  return (
    <PageBox
      name="Settings"
      color={TINTS[game]}
      className="settings"
      onBack={onBack}
      right={
        <button className="setup-reset" onClick={reset}>
          Reset
        </button>
      }
    >
      <div className="setup-page">
        <Slide label="Music" value={now.music} onSlide={(music) => updateSettings({ music })} />
        <Slide label="Sounds" value={now.sound} onSlide={slide('sound')} />
        <Pick label="Private Sounds" choices={[[false, 'Off'], [true, 'On']]} chosen={now.privateSounds} onPick={pick('privateSounds')} />
        <Pick label="Effects" choices={[['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']]} chosen={now.effects} onPick={pick('effects')} />
        <Pick label="Speed" choices={[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]} chosen={now.speed} onPick={pick('speed')} />
        <Pick label="Bot reactions" choices={[['off', 'Off'], ['pictures', 'Pictures'], ['both', 'Both']]} chosen={now.botTalk} onPick={pick('botTalk')} />
        <Pick label="Your cards" choices={[[false, 'Fan'], [true, 'Row']]} chosen={now.straight} onPick={pick('straight')} />
        <Slide label="Card size" value={now.fanSize} ends={[SMALLEST, LARGEST]} onSlide={slide('fanSize')} />
        <Pick label="Text on Tarots" choices={[[true, 'On'], [false, 'Off']]} chosen={now.showCardText} onPick={pick('showCardText')} />
        {game === 'taroker' && (
          <>
            <Slide label="Played hands" value={now.solidHands} ends={[LEAST_SOLID, 1]} onSlide={slide('solidHands')} />
            <Pick label="Sky" choices={[['normal', 'Normal'], ['low', 'Low'], ['super low', 'Lowest'], ['none', 'None']]} chosen={now.skyShows} onPick={pick('skyShows')} />
            <Pick label="Planets" choices={[['turning', 'Turning'], ['still', 'Still']]} chosen={now.planets} onPick={pick('planets')} />
          </>
        )}
        {onMove && (
          <button className="setting-move" onClick={onMove}>
            Use on another device
          </button>
        )}
      </div>
    </PageBox>
  )
}

/** From a main menu. */
export function Settings({ game }: { game: Game }) {
  const back = () => goBack({ screen: 'game', game })
  const [isMoving, setMoving] = useState(false)
  return (
    <Night title="Settings" game={game} onBack={isMoving ? () => setMoving(false) : back}>
      {() => (isMoving ? <MoveBox game={game} onBack={() => setMoving(false)} /> : <SettingsBox game={game} onBack={back} onMove={() => setMoving(true)} />)}
    </Night>
  )
}

/** The same window during a game, over its table. */
export const SettingsOverTable = ({ game, screen, onClose }: { game: Game; screen: Screen; onClose: () => void }) => (
  <Veil label="Settings" onClose={onClose} className="settings-over">
    <div className={`taroker-setup g-${game}`}>
      <div className="table-room">
        <div className={`setup ${screen.shape}`} style={screenStyle(screen)}>
          <SettingsBox game={game} onBack={onClose} />
        </div>
      </div>
    </div>
  </Veil>
)
