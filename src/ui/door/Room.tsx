import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { GAME_INFO, type Game } from '../../data'
import { nameOf } from '../../engine/people'
import { ONLINE } from '../../online/games'
import type { RoomNews, RoomSeat } from '../../online/messages'
import type { GameSettings } from '../../games/taroker/settings'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { REFUSALS, say, takeOver, useOnline, type Online, type OnTable } from '../online'
import { askFirst, go, goBack, goOn, type RoomPage } from '../router'
import { COLORS, useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import { Sitter } from '../table/Portrait'
import { LeaveQuestion } from '../table/LeaveQuestion'
import { Reconnecting } from '../table/Reconnecting'
import { screenFor, type Screen, type Shape } from '../table/screen'
import { useStayAwake } from './stayAwake'
import { chooseFor } from '../taroker/setup/chosen'
import { Setup } from '../taroker/setup/Setup'
import { TarokerInRoom } from '../taroker/TarokerGame'
import { WarotInRoom } from '../warot/WarotGame'
import { Join } from './Join'
import { Night, PageBox } from './Night'
import { qrCode } from './qr'
import { You } from './You'

export const GAME_COLORS: Record<Game, string> = { taroker: '#6f8fe8', warot: '#d9554a' }
const GREEN = '#3fc79a'

interface Props {
  code: string
  page?: RoomPage
  onCode: (code: string) => Promise<string | null>
}

/** Everything at the address of a room: the way in, the room itself, what can be opened in it, and its games. */
export function Room({ code, page, onCode }: Props) {
  const online = useOnline()
  const back = () => goBack({ screen: 'menu' })
  if (!online || online.code !== code || (!online.news && online.status !== 'refused')) {
    return (
      <Night title={`Room ${code}`} onBack={back}>
        {() => (
          <PageBox name={code} color={GREEN} className="join" onBack={back}>
            <Dots />
          </PageBox>
        )}
      </Night>
    )
  }
  const { status, why, news, table } = online
  if (status === 'refused') {
    if (why === 'elsewhere' || why === 'version') return <Away text={REFUSALS[why]} button={why === 'version' ? 'Load again' : 'Play here'} onBack={back} onClick={why === 'version' ? () => location.reload() : takeOver} />
    return <Join onCode={onCode} problem={REFUSALS[why as 'no-room']} />
  }
  return (
    <>
      {table ? <Game table={table} /> : <InRoom online={online} news={news!} page={page} onBack={back} />}
      {status === 'lost' && <Reconnecting />}
    </>
  )
}

/** A game with everyone in the room. Leaving it is asked first, also when the browser's own Back is used. */
function Game({ table }: { table: OnTable }) {
  const [isLeaving, setLeaving] = useState(false)
  useStayAwake()
  const ask = () => setLeaving(true)
  useEffect(() => askFirst(ask), [])
  return (
    <>
      {table.news.game === 'taroker' ? <TarokerInRoom table={table} onLeave={ask} /> : <WarotInRoom table={table} onLeave={ask} />}
      {isLeaving && <LeaveQuestion screen={screenFor(window.innerWidth, window.innerHeight)} onStay={() => setLeaving(false)} onLeave={() => goOn({ screen: 'menu' })} />}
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

  if (page === 'you') return <You parent={{ screen: 'room', code: news.code }} />
  if (page && game === 'taroker') return <Setup page={page === 'all' ? null : page} room={{ code: news.code, isHost }} />
  return (
    <Night title={`Room ${news.code}`} onBack={onBack}>
      {(screen) => <Lobby news={news} you={you} screen={screen} onBack={onBack} />}
    </Night>
  )
}

/** The code, and everyone at one long table. */
function Lobby({ news, you, screen, onBack }: { news: RoomNews; you: number; screen: Screen; onBack: () => void }) {
  const { code, game, seats, host } = news
  const isHost = host === you
  const [least, most] = ONLINE[game].seats
  const open = (page: RoomPage) => {
    sound.pick(3)
    go({ screen: 'room', code, page })
  }
  // Only whoever comes in while you are here rises from below the table.
  const isFirst = useRef(true)
  useEffect(() => void (isFirst.current = false), [])
  return (
    <PageBox
      name={GAME_INFO[game].name}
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
      <Invite code={code} />
      <ul className="room-seats">
        {seats.map((seat, i) => (
          <Seat
            key={`${i} ${seat.kind} ${seat.kind === 'person' ? '' : seat.person.name}`}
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
function Invite({ code }: { code: string }) {
  const link = new URL(`./${code}`, document.baseURI).href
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
      <div className="code big" role="img" aria-label={`Room code ${[...code].join(' ')}`}>
        {[...code].map((letter, i) => (
          <i key={i}>{letter}</i>
        ))}
      </div>
      <svg className="qr" viewBox={`-3 -3 ${width} ${width}`} shapeRendering="crispEdges" role="img" aria-label="QR code for this room">
        <rect x="-3" y="-3" width={width} height={width} fill="#fff6e6" />
        <path fill="#0b0c16" d={rows.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
      </svg>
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
    </div>
  )
}

/** How high everyone at the table is, in u. */
const TALL: Record<Shape, number> = { computer: 23.3, sideways: 15.6, upright: 18.2 }
/** A browser's bars leave an upright phone less high than it is. Then everything moves closer together, so that Start stays in sight. */
const isShort = ({ shape, height }: Screen) => shape === 'upright' && height < 108
const tallIn = (screen: Screen) => (isShort(screen) ? Math.max(10, Math.min(TALL.upright, (0.94 * screen.height - 53) / 2)) : TALL[screen.shape])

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
function Away({ text, button, onBack, onClick }: { text: string; button: string; onBack: () => void; onClick: () => void }) {
  return (
    <Night title={text} onBack={onBack}>
      {() => (
        <PageBox name="Join a Room" color={GREEN} className="join" onBack={onBack}>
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
