import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Game } from '../../data'
import { nameOf, NEWCOMER } from '../../engine/people'
import type { Friend, FriendList, Somebody } from '../../profile/friends'
import { Night, PageBox } from '../door/Night'
import { Dots } from '../door/Room'
import { Password } from '../door/Tables'
import { Dyed } from '../feel/dyes/Dyed'
import { lineOf } from '../feel/dyes/dyes'
import { kick } from '../feel/moves'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { makeRoom, NO_SERVER, onlineNow } from '../online'
import { go, goBack } from '../router'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait } from '../table/Portrait'
import { addFriend, inviteFriend, look, NO_FRIEND, ring, standOf, useFriends, visitFriend, withFriend } from './befriend'
import { me, usePlaces } from './here'
import { TakeUsername } from './Passcode'
import { hasServer, useArrival } from './store'
import './friends.css'

/* Your friends: who is there, what they do, and the ways to them. As in design/feel/profiles-friends-reports.js. */

const GREEN = '#3fc79a'
/** What you can do with a friend who is there. */
const wayTo = ({ doing }: Friend, room: string | undefined) => (room || !doing || doing.at === 'menu' || doing.at === 'alone' ? 'Invite' : doing.at === 'table' ? 'Join' : 'Watch')

/** `room`: the table this page was opened at. Then everybody can be invited to it. */
export function Friends({ game, door, room, onBack }: { game: Game; door?: string; room?: string; onBack: () => void }) {
  const list = useFriends()
  const place = usePlaces().find(({ id }) => id === me())
  const arrival = useArrival()
  const [note, setNote] = useState('')
  const [isNaming, setNaming] = useState(false)
  const isBusy = useRef(false)
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    look(true)
    return () => {
      isHere.current = false
      look(false)
    }
  }, [])
  const toList = () => goBack({ screen: 'friends', game })
  const refuse = (text: string) => {
    sound.drop()
    setNote(text)
  }
  /** One thing after the other. */
  const once = async (work: () => Promise<void>) => {
    if (isBusy.current) return
    isBusy.current = true
    setNote('')
    await work()
    isBusy.current = false
  }
  const answer = (what: 'accept' | 'decline' | 'take-back' | 'unblock', { username }: Somebody) =>
    once(async () => {
      if (what === 'accept') sound.coin()
      else sound.drop()
      const { no } = await withFriend(what, username)
      if (no && isHere.current) refuse(NO_FRIEND[no])
    })
  /** False if the password was wrong. */
  const visit = async (username: string, password?: string): Promise<boolean> => {
    const reply = await visitFriend(username, password)
    if (!isHere.current) return true
    if ('room' in reply) {
      sound.pick(6)
      go({ screen: 'room', id: reply.room }, { replace: password !== undefined })
      return true
    }
    if (reply.no === 'password') {
      if (password !== undefined) return false
      go({ screen: 'friends', game, door: username })
      return true
    }
    refuse(NO_FRIEND[reply.no])
    if (password !== undefined) toList()
    return true
  }
  const [invited, setInvited] = useState<readonly string[]>([])
  const invite = async (username: string) => {
    // Everybody can play Basic, also with a deck that is not ready.
    const id = room ?? (await makeRoom(game, 'basic'))
    if (!id) return refuse(NO_SERVER)
    const { no } = await inviteFriend(username, room ? (onlineNow()?.news?.game ?? game) : game, id)
    if (!isHere.current) return
    if (no) return refuse(NO_FRIEND[no])
    sound.coin()
    if (room) setInvited([...invited, username])
    else go({ screen: 'room', id })
  }

  if (isNaming) return <Night title="Friends" game={game} onBack={() => setNaming(false)}>{() => <TakeUsername id={me()} onBack={() => setNaming(false)} onDone={() => setNaming(false)} />}</Night>
  if (door !== undefined) {
    const friend = list?.friends.find(({ username }) => username === door)
    return (
      <Night title="Password" game={game} onBack={toList}>
        {() => (
          <PageBox key="password" name={friend?.face ? `With ${nameOf(friend.face)}` : 'Password'} color={friend?.face ? lineOf(friend.face) : GREEN} className="password" onBack={toList}>
            <Password onEnter={(password) => visit(door, password)} note={note} />
          </PageBox>
        )}
      </Night>
    )
  }
  const profileOf = (username: string) => {
    sound.pick(3)
    go(room ? { screen: 'room', id: room, page: 'profile', username } : { screen: 'profile', game, username })
  }
  const row = (who: Somebody, kind: string, more: ReactNode) => (
    <li key={who.username} className={`friend-row ${kind}`} style={{ '--c': lineOf(who.face ?? NEWCOMER) } as CSSProperties}>
      <button className="friend-who" onClick={() => profileOf(who.username)} aria-label={`Profile of ${who.face ? nameOf(who.face) : who.username}`}>
        <Portrait person={who.face ?? NEWCOMER} />
        <span>
          {who.face && <b><Dyed of={who.face}>{nameOf(who.face)}</Dyed></b>}
          <i>@{who.username}</i>
        </span>
      </button>
      {more}
    </li>
  )
  const friendRow = (friend: Friend) => {
    const { username, isOnline, bell } = friend
    const way = wayTo(friend, room)
    const wasInvited = invited.includes(username)
    const name = friend.face ? nameOf(friend.face) : username
    return row(
      friend,
      isOnline ? 'online' : 'offline',
      <>
        <em>{standOf(friend)}</em>
        {isOnline && (
          <button className="friend-go" disabled={wasInvited} onClick={() => (sound.pick(3), void once(async () => void (way === 'Invite' ? await invite(username) : await visit(username))))}>
            {wasInvited ? 'Invited' : way}
          </button>
        )}
        <button
          className="friend-bell"
          aria-pressed={bell}
          aria-label={`Tell me when ${name} comes online`}
          title={`Tell me when ${name} comes online`}
          onClick={() => {
            sound.pick(bell ? 2 : 6)
            ring(username, !bell)
          }}
        >
          <PixelPicture name="bell" />
        </button>
      </>,
    )
  }
  const inside = () => {
    if (!hasServer) return <p className="pass-note">There are no friends on this page.</p>
    if (arrival === 'here' && !place?.username)
      return (
        <div className="friends-first">
          <p className="pass-note">Friends find each other by username.</p>
          <button className="pass-next" onClick={() => (sound.pick(3), setNaming(true))}>
            <b>Pick a Username</b>
          </button>
        </div>
      )
    if (!list) return arrival === 'offline' ? <p className="pass-note">{NO_FRIEND.offline}</p> : <Dots />
    return <Lists list={list} note={note} row={row} friendRow={friendRow} onAnswer={(what, who) => void answer(what, who)} />
  }
  return (
    <Night title="Friends" game={game} onBack={onBack}>
      {() => (
        <PageBox key="list" name="Friends" color={GREEN} className="friends-page" onBack={onBack}>
          <div className="setup-page">{inside()}</div>
        </PageBox>
      )}
    </Night>
  )
}

interface ListsProps {
  list: FriendList
  note: string
  row: (who: Somebody, kind: string, more: ReactNode) => ReactNode
  friendRow: (friend: Friend) => ReactNode
  onAnswer: (what: 'accept' | 'decline' | 'take-back' | 'unblock', who: Somebody) => void
}
function Lists({ list: { friends, asks, asked, blocked }, note, row, friendRow, onAnswer }: ListsProps) {
  const [online, offline] = [friends.filter(({ isOnline }) => isOnline), friends.filter(({ isOnline }) => !isOnline).sort((one, two) => (two.seen ?? 0) - (one.seen ?? 0))]
  const part = (name: string, rows: ReactNode[], isAlways = false) =>
    (rows.length > 0 || isAlways) && (
      <section>
        <h3>
          {name}
          <span>{rows.length}</span>
        </h3>
        <ul>{rows}</ul>
      </section>
    )
  return (
    <>
      <Add />
      <p className="door-note" role="status">
        {note}
      </p>
      {part('Requests', asks.map((who) => row(who, 'asks', (
        <>
          <button className="friend-go" onClick={() => onAnswer('accept', who)}>Accept</button>
          <button className="friend-no" onClick={() => onAnswer('decline', who)}>Decline</button>
        </>
      ))))}
      {part('Online', online.map(friendRow), true)}
      {part('Offline', offline.map(friendRow))}
      {part('Asked', asked.map((who) => row(who, 'offline', <button className="friend-no" onClick={() => onAnswer('take-back', who)}>Take Back</button>)))}
      {part('Blocked', blocked.map((who) => row(who, 'offline', <button className="friend-no" onClick={() => onAnswer('unblock', who)}>Unblock</button>)))}
    </>
  )
}

/** A username and Add. Who was asked stands where the username was. */
function Add() {
  const [typed, setTyped] = useState('')
  const [says, setSays] = useState('username')
  const [isBad, setBad] = useState(false)
  const box = useRef<HTMLLabelElement>(null)
  const isBusy = useRef(false)
  const add = async () => {
    const username = typed.replace(/^@/, '')
    if (!username || isBusy.current) return
    isBusy.current = true
    const { no } = await addFriend(username)
    isBusy.current = false
    setTyped('')
    setBad(Boolean(no))
    setSays(no ? NO_FRIEND[no] : `Asked @${username}`)
    if (!no) return sound.coin()
    sound.drop()
    if (level() && box.current) kick(box.current, 1.03, 200)
  }
  return (
    <form
      className="friend-add"
      onSubmit={(event) => {
        event.preventDefault()
        void add()
      }}
    >
      <label ref={box} className={`pass-field ${isBad ? 'bad' : ''}`}>
        <span>@</span>
        <input
          value={typed}
          onChange={({ target }) => {
            setTyped(target.value.toLowerCase().replace(/[^a-z0-9._@]/g, '').slice(0, 17))
            setBad(false)
          }}
          placeholder={says}
          aria-label="Username of a friend"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
        />
        <button type="submit">Add</button>
      </label>
      <span className="sr-only" role="status">
        {says === 'username' ? '' : says}
      </span>
    </form>
  )
}

// ---------- On somebody's profile ----------

/** What can be done with somebody, on their page. Removing and blocking ask once more. */
export function FriendWays({ username, game }: { username: string; game: Game }) {
  const list = useFriends()
  const [sure, setSure] = useState<'remove' | 'block' | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    look(true)
    return () => look(false)
  }, [])
  useEffect(() => {
    if (!sure) return
    const timer = setTimeout(() => setSure(null), 4000)
    return () => clearTimeout(timer)
  }, [sure])
  const isIn = (all: readonly Somebody[] | undefined) => all?.some((each) => each.username === username) ?? false
  const friend = list?.friends.find((each) => each.username === username)
  const run = async (what: Parameters<typeof withFriend>[0] | 'add') => {
    setSure(null)
    setNote('')
    const isGood = what === 'add' || what === 'accept'
    if (isGood) sound.coin()
    else sound.drop()
    const { no } = what === 'add' ? await addFriend(username) : await withFriend(what, username)
    if (no) setNote(NO_FRIEND[no])
  }
  const way = (what: Parameters<typeof run>[0], name: string) => (
    <button key={what} onClick={() => void run(what)}>
      {name}
    </button>
  )
  const careful = (what: 'remove' | 'block', name: string) => (
    <button key={what} className={sure === what ? 'sure' : ''} onClick={() => (sure === what ? void run(what) : (sound.pick(2), setSure(what)))}>
      {sure === what ? 'Sure?' : name}
    </button>
  )
  const ways = () => {
    // Without a line there is nothing to say about them. The page of friends explains what is missing.
    if (!list) return <button onClick={() => (sound.pick(3), go({ screen: 'friends', game }))}>Add Friend</button>
    if (friend) return [careful('remove', 'Remove Friend'), careful('block', 'Block')]
    if (isIn(list.blocked)) return way('unblock', 'Unblock')
    if (isIn(list.asks)) return [way('accept', 'Accept'), way('decline', 'Decline'), careful('block', 'Block')]
    if (isIn(list.asked)) return [<button key="asked" disabled>Asked</button>, careful('block', 'Block')]
    return [way('add', 'Add Friend'), careful('block', 'Block')]
  }
  return (
    <>
      {friend && <p className={`sheet-stand ${friend.isOnline ? 'on' : ''}`}>{friend.isOnline || friend.seen === null ? standOf(friend) : `Seen ${standOf(friend)}`}</p>}
      <div className="sheet-ways">{ways()}</div>
      {note && (
        <p className="pass-note" role="status">
          {note}
        </p>
      )}
    </>
  )
}
