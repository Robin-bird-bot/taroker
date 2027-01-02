import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { nameOf, NEWCOMER, readPerson, type Person } from '../../engine/people'
import { MOST_HERE } from '../../profile/signing'
import { deckNow } from '../cards/looks'
import { Night } from '../door/Night'
import { Dyed } from '../feel/dyes/Dyed'
import { lineOf } from '../feel/dyes/dyes'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { go } from '../router'
import { Fitting } from '../table/Fitting'
import { useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Sitter } from '../table/Portrait'
import type { Shape } from '../table/screen'
import { isNobody } from './face'
import { changePlace, forgetPlace, hasCome, isShut, me, newNumber, playAs, usePlaces, type Place } from './here'
import { CodeBox, Forgotten, NameBox, SmallBox, TakeUsername } from './Passcode'
import { isTrouble, openWith, signIn } from './signIn'
import { asksWho, goOnSending, hasServer, useArrival } from './store'

/*
 * "Who is playing?": the first screen after "Click to start". Up to three profiles on one device, and the ways to bring one
 * here or to begin a new one. docs/PROFILES.md
 */

/** Somebody has been chosen in this visit. A link to anywhere else goes straight on with whoever played last. */
let isChosen = !hasServer || hasCome() || (typeof location !== 'undefined' && !isFirstScreen())
function isFirstScreen() {
  return !/\/t\/[^/]+\/?$/.test(location.pathname) && /^#?\/?$|^#\/who/.test(location.hash)
}
export const mustAsk = () => !isChosen
asksWho(() => !isChosen)

type Step =
  | { at: 'cards' | 'add' | 'bring' }
  /** A username for this one. `isNew`: it has nothing in it yet. */
  | { at: 'name'; id: string; isNew: boolean }
  /** The passcode of somebody: who is always asked, was signed out, or comes from another device. */
  | { at: 'code' | 'forgotten'; username: string; id?: string }

/** How high somebody is behind the edge of their card, in u. */
const TALL: Record<Shape, number> = { computer: 21.1, sideways: 14.2, upright: 21.1 }

/** Whoever it is, this device goes on with them. */
function play(id: string) {
  isChosen = true
  if (id !== me()) return playAs(id)
  goOnSending()
  go({ screen: 'menu' }, { replace: true })
}

export function Who() {
  const places = usePlaces()
  const arrival = useArrival()
  const [you] = useMyPeople()
  const [step, setStep] = useState<Step>({ at: 'cards' })
  const toCards = () => setStep({ at: 'cards' })
  const mine = places.find(({ id }) => id === me())
  /** What this device has without a name and without anything in it is an empty place. */
  const isEmpty = isNobody()
  const all: Place[] = [...(mine ? [] : [{ id: me(), username: null, isAlwaysAsked: false, face: null }]), ...places].filter(({ id }) => id !== me() || !isEmpty)
  const faceOf = ({ id, face }: Place): Person => (id === me() ? you : face ? readPerson(face) : NEWCOMER)
  /** Nobody knows yet who is here, and it must not look as if nobody was. */
  const isWaiting = all.length === 0 && arrival === 'asking'

  /** Somebody who was quicker than the server. Without a username it has to be known first whether they are asked for one. */
  const [waiting, setWaiting] = useState<Place | null>(null)
  useEffect(() => {
    if (!waiting || arrival === 'asking') return
    setWaiting(null)
    choose(places.find(({ id }) => id === waiting.id) ?? waiting)
  }, [waiting, arrival])
  const choose = (place: Place) => {
    if (!place.username && arrival === 'asking') return setWaiting(place)
    if (isShut(place) && place.username) return setStep({ at: 'code', username: place.username, id: place.id })
    if (!place.username && !place.wasAsked && !place.isOut && arrival === 'here') return setStep({ at: 'name', id: place.id, isNew: false })
    play(place.id)
  }

  if (step.at === 'name')
    return (
      <Small title="Pick a Username" onBack={toCards}>
        <TakeUsername
          id={step.id}
          onBack={() => (step.isNew ? setStep({ at: 'add' }) : toCards())}
          onLater={() => {
            changePlace(step.id, { wasAsked: true })
            play(step.id)
          }}
          onDone={() => play(step.id)}
        />
      </Small>
    )
  if (step.at === 'code') return <Code {...step} onBack={() => (step.id ? toCards() : setStep({ at: 'bring' }))} onForgotten={() => setStep({ ...step, at: 'forgotten' })} onDone={play} />
  if (step.at === 'forgotten')
    return (
      <Small title="Forgot it?" onBack={() => setStep({ ...step, at: 'code' })}>
        <Forgotten username={step.username} onBack={() => setStep({ ...step, at: 'code' })} onDone={play} />
      </Small>
    )
  if (step.at === 'bring')
    return (
      <Small title="Your Username" onBack={() => setStep({ at: 'add' })}>
        <NameBox
          title="Your Username"
          onBack={() => setStep({ at: 'add' })}
          onName={async (username) => {
            if (places.some((each) => each.username === username && !each.isOut)) return 'That one is on this device already'
            setStep({ at: 'code', username })
            return null
          }}
        />
      </Small>
    )
  if (step.at === 'add')
    return (
      <Small title="Add Profile" onBack={toCards}>
        <SmallBox name="Add Profile" onBack={toCards}>
          <div className="two-ways">
            <button onClick={() => (sound.pick(4), setStep({ at: 'name', id: isEmpty ? me() : newNumber(), isNew: true }))}>
              <b>New Profile</b>
              <span>Start from the beginning</span>
            </button>
            <button onClick={() => (sound.pick(4), setStep({ at: 'bring' }))}>
              <b>I Have One</b>
              <span>Bring your progress to this device</span>
            </button>
          </div>
        </SmallBox>
      </Small>
    )
  return (
    <Night title="Who is playing?" game={null} className="who-room">
      {({ shape, u }) => (
        <div className="who-plays">
          <h2>Who is playing?</h2>
          {isWaiting ? (
            <p className="pass-note" role="status">
              One moment
            </p>
          ) : (
            <div className="player-cards">
              {all.map((place, i) => (
                <WhoCard key={place.id} place={place} person={faceOf(place)} index={i} tall={TALL[shape]} u={u} onClick={() => (sound.pick(5), choose(place))} />
              ))}
              {Array.from({ length: Math.max(0, MOST_HERE - all.length) }, (_, i) => (
                <AddCard key={i} index={all.length + i} onClick={() => (sound.pick(5), setStep({ at: 'add' }))} />
              ))}
            </div>
          )}
        </div>
      )}
    </Night>
  )
}
const Small = ({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) => (
  <Night title={title} game={null} onBack={onBack}>
    {() => children}
  </Night>
)

/** The cards come up one after the other. */
function useRise(index: number) {
  const card = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (level()) move(card.current!, [{ translate: '0 30%', opacity: 0 }, { translate: '0 0', opacity: 1 }], 240, { delay: index * 70, easing: 'steps(6)', fill: 'backwards' })
  }, [])
  return card
}
function WhoCard({ place, person, index, tall, u, onClick }: { place: Place; person: Person; index: number; tall: number; u: number; onClick: () => void }) {
  return (
    <button ref={useRise(index)} className="player-card" style={{ '--c': lineOf(person) } as CSSProperties} onClick={onClick}>
      <span className="player-frame">
        <Sitter person={person} tall={tall} u={u} place={index} />
      </span>
      <b>
        <Fitting>
          <Dyed of={person}>{nameOf(person)}</Dyed>
        </Fitting>
      </b>
      <i>
        {isShut(place) && <PixelPicture name="lock" label="Asks for the passcode" />}
        {place.username ? `@${place.username}` : 'No username yet'}
      </i>
    </button>
  )
}
const AddCard = ({ index, onClick }: { index: number; onClick: () => void }) => (
  <button ref={useRise(index)} className="player-card empty" onClick={onClick}>
    <span className="player-frame">
      <img src={deckNow().back('taroker')} alt="" draggable={false} />
      <em>+</em>
    </span>
    <b>Add Profile</b>
  </button>
)

/** The passcode of somebody who is not open on this device. */
function Code({ username, id, onBack, onForgotten, onDone }: { username: string; id?: string; onBack: () => void; onForgotten: () => void; onDone: (id: string) => void }) {
  const place = usePlaces().find((each) => each.id === id)
  const open = async (passcode: string) => {
    const reply = place && !place.isOut ? await openWith(place.id, passcode) : await signIn(username, passcode)
    if (isTrouble(reply)) return reply.no === 'wrong' && !place ? 'Wrong username or passcode' : reply
    sound.magic()
    onDone('profile' in reply ? (reply as { profile: { id: string } }).profile.id : place!.id)
    return null
  }
  return (
    <Small title="Your Passcode" onBack={onBack}>
      <CodeBox title="Your Passcode" first={place?.isOut ? 'There is a new passcode' : undefined} onBack={onBack} onCode={open} onForgotten={onForgotten} />
      {place?.isOut && (
        <button className="player-remove" onClick={() => (sound.drop(), forgetPlace(place.id), onBack())}>
          Remove from this device
        </button>
      )}
    </Small>
  )
}

/** A link straight into the app, with a profile that wants its passcode first. Once it is open, it stays open for this visit. */
export function useGate(): Place | null {
  const places = usePlaces()
  const arrival = useArrival()
  const place = places.find(({ id }) => id === me()) ?? null
  const isOpen = useRef(false)
  useEffect(() => {
    if (arrival !== 'asking' && !isShut(place)) isOpen.current = true
  })
  return !isOpen.current && isShut(place) ? place : null
}
export function Gate({ place }: { place: Place }) {
  const [isForgotten, setForgotten] = useState(false)
  const away = () => {
    isChosen = false
    go({ screen: 'who' }, { replace: true })
  }
  if (isForgotten)
    return (
      <Small title="Forgot it?" onBack={() => setForgotten(false)}>
        <Forgotten username={place.username!} onBack={() => setForgotten(false)} onDone={() => undefined} />
      </Small>
    )
  return <Code username={place.username!} id={place.id} onBack={away} onForgotten={() => setForgotten(true)} onDone={() => undefined} />
}
/** From the profile page, back to the cards. */
export function switchProfile() {
  isChosen = false
  go({ screen: 'who' })
}
