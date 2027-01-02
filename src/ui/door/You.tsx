import type { Game } from '../../data'
import { nameOf, LONGEST_NAME, typedName } from '../../engine/people'
import { changePerson, COLORS, useMyPeople } from '../table/people'
import { sound } from '../feel/sound'
import { hasServer } from '../profile/store'
import { go, goBack, type Route } from '../router'
import { Night, PageBox } from './Night'
import { WhoPicker } from './WhoPicker'

/** Your name, your character and what it wears. */
export function You({ game, parent = { screen: 'game', game } }: { game: Game; parent?: Route }) {
  const [you] = useMyPeople()
  const back = () => goBack(parent)
  return (
    <Night title="You" game={game} onBack={back}>
      {(screen) => (
        <PageBox name="You" color={COLORS[you.color]} className="you" onBack={back} right={hasServer && parent.screen === 'game' && (
          <button className="setup-reset" onClick={() => (sound.pick(3), go({ screen: 'profile', game }))}>
            Profile
          </button>
        )}>
          <div className="setup-page">
            <WhoPicker game={game} index={0} screen={screen}>
              <label className="your-name">
                <span>Name</span>
                {/* What is typed is kept as it is, so that a space in the middle can be typed at all. */}
                <input
                  value={you.name}
                  onChange={(event) => changePerson(0, { name: typedName(event.target.value) })}
                  placeholder={nameOf({ ...you, name: '' })}
                  maxLength={LONGEST_NAME}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
            </WhoPicker>
          </div>
        </PageBox>
      )}
    </Night>
  )
}
