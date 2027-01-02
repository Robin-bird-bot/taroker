import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { nameOf } from '../../engine/people'
import { ONLINE } from '../../online/games'
import { eyeAt, MOST_WATCHERS, typedPassword, type RoomNews, type RoomSeat } from '../../online/messages'
import type { GameSettings } from '../../games/taroker/settings'
import { readSettings } from '../../games/warot/settings'
import { sound } from '../feel/sound'
import { modeHere } from '../mode'
import { REFUSALS, say, takeOver, useOnline, type Online, type OnTable } from '../online'
import { askFirst, go, goBack, goOn, isPageOf, type RoomPage } from '../router'
import { chooseBot, chooseEveryBot, chosenBots, forgetBot } from '../table/bots'
import { useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait } from '../table/Portrait'
import { LeaveQuestion } from '../table/LeaveQuestion'
import { Reconnecting } from '../table/Reconnecting'
import { screenFor, type Screen } from '../table/screen'
import { useStayAwake } from './stayAwake'
import { chooseFor as chooseForTaroker } from '../taroker/setup/chosen'
import { Setup } from '../taroker/setup/Setup'
import { TarokerInRoom } from '../taroker/TarokerGame'
import { isOutOf } from '../warot/tournament/boardData'
import { chooseFor as chooseForWarot } from '../warot/setup/chosen'
import { Setup as WarotSetup } from '../warot/setup/Setup'
import { WarotInRoom } from '../warot/WarotGame'
import { refuse } from '../setup/controls'
import { BotWindow } from './BotWindow'
import { Night, PageBox } from './Night'
import { qrCode } from './qr'
import { AddSeat, GAME_COLORS, inFours, isShort, Seat, tallIn } from './Seats'
import { Decks } from '../profile/Decks'
import { Friends } from '../profile/Friends'
import { ProfilePage } from '../profile/ProfilePage'
import { EarnedHere } from '../profile/Earned'
import { hasServer, sendNow } from '../profile/store'
import { becauseOf } from './Tables'
import { You } from './You'

const GREEN = '#3fc79a'

/** Everything at the address of a table: the way in, the table itself, what can be opened at it, and its games. */
export function Room({ id, page, username }: { id: string; page?: RoomPage; username?: string }) {
  const online = useOnline()
  const isThis = online?.id === id
  const refusal = isThis && online.status === 'refused' ? online.why : null
  const game = isThis ? online.game : null
  const back = () => goBack(game ? { screen: 'game', game } : { screen: 'menu' })
  // There is no way in any more. The others that are open come next.
  const isShut = refusal === 'full' || refusal === 'no-room'
  useEffect(() => {
    if (!isShut || !game) return
    sound.drop()
    becauseOf(REFUSALS[refusal])
    go({ screen: 'tables', game }, { replace: true })
  }, [isShut, game])

  if (refusal === 'elsewhere' || refusal === 'version') {
    const isOld = refusal === 'version'
    return <Away text={REFUSALS[refusal]} game={game} button={isOld ? 'Load again' : 'Play here'} onBack={back} onClick={isOld ? () => location.reload() : takeOver} />
  }
  if (isShut && !game) return <Away text={REFUSALS[refusal]} game={null} button="Main Menu" onBack={back} onClick={back} />
  if (!isThis || !online.news || isShut) {
    return (
      <Night title="A table" game={game} onBack={back}>
        {() => (
          <PageBox name="One Moment" color={GREEN} className="join" onBack={back}>
            <Dots />
          </PageBox>
        )}
      </Night>
    )
  }
  const { status, news, table } = online
  return (
    <>
      {table ? <EarnedHere value={online.earned}><Game table={table} isWatching={online.you < 0} /></EarnedHere> : <InRoom online={online} news={news} page={page} username={username} onBack={() => (sound.drop(), goOn({ screen: 'game', game: news.game }))} />}
      {status === 'lost' && <Reconnecting />}
    </>
  )
}

/** A game with everyone in the room. Leaving it is asked first, also when the browser's own Back is used. Whoever only watches just goes. */
function Game({ table, isWatching }: { table: OnTable; isWatching: boolean }) {
  const [isLeaving, setLeaving] = useState(false)
  useStayAwake()
  const leave = () => goOn({ screen: 'game', game: table.news.game })
  const ask = () => (isWatching ? (sound.drop(), leave()) : setLeaving(true))
  useEffect(() => (isWatching ? undefined : askFirst(() => setLeaving(true))), [isWatching])
  return (
    <>
      {table.news.game === 'taroker' ? <TarokerInRoom table={table} onLeave={ask} /> : <WarotInRoom table={table} onLeave={ask} />}
      {isLeaving && <LeaveQuestion screen={screenFor(window.innerWidth, window.innerHeight)} isOut={isOutOf(table.sight.view)} onStay={() => setLeaving(false)} onLeave={leave} />}
    </>
  )
}

function InRoom({ online, news, page, username, onBack }: { online: Online; news: RoomNews; page?: RoomPage; username?: string; onBack: () => void }) {
  const { you } = online
  const isHost = news.host === you
  const [person] = useMyPeople()
  // Everyone sees a new name or character at once.
  useEffect(() => void say({ type: 'person', person }), [person])
  // A special colour it only believes once it has seen the profile.
  const dye = useRef(person.special)
  useEffect(() => {
    if (dye.current === person.special) return
    dye.current = person.special
    void sendNow().then(() => say({ type: 'deck', dye: true }))
  }, [person.special])
  // The windows with the settings show those of the room.
  const { settings, game, mode = 'basic' } = news
  useLayoutEffect(() => {
    modeHere(mode)
    return () => modeHere(null)
  }, [mode])
  // The room looks up the deck and the looks by itself, as soon as the server has them.
  const wasAway = useRef(false)
  useEffect(() => {
    if (page === 'decks') wasAway.current = true
    else if (wasAway.current) {
      wasAway.current = false
      void sendNow().then(() => say({ type: 'deck' }))
    }
  }, [page])
  useLayoutEffect(() => {
    const onChange = isHost ? (next: unknown) => void say({ type: 'settings', settings: next }) : null
    if (game === 'taroker') chooseForTaroker({ settings: settings as GameSettings, onChange })
    else chooseForWarot({ settings: readSettings(settings), onChange })
    return () => {
      chooseForTaroker(null)
      chooseForWarot(null)
    }
  }, [settings, game, isHost])

  if (page === 'decks') return <Decks game={game} onBack={() => goBack({ screen: 'room', id: news.id })} />
  if (page === 'you') return <You game={game} parent={{ screen: 'room', id: news.id }} />
  if (page === 'friends') return <Friends game={game} room={news.id} onBack={() => goBack({ screen: 'room', id: news.id })} />
  if (page === 'profile') return <ProfilePage game={game} username={username} parent={{ screen: 'room', id: news.id }} />
  const room = { id: news.id, isHost }
  if (page && game === 'taroker') return <Setup page={isPageOf('taroker', page) ? page : null} room={room} />
  if (page) return <WarotSetup page={isPageOf('warot', page) ? page : null} room={room} />
  return (
    <Night title={`A table of ${GAME_INFO[game].name}`} game={game} onBack={onBack}>
      {(screen) => <Lobby news={news} you={you} password={online.password} screen={screen} onBack={onBack} />}
    </Night>
  )
}

/** The ways in, and everyone at one long table. */
export function Lobby({ news, you, password, screen, onBack }: { news: RoomNews; you: number; password: string; screen: Screen; onBack: () => void }) {
  const { id, game, mode, seats, host, watchers } = news
  const isHost = host === you
  const [least, most] = ONLINE[game].seats
  const isWatching = you < 0
  const hasAdd = isHost && seats.length < most
  const isInFours = inFours(screen, seats.length, hasAdd)
  // A computer player gives up its seat.
  const hasPlace = seats.length < most || seats.some(({ kind, away }) => kind === 'computer' || away === 'played')
  const open = (page: RoomPage) => {
    sound.pick(3)
    go({ screen: 'room', id, page })
  }
  /** Which of the computer players this one is. The host's device remembers what was chosen for each. */
  const placeOf = (seat: number) => seats.slice(0, seat).filter(({ kind }) => kind === 'computer').length
  const computers = placeOf(seats.length)
  // Nobody can play with a deck that isn't ready.
  const isHeldUp = seats.some(({ deck, away }) => (deck === 'unready' || deck === 'asked') && away !== 'played')
  /** The seat of the one whose window is open. */
  const [chosenSeat, setChosenSeat] = useState<number | null>(null)
  // Only whoever comes in while you are here rises from below the table.
  const isFirst = useRef(true)
  useEffect(() => void (isFirst.current = false), [])
  const bot = chosenSeat !== null && isHost ? seats[chosenSeat] : undefined
  if (bot?.chosen) {
    const { person, chosen } = bot
    return (
      <BotWindow
        key="bot"
        game={game}
        person={person}
        chosen={chosen}
        screen={screen}
        onChoose={(next) => say({ type: 'bot', seat: chosenSeat!, chosen: next }) && chooseBot(game, placeOf(chosenSeat!), next)}
        onEvery={computers > 1 ? () => say({ type: 'bot', seat: 'all', chosen }) && chooseEveryBot(game, chosen) : undefined}
        onBack={() => (sound.drop(), setChosenSeat(null))}
      />
    )
  }
  return (
    <PageBox
      key="table"
      // From three players on, Warot is a tournament.
      name={`${game === 'warot' && seats.length > 2 ? 'Warot Tournament' : GAME_INFO[game].name}${mode === 'decks' ? ', Decks' : ''}`}
      color={GAME_COLORS[game]}
      className={['room', isShort(screen) && 'short', isInFours && 'in-fours'].filter(Boolean).join(' ')}
      onBack={onBack}
      right={
        <button className="setup-reset" onClick={() => open('all')}>
          {isHost ? 'Settings' : 'See Settings'}
        </button>
      }
    >
      <Invite id={id} password={isHost ? password : null} isLocked={news.isLocked} onFriends={hasServer ? () => open('friends') : undefined} />
      <ul className="room-seats">
        {seats.map((seat, i) => (
          <Seat
            key={`${i} ${seat.kind}`}
            seat={seat}
            place={i}
            u={screen.u}
            // Held sideways the ways in need some of their height.
            tall={Math.min(tallIn(screen, seats.length + Number(hasAdd), isInFours), screen.shape === 'sideways' ? 12.4 : Infinity)}
            isHost={i === host}
            isNew={seat.kind === 'person' && i !== you && !isFirst.current}
            onYou={i === you ? () => open('you') : undefined}
            onProfile={hasServer && seat.username ? () => (sound.pick(3), go({ screen: 'room', id, page: 'profile', username: seat.username! })) : undefined}
            onRemove={isHost && seat.kind === 'computer' && seats.length > least ? () => say({ type: 'seat', change: i }) && (forgetBot(game, placeOf(i)), sound.drop()) : undefined}
            deck={seat.deck && { ...deckWords(seat.deck), onOpen: i === you ? () => open('decks') : undefined }}
            kind={seat.chosen && { game, chosen: seat.chosen, onOpen: isHost ? () => (sound.pick(3), setChosenSeat(i)) : undefined }}
          />
        ))}
        {hasAdd && <AddSeat onAdd={() => say({ type: 'seat', change: 'add', chosen: chosenBots(game, computers + 1)[computers] }) && sound.pick(4)} />}
      </ul>
      <div className="room-watchers">
        <PixelPicture name="eye" label="Watching" />
        {watchers.length > 0 && (
          <ul>
            {watchers.map((person, i) => (
              <li key={i} title={nameOf(person)}>
                {host === eyeAt(i) && <PixelPicture name="crown" label="Host" />}
                <span className="sr-only">{nameOf(person)}</span>
                {you === eyeAt(i) ? (
                  <button className="watcher-you" onClick={() => open('you')} aria-label="Change your name and character">
                    <Portrait person={person} />
                  </button>
                ) : (
                  <Portrait person={person} />
                )}
              </li>
            ))}
          </ul>
        )}
        {(isWatching ? hasPlace : watchers.length < MOST_WATCHERS) && (
          <button className="room-watch" onClick={() => say({ type: isWatching ? 'sit' : 'stand' }) && sound.pick(4)}>
            {isWatching ? 'Take a Seat' : 'Watch'}
          </button>
        )}
      </div>
      {seats[you]?.deck === 'unready' && (
        <p className="room-deck">
          <span>Your deck isn't ready yet.</span>
          <button onClick={() => open('decks')}>Decks</button>
          <button onClick={() => say({ type: 'deck', start: true }) && sound.pick(4)}>First Deck</button>
        </p>
      )}
      {isHost ? (
        <button
          className="room-start"
          aria-disabled={isHeldUp}
          onClick={({ currentTarget }) => {
            if (isHeldUp) return refuse(currentTarget)
            if (say({ type: 'start' })) sound.pick(6)
          }}
        >
          <b>Start</b>
        </button>
      ) : (
        seats[you]?.deck !== 'unready' && <Dots label="Waiting for the host" />
      )}
    </PageBox>
  )
}

/** What the others may know of somebody's deck. Without a profile it is the one everybody begins with. */
const deckWords = (deck: NonNullable<RoomSeat['deck']>) =>
  deck === 'unready' ? { says: 'Not ready', isBad: true } : { says: deck === 'asked' ? '...' : deck.cards ? `${deck.cards} cards` : 'First deck' }

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Not allowed without a secure address. The old way still works there.
    const field = document.createElement('textarea')
    field.value = text
    document.body.append(field)
    field.select()
    document.execCommand('copy')
    field.remove()
  }
}
/** Both the QR code and the link lead straight to this table, without the password. */
function Invite({ id, password, isLocked, onFriends }: { id: string; password: string | null; isLocked: boolean; onFriends?: () => void }) {
  const link = new URL(`./t/${id}`, document.baseURI).href
  const rows = useMemo(() => qrCode(link), [link])
  const [copied, setCopied] = useState(0)
  useEffect(() => {
    if (copied === 0) return
    const timer = window.setTimeout(() => setCopied(0), 1400)
    return () => window.clearTimeout(timer)
  }, [copied])
  const width = rows.length + 6
  return (
    <div className="invite">
      <svg className="qr" viewBox={`-3 -3 ${width} ${width}`} shapeRendering="crispEdges" role="img" aria-label="QR code for this table">
        <rect x="-3" y="-3" width={width} height={width} fill="#fff6e6" />
        <path fill="#0b0c16" d={rows.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
      </svg>
      <div className="ways-in">
        <div className="ways-both">
        <button
          className="copy-link"
          onClick={() => {
            sound.coin()
            void copy(link)
            setCopied(copied + 1)
          }}
        >
          <PixelPicture name="link" />
          <span aria-live="polite">{copied ? 'Copied' : 'Copy Link'}</span>
        </button>
        {onFriends && (
          <button className="copy-link" onClick={onFriends}>
            <PixelPicture name="pals" />
            Friends
          </button>
        )}
        </div>
        {password !== null ? (
          <HostPassword password={password} />
        ) : (
          isLocked && (
            <span className="word on">
              <PixelPicture name="lock" label="This table has a password" />
            </span>
          )
        )}
      </div>
    </div>
  )
}

/** How long to wait for another letter before the password is sent. */
const TYPING = 350
/** Only the host has this. It is on as soon as anything is typed. */
function HostPassword({ password }: { password: string }) {
  const [typed, setTyped] = useState(password)
  const sent = useRef(password)
  const send = (now: string) => {
    if (now !== sent.current && say({ type: 'password', password: now })) sent.current = now
  }
  // Somebody else was the host until now, or this device has just come back.
  useEffect(() => {
    if (password === sent.current) return
    sent.current = password
    setTyped(password)
  }, [password])
  const last = useEffectEvent(() => send(typed))
  useEffect(() => {
    const timer = setTimeout(last, TYPING)
    return () => clearTimeout(timer)
  }, [typed])
  // Start or Back can come before the timer.
  useEffect(() => () => last(), [])
  return (
    <label className={`word ${typed ? 'on' : ''}`}>
      <PixelPicture name={typed ? 'lock' : 'unlock'} />
      <input
        value={typed}
        onChange={(event) => setTyped(typedPassword(event.target.value))}
        onBlur={() => send(typed)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        placeholder="No password"
        aria-label="Password"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
      />
    </label>
  )
}

export const Dots = ({ label = 'One moment' }: { label?: string }) => (
  <div className="dots" role="status" aria-label={label}>
    <i />
    <i />
    <i />
  </div>
)

/** The seat is not in this window any more. */
function Away({ text, game, button, onBack, onClick }: { text: string; game: Game | null; button: string; onBack: () => void; onClick: () => void }) {
  return (
    <Night title={text} game={game} onBack={onBack}>
      {() => (
        <PageBox name="This Table" color={GREEN} className="join" onBack={onBack}>
          <div className="setup-page">
            <p className="door-note">{text}</p>
            <button className="room-start" onClick={onClick}>
              <b>{button}</b>
            </button>
          </div>
        </PageBox>
      )}
    </Night>
  )
}
