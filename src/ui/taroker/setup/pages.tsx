import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { RITUALS as RITUAL_TEXTS, TAROTS } from '../../../data'
import { RITUALS } from '../../../games/taroker/rituals'
import { LONGEST_NAME, nameOf, typedName } from '../../../engine/people'
import {
  LIMITS, MOST_OF_ONE, pointsSpent, ritualsIn, SETS, TAROT_POINTS, TIMES, type BurdenLevel, type GameSettings,
} from '../../../games/taroker/settings'
import type { MajorId, RitualId } from '../../../games/taroker/state'
import { Card } from '../../cards/Card'
import { sound } from '../../feel/sound'
import { changePerson, COLORS, useMyPeople } from '../../table/people'
import { PixelPicture } from '../../table/PixelPicture'
import { Portrait } from '../../table/Portrait'
import type { Screen } from '../../table/screen'
import { WhoPicker } from '../../door/WhoPicker'
import { RitualItem } from '../layouts/Rituals'
import { choose, chooseSeats, chosen, useChosen } from './chosen'
import { Pick, refuse, Step } from './controls'

/* What each window of the setup opens. Every change counts at once and is remembered. */

const byOne = (name: keyof typeof LIMITS) => (by: number) => choose({ [name]: chosen().settings[name] + by })

// ---------- Players ----------

export function PlayersPage({ screen }: { screen: Screen }) {
  const { seats } = useChosen()
  const people = useMyPeople()
  /** Whose character is being chosen: 0 is you. */
  const [who, setWho] = useState<number | null>(null)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => void (list.current!.scrollTop = 0), [who])
  return (
    <div ref={list} className="setup-page">
      {who === null ? (
        <>
          <Step label="Players" shown={seats} onStep={(by) => chooseSeats(seats + by)} />
          <ul className="setup-bots">
            {people.slice(0, seats).map((person, i) => (
              <li key={i} style={{ '--c': COLORS[person.color] } as CSSProperties}>
                <button className="setup-face" aria-label={i === 0 ? 'Choose your character' : `Choose a character for ${nameOf(person)}`} onClick={() => (sound.pick(3), setWho(i))}>
                  <Portrait person={person} />
                </button>
                {i === 0 ? (
                  <>
                    <b>You</b>
                    <i>{nameOf({ ...person, name: '' })}</i>
                  </>
                ) : (
                  <>
                    <label className="setup-name">
                      <input value={person.name} onChange={(event) => changePerson(i, { name: typedName(event.target.value) })} placeholder={nameOf({ ...person, name: '' })} maxLength={LONGEST_NAME} autoComplete="off" spellCheck={false} aria-label="Name of this computer player" />
                      <PixelPicture name="pen" />
                    </label>
                    <div className="setup-later">
                      <Later label="Difficulty" choices={['Easy', 'Normal', 'Hard']} />
                      <Later label="Behavior" choices={['Careful', 'Balanced', 'Bold']} />
                    </div>
                    <em>Later</em>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <WhoPicker index={who} screen={screen} />
          <button className="setup-done" onClick={() => (sound.drop(), setWho(null))}>
            Done
          </button>
        </>
      )}
    </div>
  )
}
/** Not in the game yet: only what it will look like. */
const Later = ({ label, choices }: { label: string; choices: string[] }) => (
  <div className="setup-line wide">
    <span>{label}</span>
    <div className="setup-choices">
      {choices.map((name, i) => (
        <button key={name} disabled aria-pressed={i === 1}>
          {name}
        </button>
      ))}
    </div>
  </div>
)

// ---------- Game Rules ----------

export function RulesPage() {
  const { wins, lastRound, hands, discards, handSize, timer } = useChosen().settings
  /** A game of one round needs no last round, so off comes right before 2. */
  const [firstLast] = LIMITS.lastRound
  const stepLast = (by: number) => choose({ lastRound: lastRound === 0 && by > 0 ? firstLast : lastRound === firstLast && by < 0 ? 0 : lastRound + by })
  return (
    <div className="setup-page">
      <Step label="Victories to win" shown={wins} onStep={byOne('wins')} />
      <Step label="Last round" shown={lastRound || 'Off'} onStep={stepLast} />
      <Step label="Hands each round" shown={hands} onStep={byOne('hands')} />
      <Step label="Discards each round" shown={discards} onStep={byOne('discards')} />
      <Step label="Cards in hand" shown={handSize} onStep={byOne('handSize')} />
      <Step label="Turn timer" shown={timer ? `${timer} s` : 'Off'} onStep={(by) => choose({ timer: TIMES[TIMES.indexOf(timer) + by] ?? -1 })} />
    </div>
  )
}

/** Something to touch, with a line below the page that says what it does. */
function useAbout(): [ReactNode, (name: string, text: string) => { onPointerEnter: (event: PointerEvent) => void; onFocus: () => void; onClickCapture: () => void }] {
  const [about, setAbout] = useState<{ name: string; text: string } | null>(null)
  const line = (
    <p className="setup-about" aria-live="polite">
      {about && (
        <>
          <b>{about.name}</b> {about.text}
        </>
      )}
    </p>
  )
  return [line, (name, text) => {
    const show = () => setAbout({ name, text })
    return { onPointerEnter: show, onFocus: show, onClickCapture: show }
  }]
}

// ---------- Tarots ----------

const BURDENS: [BurdenLevel, string][] = [['off', 'Off'], ['rare', 'Rare'], ['normal', 'Normal'], ['common', 'Common']]

/** One more or one fewer of a Tarot. One that is back at its usual number is not a change any more. */
function changeTarot(id: MajorId, by: number): boolean {
  const { [id]: before = 0, ...others } = chosen().settings.tarots
  const change = before + by
  return choose({ tarots: change === 0 ? others : { ...others, [id]: change } })
}

export function TarotsPage() {
  const { settings } = useChosen()
  const [line, about] = useAbout()
  const left = TAROT_POINTS - pointsSpent(settings)
  return (
    <>
      <div className="setup-page tight">
        <Pick label="Burdens" choices={BURDENS} chosen={settings.burdens} onPick={(burdens) => choose({ burdens })} />
        <p className="setup-points">
          <span>Points</span>
          {Array.from({ length: TAROT_POINTS }, (_, i) => (
            <i key={i} className={i < left ? 'on' : ''} />
          ))}
          <b>{left}</b>
        </p>
        <ul className="setup-tarots">
          {TAROTS.taroker.map((tarot) => {
            const id = tarot.id as MajorId
            const change = settings.tarots[id] ?? 0
            const count = SETS + change
            const press = (by: 1 | -1) => (event: { currentTarget: Element }) => {
              if (changeTarot(id, by)) sound.pick(by > 0 ? 4 : 1)
              else refuse(event.currentTarget)
            }
            return (
              <li key={id} className={`${change > 0 ? 'added' : change < 0 ? 'removed' : ''} ${count === 0 ? 'gone' : ''}`} {...about(tarot.name, tarot.full)}>
                <Card item={{ kind: 'tarot', id, tarot }} game="taroker" showText={false} />
                <div role="group" aria-label={`${tarot.name}: ${count}`}>
                  <button onClick={press(-1)} className={count === 0 ? 'end' : ''} aria-label={`One less ${tarot.name}`}>
                    -
                  </button>
                  <b>{count}</b>
                  <button onClick={press(1)} className={count === MOST_OF_ONE || left === 0 && change >= 0 ? 'end' : ''} aria-label={`One more ${tarot.name}`}>
                    +
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {line}
    </>
  )
}

// ---------- Rituals ----------

export const RITUAL_KINDS: { name: string; types: string[] }[] = [
  { name: 'Sigils', types: ['sigil'] },
  { name: 'Relics', types: ['relic', 'specialty'] },
  { name: 'Tomes', types: ['tome'] },
  { name: 'Potions', types: ['potion'] },
  { name: 'Bounties', types: ['bounty'] },
]
const KINDS = RITUAL_KINDS.map(({ name, types }) => ({ name, rituals: RITUAL_TEXTS.filter(({ type }) => types.includes(type)) }))
const PLACES: [GameSettings['places'], string][] = [['one-by-one', 'One by one'], ['open', 'All open']]

export function RitualsPage() {
  const { settings } = useChosen()
  const [line, about] = useAbout()
  const { rituals: isOn, ritualsOff, burdens, picks, picksAfterLoss, places, locked } = settings
  const inGame = ritualsIn(settings)
  /** Without Burdens there is nothing for it to do, so it cannot be switched on. */
  const isPointless = (id: RitualId) => burdens === 'off' && !!RITUALS[id].aboutBurdens
  return (
    <>
      <div className="setup-page tight">
        <Pick label="Rituals" choices={[[false, 'Off'], [true, 'On']]} chosen={isOn} onPick={(rituals) => choose({ rituals })} />
        {isOn && (
          <>
            <Step label="Rituals to pick from" shown={picks} onStep={byOne('picks')} />
            <Step label="After a lost round" shown={picksAfterLoss} onStep={byOne('picksAfterLoss')} />
            <Pick label="Altar places" choices={PLACES} chosen={places} onPick={(chosenPlaces) => choose({ places: chosenPlaces })} />
            <Step label="Places that stay locked" shown={locked || 'None'} onStep={byOne('locked')} />
            {KINDS.map(({ name, rituals }) => {
              const ids = rituals.map(({ id }) => id)
              const count = ids.filter((id) => inGame.includes(id)).length
              const switchAll = () => {
                const others = ritualsOff.filter((id) => !ids.includes(id))
                choose({ ritualsOff: count === 0 ? others : [...others, ...ids] })
                sound.coin()
              }
              return (
                <section key={name}>
                  <h3>
                    {name}
                    <span>
                      {count} of {ids.length}
                    </span>
                    <button onClick={switchAll}>
                      All {count === 0 ? 'on' : 'off'}
                      <span className="sr-only"> {name}</span>
                    </button>
                  </h3>
                  <div className="setup-rituals">
                    {rituals.map((ritual) => {
                      const { id } = ritual
                      const isIn = inGame.includes(id)
                      return (
                        <button
                          key={id}
                          aria-pressed={isIn}
                          aria-disabled={isPointless(id)}
                          aria-label={ritual.name}
                          {...about(ritual.name, isPointless(id) ? `${ritual.text} Only with Burdens.` : ritual.text)}
                          onClick={(event) => {
                            if (isPointless(id)) return refuse(event.currentTarget)
                            choose({ ritualsOff: isIn ? [...ritualsOff, id] : ritualsOff.filter((off) => off !== id) })
                            sound.pick(isIn ? 1 : 4)
                          }}
                        >
                          <RitualItem ritual={ritual} />
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </>
        )}
      </div>
      {line}
    </>
  )
}
