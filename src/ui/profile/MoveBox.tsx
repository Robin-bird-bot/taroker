import { useEffect, useState } from 'react'
import type { Game } from '../../data'
import { readPerson } from '../../engine/people'
import { CODE_LENGTH, hasOwn, readCode, type Worth } from '../../profile/move'
import { TINTS, PageBox } from '../door/Night'
import { sound } from '../feel/sound'
import { changePerson, myPeople } from '../table/people'
import { lookAt, makeCode, moveTo, type Look } from './store'
import './move.css'

/*
 * "Use on another device": one device shows a code, the other one types it. Then both are on the same profile. If the
 * second one has things of its own, it says what it would lose, and asks first. See docs/SHOP.md.
 */

const OFFLINE = 'There is no connection right now. Try again in a moment.'
const many = (count: number, one: string, more = `${one}s`) => `${count} ${count === 1 ? one : more}`
/** What a profile holds, in a line. */
const inWords = ({ tickets, cards, decks, colors, rounds }: Worth) =>
  [
    many(tickets, 'ticket'),
    cards > 0 && many(cards, 'new card'),
    decks > 0 && many(decks, 'deck'),
    colors > 0 && many(colors, 'name color'),
    many(rounds, 'round') + ' in the stats',
  ]
    .filter(Boolean)
    .join(', ')

/** Minutes and seconds until then, and null once it is over. */
function useTimeTo(until: number | null): string | null {
  const [, again] = useState(0)
  const left = until === null ? 0 : Math.ceil((until - Date.now()) / 1000)
  useEffect(() => {
    if (left <= 0) return
    const timer = setTimeout(() => again((n) => n + 1), 1000)
    return () => clearTimeout(timer)
  })
  return left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : null
}

function ShowCode() {
  const [made, setMade] = useState<{ code: string; until: number } | 'asking' | 'offline' | null>(null)
  const code = made !== null && typeof made === 'object' ? made : null
  const left = useTimeTo(code?.until ?? null)
  const ask = async () => {
    sound.coin()
    setMade('asking')
    const { isChosen: _, ...person } = myPeople()[0]
    setMade((await makeCode(person)) ?? 'offline')
  }
  return (
    <section className="move-part">
      <h3>This device has your things</h3>
      {code && left ? (
        <>
          <output className="move-code" aria-label="Code">
            {code.code.slice(0, CODE_LENGTH / 2)} {code.code.slice(CODE_LENGTH / 2)}
          </output>
          <p>Type it on the other device: Settings, Use on another device. Good for one use, {left} left.</p>
        </>
      ) : (
        <>
          <p>{made === 'offline' ? OFFLINE : code ? 'That code has run out.' : 'Get a code and type it on the other device. Your tickets, cards, decks and stats are then on both.'}</p>
          <button disabled={made === 'asking'} onClick={() => void ask()}>
            {code ? 'New code' : 'Show a code'}
          </button>
        </>
      )}
    </section>
  )
}

function TypeCode({ onDone }: { onDone: () => void }) {
  const [typed, setTyped] = useState('')
  const [look, setLook] = useState<Look | null>(null)
  const [isBusy, setBusy] = useState(false)
  const pause = useTimeTo(look && 'no' in look && look.no === 'pause' ? look.until : null)
  const code = readCode(typed)
  const take = async (from: string) => {
    setBusy(true)
    const done = await moveTo(from)
    setBusy(false)
    if (!done) {
      sound.drop()
      return setLook({ no: 'offline' })
    }
    // Who they are on the other device comes along once.
    const { isChosen: _, ...mine } = myPeople()[0]
    if (done.person) changePerson(0, readPerson(done.person, mine))
    sound.coin()
    onDone()
  }
  const check = async () => {
    if (!code) return
    setBusy(true)
    const found = await lookAt(code)
    setBusy(false)
    if ('no' in found) sound.drop()
    else if (!hasOwn(found.yours)) return take(code)
    setLook(found)
  }
  if (code && look && 'theirs' in look)
    return (
      <section className="move-part" role="alert">
        <h3>This device has things of its own</h3>
        <p>
          You would lose: <b>{inWords(look.yours)}</b>
        </p>
        <p>
          You would get: <b>{inWords(look.theirs)}</b>
        </p>
        <div className="move-choice">
          <button disabled={isBusy} onClick={() => setLook(null)}>
            Keep this
          </button>
          <button disabled={isBusy} className="move-take" onClick={() => void take(code)}>
            Switch
          </button>
        </div>
      </section>
    )
  const problem = look && 'no' in look ? { wrong: 'No device is showing that code. It may have run out.', same: 'This device already has the same things.', offline: OFFLINE, pause: pause && `Too many wrong codes. Wait ${pause}.` }[look.no] : null
  return (
    <form
      className="move-part"
      onSubmit={(event) => {
        event.preventDefault()
        void check()
      }}
    >
      <h3>Another device has them</h3>
      <div className="move-typing">
        <input
          aria-label="Code from the other device"
          placeholder="ABCD EFGH"
          value={typed}
          maxLength={CODE_LENGTH + 2}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="characters"
          onChange={({ target }) => {
            setTyped(target.value.toUpperCase())
            if (!pause) setLook(null)
          }}
        />
        <button disabled={!code || isBusy || pause !== null}>Use it</button>
      </div>
      <p role="status">{problem ?? 'Type the code that the other device shows.'}</p>
    </form>
  )
}

export function MoveBox({ game, onBack }: { game: Game; onBack: () => void }) {
  const [isDone, setDone] = useState(false)
  return (
    <PageBox name="Another device" color={TINTS[game]} className="settings move" onBack={onBack}>
      <div className="setup-page">
        {isDone ? (
          <section className="move-part" role="status">
            <h3>Done</h3>
            <p>Both devices now share your tickets, cards, decks and stats.</p>
          </section>
        ) : (
          <>
            <ShowCode />
            <TypeCode onDone={() => setDone(true)} />
          </>
        )}
      </div>
    </PageBox>
  )
}
