import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { nameOf } from '../../engine/people'
import { ONLINE } from '../../online/games'
import { eyeAt, MOST_WATCHERS, typedPassword, type RoomNews, type RoomSeat } from '../../online/messages'
import type { GameSettings } from '../../games/taroker/settings'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { REFUSALS, say, takeOver, useOnline, type Online, type OnTable } from '../online'
import { askFirst, go, goBack, goOn, type RoomPage } from '../router'
import { COLORS, useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Portrait, Sitter } from '../table/Portrait'
import { LeaveQuestion } from '../table/LeaveQuestion'
import { Reconnecting } from '../table/Reconnecting'
import { screenFor, type Screen, type Shape } from '../table/screen'
import { useStayAwake } from './stayAwake'
import { chooseFor } from '../taroker/setup/chosen'
import { Setup } from '../taroker/setup/Setup'
import { TarokerInRoom } from '../taroker/TarokerGame'
import { isOutOf } from '../warot/tournament/boardData'
import { WarotInRoom } from '../warot/WarotGame'
import { Night, PageBox } from './Night'
import { qrCode } from './qr'
import { becauseOf } from './Tables'
import { You } from './You'

export const GAME_COLORS: Record<Game, string> = { taroker: '#6f8fe8', warot: '#d9554a' }
const GREEN = '#3fc79a'


/** Everything at the address of a table: the way in, the table itself, what can be opened at it, and its games. */
export function Room({ id, page }: { id: string; page?: RoomPage }) {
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
      {table ? <Game table={table} isWatching={online.you < 0} /> : <InRoom online={online} news={news} page={page} onBack={() => (sound.drop(), goOn({ screen: 'game', game: news.game }))} />}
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

function InRoom({ online, news, page, onBack }: { online: Online; news: RoomNews; page?: RoomPage; onBack: () => void }) {
  const { you } = online
  const isHost = news.host === you
  const [person] = useMyPeople()
  // Everyone sees a new name or character at once.
  useEffect(() => void say({ type: 'person', person }), [person])
  // The windows with the settings show those of the room.
  const { settings, game } = news
  useLayoutEffect(() => {
    if (game !== 'taroker') return
    chooseFor({ settings: settings as GameSettings, onChange: isHost ? (next) => say({ type: 'settings', settings: next }) : null })
    return () => chooseFor(null)
  }, [settings, game, isHost])

  if (page === 'you') return <You game={game} parent={{ screen: 'room', id: news.id }} />
  if (page && game === 'taroker') return <Setup page={page === 'all' ? null : page} room={{ id: news.id, isHost }} />
  return (
    <Night title={`A table of ${GAME_INFO[game].name}`} game={game} onBack={onBack}>
      {(screen) => <Lobby news={news} you={you} password={online.password} screen={screen} onBack={onBack} />}
    </Night>
  )
}

/** The ways in, and everyone at one long table. */
function Lobby({ news, you, password, screen, onBack }: { news: RoomNews; you: number; password: string; screen: Screen; onBack: () => void }) {
  const { id, game, seats, host, watchers } = news
  const isHost = host === you
  const [least, most] = ONLINE[game].seats
  const isWatching = you < 0
  // A computer player gives up its seat.
  const hasPlace = seats.length < most || seats.some(({ kind, away }) => kind === 'computer' || away === 'played')
  const open = (page: RoomPage) => {
    sound.pick(3)
    go({ screen: 'room', id, page })
  }
  // Only whoever comes in while you are here rises from below the table.
  const isFirst = useRef(true)
  useEffect(() => void (isFirst.current = false), [])
  return (
    <PageBox
      // From three players on, Warot is a tournament.
      name={game === 'warot' && seats.length > 2 ? 'Warot Tournament' : GAME_INFO[game].name}
      color={GAME_COLORS[game]}
      className={isShort(screen) ? 'room short' : 'room'}
      onBack={onBack}
      right={
        game === 'taroker' && (
          <button className="setup-reset" onClick={() => open('all')}>
            {isHost ? 'Settings' : 'See Settings'}
          </button>
        )
      }
    >
      <Invite id={id} password={isHost ? password : null} isLocked={news.isLocked} />
      <ul className="room-seats">
        {seats.map((seat, i) => (
          <Seat
            key={`${i} ${seat.kind}`}
            seat={seat}
            place={i}
            screen={screen}
            isHost={i === host}
            isNew={seat.kind === 'person' && i !== you && !isFirst.current}
            onYou={i === you ? () => open('you') : undefined}
            onRemove={isHost && seat.kind === 'computer' && seats.length > least ? () => say({ type: 'seat', change: i }) && sound.drop() : undefined}
          />
        ))}
        {isHost && seats.length < most && (
          <li className="room-seat add">
            <button onClick={() => say({ type: 'seat', change: 'add' }) && sound.pick(4)} aria-label="Add a computer player">
              +
            </button>
          </li>
        )}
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
      {isHost ? (
        <button className="room-start" onClick={() => say({ type: 'start' }) && sound.pick(6)}>
          <b>Start</b>
        </button>
      ) : (
        <Dots label="Waiting for the host" />
      )}
    </PageBox>
  )
}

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
function Invite({ id, password, isLocked }: { id: string; password: string | null; isLocked: boolean }) {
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

/** How high everyone at the table is, in u. */
const TALL: Record<Shape, number> = { computer: 23.3, sideways: 15.6, upright: 18.2 }
/** A browser's bars leave an upright phone less high than it is. Then everything moves closer together, so that Start stays in sight. */
const isShort = ({ shape, height }: Screen) => shape === 'upright' && height < 116
const tallIn = (screen: Screen) => (isShort(screen) ? Math.max(10, Math.min(TALL.upright, (0.94 * screen.height - 60.8) / 2)) : TALL[screen.shape])

function Seat({ seat, place, screen, isHost, isNew, onYou, onRemove }: { seat: RoomSeat; place: number; screen: Screen; isHost: boolean; isNew: boolean; onYou?: () => void; onRemove?: () => void }) {
  const { person, kind, away } = seat
  const box = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    if (!isNew) return
    sound.pick(6)
    if (level()) move(box.current!, [{ translate: '0 30%', opacity: 0 }, { translate: '0 0', opacity: 1 }], 220, { easing: 'steps(6)' })
    // Only for whoever has just come.
  }, [])
  const name = nameOf(person)
  const sitter = <Sitter person={person} tall={tallIn(screen)} u={screen.u} place={place} />
  return (
    <li ref={box} className={`room-seat ${kind} ${away ? 'away' : ''}`} style={{ '--c': COLORS[person.color] } as CSSProperties}>
      {onYou ? (
        <button className="room-you" onClick={onYou} aria-label="Change your name and character">
          {sitter}
        </button>
      ) : (
        <span className="room-you">{sitter}</span>
      )}
      <b>
        {isHost && <PixelPicture name="crown" label="Host" />}
        {kind === 'computer' && <PixelPicture name="chip" label="Computer player" />}
        {away && <PixelPicture name="plug" label="No connection" />}
        {name}
      </b>
      {onRemove && (
        <button className="room-remove" onClick={onRemove} aria-label={`Remove ${name}`}>
          –
        </button>
      )}
    </li>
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
