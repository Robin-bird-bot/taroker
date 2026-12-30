import type { Game } from '../../data'
import { nameOf, LONGEST_NAME, typedName } from '../../engine/people'
import { changePerson, COLORS, useMyPeople } from '../table/people'
import { goBack, type Route } from '../router'
import { Night, PageBox } from './Night'
import { WhoPicker } from './WhoPicker'

/** Your name and your character. */
export function You({ game, parent = { screen: 'game', game } }: { game: Game; parent?: Route }) {
  const [you] = useMyPeople()
  const back = () => goBack(parent)
  return (
    <Night title="You" game={game} onBack={back}>
      {(screen) => (
        <PageBox name="You" color={COLORS[you.color]} className="you" onBack={back}>
          <div className="setup-page">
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
            <WhoPicker index={0} screen={screen} />
          </div>
        </PageBox>
      )}
    </Night>
  )
}
