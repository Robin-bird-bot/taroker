import { useEffect, useState, type ReactNode } from 'react'
import { GAME_INFO, GAMES, type Game } from '../../data'
import { nameOf, NEWCOMER, readPerson, type Person } from '../../engine/people'
import { pagesOf, type Page, type Part, type Used } from '../../profile/page'
import type { OtherPage } from '../../profile/signing'
import { Night, PageBox } from '../door/Night'
import { Dyed } from '../feel/dyes/Dyed'
import { lineOf } from '../feel/dyes/dyes'
import { sound } from '../feel/sound'
import { go, goBack, type Route } from '../router'
import { Choices } from '../setup/controls'
import { COLORS } from '../table/colors'
import { Fitting } from '../table/Fitting'
import { useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait } from '../table/Portrait'
import { FriendWays } from './Friends'
import { me, usePlaces } from './here'
import { CodeBox, NewCode, RecoveryBox, TakeUsername } from './Passcode'
import { askAlways, changePasscode, inWords, isTrouble, pageOf, recoveryOf } from './signIn'
import { hasServer, tellServer, useArrival, useProfile } from './store'
import { Thumb, thingName } from './Thumb'
import { switchProfile } from './Who'
import './profiles.css'

/* The profile page: your own, where you choose what others see of it, or somebody else's. As in design/feel/profiles-friends-reports.js. */

const percent = (share: number) => `${Math.round(share * 100)}%`

interface SheetProps {
  game: Game
  person: Person
  username: string | null
  page: Page
  /** Only on your own page. */
  hidden?: readonly Part[]
  onHide?: (part: Part, isHidden: boolean) => void
  /** Below the name. */
  children?: ReactNode
  onGame: (game: Game) => void
}
function Sheet({ game, person, username, page, hidden = [], onHide, children, onGame }: SheetProps) {
  /** Each part with its eye. What somebody hides has not even been sent. */
  const part = (name: Part, title: string, inside: ReactNode) => {
    const isHidden = onHide ? hidden.includes(name) : page[name] === undefined
    return (
      <section className={`sheet-part of-${name} ${isHidden ? 'hidden' : ''}`}>
        <h3>
          {title}
          {onHide && (
            <button
              aria-pressed={!isHidden}
              aria-label={`${title}: ${isHidden ? 'hidden' : 'shown'} to others`}
              title={isHidden ? 'Hidden' : 'Shown'}
              onClick={() => {
                sound.pick(3)
                onHide(name, !isHidden)
              }}
            >
              <PixelPicture name={isHidden ? 'shut' : 'eye'} />
            </button>
          )}
        </h3>
        {page[name] === undefined ? (
          <p className="sheet-hidden">
            <PixelPicture name="shut" />
            Hidden
          </p>
        ) : (
          inside
        )}
      </section>
    )
  }
  const record = ([won, lost]: readonly [number, number] = [0, 0]) => (
    <>
      <p className="sheet-record">
        <b>{won}</b> won <b>{lost}</b> lost <em>{percent(won / (won + lost || 1))}</em>
      </p>
      <span className="sheet-bar">
        <i style={{ width: percent(won / (won + lost || 1)) }} />
      </span>
    </>
  )
  const things = (all: readonly Used[] = [], says: (each: Used) => string, none: string) =>
    all.length === 0 ? (
      <p className="sheet-hidden">{none}</p>
    ) : (
      <div className="sheet-things">
        {all.map((each) => (
          <span key={`${each.kind} ${each.id}`} title={thingName(game, each.kind, each.id)}>
            <Thumb game={game} kind={each.kind} id={each.id} />
            <b>
              <span className="sr-only">{thingName(game, each.kind, each.id)}: </span>
              {says(each)}
            </b>
          </span>
        ))}
      </div>
    )
  return (
    <div className="setup-page profile-sheet">
      <aside>
        <span className="sheet-face">
          <Portrait person={person} />
        </span>
        <b className="sheet-name">
          <Fitting>
            <Dyed of={person}>{nameOf(person)}</Dyed>
          </Fitting>
        </b>
        {username && <i className="sheet-username">@{username}</i>}
        {children}
      </aside>
      <div className="sheet-parts">
        <Choices label="Game" choices={GAMES.map((each) => [each, GAME_INFO[each].name] as const)} chosen={game} onPick={onGame} />
        {part('games', 'Games played', <p className="sheet-count">{page.games}</p>)}
        {part('people', 'Against people', record(page.people))}
        {part('bots', 'Against bots', record(page.bots))}
        {part('used', 'Most used', things(page.used, ({ used }) => String(used), 'Nothing yet'))}
        {part('best', 'Best win rates', things(page.best, ({ rate }) => percent(rate), 'After ten rounds with a card'))}
      </div>
    </div>
  )
}

// ---------- Your own ----------

type Doing = 'page' | 'old' | 'new' | 'recovery' | 'username'
function Mine({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const [you] = useMyPeople()
  const profile = useProfile()
  const place = usePlaces().find(({ id }) => id === me())
  const arrival = useArrival()
  const [doing, setDoing] = useState<Doing>('page')
  const [old, setOld] = useState<string | undefined>()
  const [recovery, setRecovery] = useState('')
  const [note, setNote] = useState('')
  const [isBusy, setBusy] = useState(false)
  const back = () => goBack({ screen: 'game', game })
  const toPage = () => setDoing('page')
  const showRecovery = async () => {
    setBusy(true)
    const reply = await recoveryOf(me())
    setBusy(false)
    if (isTrouble(reply)) return setNote(inWords(reply, Date.now()))
    setRecovery(reply.recovery)
    setDoing('recovery')
  }
  const turn = async () => {
    setBusy(true)
    const reply = await askAlways(me(), !place?.isAlwaysAsked)
    setBusy(false)
    if (isTrouble(reply)) return setNote(inWords(reply, Date.now()))
    sound.pick(place?.isAlwaysAsked ? 2 : 5)
  }
  return (
    <Night title="Profile" game={game} onBack={doing === 'page' ? back : toPage}>
      {() => {
        if (doing === 'username') return <TakeUsername id={me()} onBack={toPage} onDone={toPage} />
        if (doing === 'recovery') return <RecoveryBox code={recovery} onBack={toPage} />
        if (doing === 'old')
          return (
            <CodeBox
              title="Your Passcode"
              onBack={toPage}
              onCode={(passcode) => {
                setOld(passcode)
                setDoing('new')
                return null
              }}
            />
          )
        if (doing === 'new')
          return (
            <NewCode
              onBack={toPage}
              onCode={async (passcode) => {
                const reply = await changePasscode(me(), passcode, old)
                setOld(undefined)
                if (isTrouble(reply)) {
                  // It is the old one that was not right.
                  setNote(inWords(reply, Date.now()))
                  sound.drop()
                } else {
                  setNote('You have a new passcode. Other devices are signed out.')
                  sound.coin()
                }
                toPage()
                return null
              }}
            />
          )
        return (
          <PageBox
            name="Profile"
            color={COLORS[you.color]}
            className="profile-page"
            onBack={back}
            right={
              <button className="setup-reset" onClick={() => (sound.pick(3), switchProfile())}>
                Switch
              </button>
            }
          >
            <Sheet game={game} person={you} username={place?.username ?? null} page={pagesOf(profile, false)[game]} hidden={profile.hidden} onHide={(part, isHidden) => tellServer({ do: 'hide', part, isHidden })} onGame={onGame}>
              <div className="sheet-ways">
                <button onClick={() => (sound.pick(3), go({ screen: 'you', game }))}>
                  <PixelPicture name="pen" />
                  Character
                </button>
                {place?.username ? (
                  <>
                    <button disabled={isBusy} onClick={() => (sound.pick(3), setNote(''), setDoing(place.isAlwaysAsked ? 'old' : 'new'))}>
                      New Passcode
                    </button>
                    <button disabled={isBusy} onClick={() => (sound.pick(3), void showRecovery())}>
                      Recovery Code
                    </button>
                    <button disabled={isBusy} aria-pressed={place.isAlwaysAsked} onClick={() => void turn()}>
                      <PixelPicture name={place.isAlwaysAsked ? 'lock' : 'unlock'} />
                      {place.isAlwaysAsked ? 'Always Ask' : 'Stay Signed In'}
                    </button>
                  </>
                ) : (
                  <button className="sheet-claim" disabled={arrival !== 'here'} onClick={() => (sound.pick(3), setDoing('username'))}>
                    Pick a Username
                  </button>
                )}
              </div>
              {note && (
                <p className="pass-note" role="status">
                  {note}
                </p>
              )}
            </Sheet>
          </PageBox>
        )
      }}
    </Night>
  )
}

// ---------- Somebody else's ----------

function useOther(username: string): OtherPage | string | null {
  const [other, setOther] = useState<OtherPage | string | null>(null)
  useEffect(() => {
    let isHere = true
    void pageOf(username).then((reply) => isHere && setOther(isTrouble(reply) ? (reply.no === 'wrong' ? 'Nobody has that username.' : inWords(reply, Date.now())) : reply))
    return () => void (isHere = false)
  }, [username])
  return other
}
/** The page of somebody else. `below`: what can be done with them. */
export function OtherBox({ username, first, onBack, children }: { username: string; first: Game; onBack: () => void; children?: ReactNode }) {
  const other = useOther(username)
  const [game, setGame] = useState(first)
  const person = typeof other === 'object' && other?.face ? readPerson(other.face) : NEWCOMER
  return (
    <PageBox name="Profile" color={lineOf(person)} className="profile-page" onBack={onBack}>
      {other && typeof other === 'object' ? (
        <Sheet game={game} person={person} username={other.username} page={other.pages?.[game] ?? NOTHING} onGame={setGame}>
          {children}
        </Sheet>
      ) : (
        <p className="pass-note" role="status">
          {other ?? 'One moment'}
        </p>
      )}
    </PageBox>
  )
}
/** Of somebody who has never played. */
const NOTHING: Page = { games: 0, people: [0, 0], bots: [0, 0], used: [], best: [] }

/** `parent`: where Back leads, such as a lobby. */
export function ProfilePage({ game, username, parent = { screen: 'game', game } }: { game: Game; username?: string; parent?: Route }) {
  const places = usePlaces()
  const [shown, setShown] = useState(game)
  const isOther = username !== undefined && username !== places.find(({ id }) => id === me())?.username
  const back = () => goBack(parent)
  if (!hasServer) return <Night title="Profile" game={game} onBack={back}>{() => <p className="pass-note">There are no profiles on this page.</p>}</Night>
  if (!isOther) return <Mine game={shown} onGame={setShown} />
  return (
    <Night title="Profile" game={game} onBack={back}>
      {() => <OtherBox username={username} first={game} onBack={back}><FriendWays username={username} game={game} /></OtherBox>}
    </Night>
  )
}
