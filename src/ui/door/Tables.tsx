import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { ownerOf } from '../../engine/people'
import { typedPassword, type OpenTable } from '../../online/messages'
import { Dyed } from '../feel/dyes/Dyed'
import { kick } from '../feel/moves'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { knock, useTables } from '../lobby'
import { modeOf } from '../mode'
import { makeRoom, NO_SERVER, REFUSALS } from '../online'
import { go, goBack } from '../router'
import { COLORS } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait } from '../table/Portrait'
import { Night, PageBox } from './Night'
import { Dots } from './Room'

const GREEN = '#3fc79a'

/** Why somebody is looking at the list again, to be read once: the table they wanted is full, or gone. */
let reason = ''
export const becauseOf = (text: string) => void (reason = text)

/** Every table of a game that is waiting for people, and below them those that can be watched. With `door`, the password of one of them is asked for. */
export function Tables({ game, door }: { game: Game; door?: string }) {
  const tables = useTables(game)
  const [note, setNote] = useState(reason)
  useEffect(() => void (reason = ''), [])
  const isBusy = useRef(false)
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => void (isHere.current = false)
  }, [])
  const table = tables?.find((each) => each.door === door)
  const toMenu = () => goBack({ screen: 'game', game })
  const toList = () => goBack({ screen: 'tables', game })
  // Somebody else has taken the last seat while the password was typed, or it is an old address.
  const isLost = door !== undefined && tables !== null && !table
  useEffect(() => {
    if (!isLost) return
    setNote(REFUSALS['no-room'])
    toList()
  }, [isLost])

  const refuse = (text: string) => {
    sound.drop()
    setNote(text)
  }
  /** False if the password was wrong. */
  const enter = async (to: OpenTable, password?: string): Promise<boolean> => {
    if (isBusy.current) return true
    isBusy.current = true
    const answer = await knock(to.door, password)
    isBusy.current = false
    if (!isHere.current) return true
    if (answer.type === 'enter') {
      sound.pick(6)
      go({ screen: 'room', id: answer.id }, { replace: true })
      return true
    }
    if (answer.why === 'password' && password !== undefined) return false
    refuse(answer.why === 'gone' ? REFUSALS['no-room'] : NO_SERVER)
    return true
  }
  const make = async () => {
    if (isBusy.current) return
    isBusy.current = true
    sound.pick(6)
    const id = await makeRoom(game, modeOf(game))
    isBusy.current = false
    if (!isHere.current) return
    if (id) go({ screen: 'room', id }, { replace: true })
    else refuse(NO_SERVER)
  }

  if (door !== undefined) {
    return (
      <Night title="Password" game={game} onBack={toList}>
        {() => (
          <PageBox key="password" name={table ? `${ownerOf(table.host.name)} Table` : 'Password'} color={table ? COLORS[table.host.color] : GREEN} className="password" onBack={toList}>
            {table ? <Password onEnter={(password) => enter(table, password)} note={note} /> : <Dots />}
          </PageBox>
        )}
      </Night>
    )
  }
  return (
    <Night title={`Open tables of ${GAME_INFO[game].name}`} game={game} onBack={toMenu}>
      {() => (
        <PageBox
          key="list"
          name="Open Tables"
          color={GREEN}
          className="open-tables"
          onBack={toMenu}
          right={
            <button className="setup-reset" onClick={() => void make()}>
              New Table
            </button>
          }
        >
          <div className="setup-page">
            {note && (
              <p className="door-note" role="status">
                {note}
              </p>
            )}
            {tables === null && <Dots />}
            {tables?.length === 0 && <p className="no-tables">No open tables yet</p>}
            {tables?.map((each) => (
              <Row
                key={each.door}
                table={each}
                onClick={() => {
                  sound.pick(3)
                  setNote('')
                  if (each.isLocked) go({ screen: 'tables', game, door: each.door })
                  else void enter(each)
                }}
              />
            ))}
          </div>
        </PageBox>
      )}
    </Night>
  )
}

function Row({ table: { game, mode, host, people, size, isLocked, isPlayed }, onClick }: { table: OpenTable; onClick: () => void }) {
  return (
    <button className={`open-table ${isPlayed ? 'played' : ''}`} style={{ '--c': COLORS[host.color] } as CSSProperties} onClick={onClick}>
      <Portrait person={host} />
      <b><Dyed of={host}>{ownerOf(host.name)}</Dyed> Table</b>
      <i>
        {GAME_INFO[game].name}
        {mode === 'decks' && ', Decks'}
      </i>
      <span className="open-marks">
        {isLocked && <PixelPicture name="lock" label="Password" />}
        {isPlayed && (
          <span className="open-watch">
            <PixelPicture name="eye" />
            <em>Watch</em>
          </span>
        )}
      </span>
      <span className="open-seats" role="img" aria-label={isPlayed ? `${people.length} people playing` : `${people.length} of ${size} seats taken`}>
        {/* An empty place would look like a free seat. */}
        {Array.from({ length: isPlayed ? people.length : size }, (_, i) => (people[i] ? <Portrait key={i} person={people[i]} /> : <em key={i} />))}
      </span>
    </button>
  )
}

/** One box and Join. A wrong one shakes and empties it. */
export function Password({ onEnter, note }: { onEnter: (password: string) => Promise<boolean>; note: string }) {
  const [typed, setTyped] = useState('')
  const [isWrong, setWrong] = useState(false)
  const box = useRef<HTMLLabelElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // At once, while the tap that opened this window still counts: only then does a phone bring up its keyboard.
  useLayoutEffect(() => input.current!.focus(), [])
  const join = async () => {
    if (await onEnter(typed)) return
    sound.drop()
    if (level() && box.current) kick(box.current, 1.05, 200)
    setWrong(true)
    setTyped('')
    input.current?.focus()
  }
  return (
    <form
      className="setup-page"
      onSubmit={(event) => {
        event.preventDefault()
        void join()
      }}
    >
      <label ref={box} className={`word big on ${isWrong ? 'wrong' : ''}`}>
        <PixelPicture name="lock" />
        <input ref={input} value={typed} onChange={(event) => {
            setTyped(typedPassword(event.target.value))
            setWrong(false)
          }} placeholder="Password" aria-label="Password" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
      </label>
      <button className="room-start" type="submit">
        <b>Join</b>
      </button>
      <p className="door-note" role="status">
        {isWrong ? 'Wrong password' : note}
      </p>
    </form>
  )
}
