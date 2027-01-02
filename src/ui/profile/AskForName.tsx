import type { Game } from '../../data'
import { gamesIn } from '../../profile/profile'
import { sound } from '../feel/sound'
import { go } from '../router'
import { Panel } from '../table/Panel'
import type { Screen } from '../table/screen'
import { changePlace, me, usePlaces } from './here'
import { useArrival, useProfile } from './store'

/** Somebody who came by a link and has played without a username is asked for one afterwards, once. */
export function AskForName({ game, screen }: { game: Game; screen: Screen }) {
  const place = usePlaces().find(({ id }) => id === me())
  const arrival = useArrival()
  const profile = useProfile()
  if (!place || place.username || place.wasAsked || place.isOut || arrival !== 'here' || gamesIn(profile) === 0) return null
  const asked = () => changePlace(place.id, { wasAsked: true })
  return (
    <Panel label="A username" screen={screen} onClose={asked} className="leave-panel">
      <h2>Keep Your Progress</h2>
      <p>With a username and a passcode you find your tickets, cards and stats on any device.</p>
      <div>
        <button
          className="tb go named"
          onClick={() => {
            sound.pick(3)
            asked()
            go({ screen: 'profile', game })
          }}
        >
          Pick a Username
        </button>
        <button className="tb named" onClick={() => (sound.drop(), asked())}>
          Later
        </button>
      </div>
    </Panel>
  )
}
