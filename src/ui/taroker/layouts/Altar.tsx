import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { RitualText } from '../../../data'
import { sound } from '../../feel/sound'
import { useSettings } from '../../settings'
import type { Screen } from '../../table/screen'
import type { AltarData, AltarPlace, HeldRitual, TableActions } from '../tableData'
import type { SkyInfo } from '../words'
import { SkyName } from '../pieces'
import { altarLayout, type Box } from './altarPlaces'
import { AtWorkHead } from './AtWork'
import { Held, ThrowAway } from './Held'
import { ritualArt, RitualItem, RitualList } from './Rituals'
import './altar.css'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const boxStyle = ({ x, y, wide, high }: Box): CSSProperties => ({ left: u(x), top: u(y), width: u(wide), height: u(high) })
/** After a lost round you hold this many. Only a Sigil gives more. */
const FULL_HAND = 5
/** Begin turns over several, one after another. In milliseconds. */
const BETWEEN = 130
/** How wide the note over a place is. */
const NOTE = { computer: 34, sideways: 30, upright: 30 }

const COUNT = ['one Ritual', 'two Rituals', 'three Rituals']

interface Props {
  altar: AltarData
  sky: SkyInfo | null
  screen: Screen
  ready: boolean
  actions: Pick<TableActions, 'place' | 'takeBack' | 'throwAway' | 'turnOver' | 'begin'>
}

/** Where Rituals are played: those you hold above, the stone with its three places below. The game waits here, also after a reload. */
export function Altar({ altar: { held, places, isOver }, sky, screen, ready, actions }: Props) {
  const layout = altarLayout(screen, held.length)
  /** The Ritual that asks whether to really throw it away. */
  const [sure, setSure] = useState<number | null>(null)
  /** The one that needs another, and is asking which. */
  const [asking, setAsking] = useState<HeldRitual | null>(null)
  /** What is explained above the stone: a place with something on it, or why a Ritual cannot be placed. */
  const [note, setNote] = useState<{ x: number; parts: RitualText[]; text?: string } | null>(null)
  const isStill = useSettings().effects === 'off'
  /** New Rituals that have been told to turn over, and how long each still waits. */
  const [told, setTold] = useState(new Map<number, number>())
  const open = (closed: HeldRitual[]) => {
    const fresh = closed.filter(({ ritual }) => !told.has(ritual.id))
    if (fresh.length > 0) setTold(new Map([...told, ...fresh.map(({ ritual }, i) => [ritual.id, i * BETWEEN] as const)]))
  }
  /** The first press turns over what still lies face down. */
  const begin = () => {
    clear()
    const closed = held.filter(({ isClosed }) => isClosed)
    if (closed.length > 0) open(closed)
    else actions.begin()
  }

  const clear = () => {
    setSure(null)
    setNote(null)
  }
  const pick = (each: HeldRitual) => {
    clear()
    const { ritual, refusal, partners } = each
    if (refusal) {
      sound.drop()
      return setNote({ x: screen.width / 2, parts: [], text: refusal })
    }
    if (partners && (partners.length > 1 || ritual.type === 'specialty')) {
      sound.pick(2)
      return setAsking(each)
    }
    actions.place(ritual.id, partners?.[0]?.id)
  }
  const askSure = (id: number) => {
    sound.tap()
    setNote(null)
    setSure(sure === id ? null : id)
  }
  const explain = (place: AltarPlace, i: number) => setNote({ x: layout.places[i].x + layout.places[i].wide / 2, parts: [place.ritual, ...place.small] })

  const { column, row } = layout.held
  return (
    <div
      className={`altar ${layout.isMany ? 'many' : ''} ${layout.perRow ? 'rows' : ''} ${held.length > FULL_HAND ? 'crowded' : ''} ${isOver ? 'over' : ''} ${isStill ? 'still' : ''}`}
      role="group"
      aria-label={`The altar: play up to ${COUNT[places.filter((place) => place !== 'locked').length - 1]}`}
      inert={!ready || isOver}
      onClick={(event) => event.target === event.currentTarget && clear()}
    >
      <ul className="altar-held" aria-label="Your Rituals" style={{ ...boxStyle(layout.held), '--item': u(layout.item), ...(column && { '--column': u(column) }), ...(row && { '--row': u(row) }) } as CSSProperties}>
        {held.map((each, i) => (
          <Held
            key={each.ritual.id}
            held={each}
            index={i}
            opensIn={told.get(each.ritual.id) ?? null}
            isSure={sure === each.ritual.id}
            onPick={() => pick(each)}
            onOpen={() => open([each])}
            onOpened={() => actions.turnOver(each.ritual.id)}
            onAskSure={() => askSure(each.ritual.id)}
            onThrowAway={() => (clear(), actions.throwAway(each.ritual.id))}
          />
        ))}
      </ul>

      <img className="altar-stone" src={ritualArt('altar')} alt="" style={boxStyle(layout.stone)} />
      {layout.flames.map((flame, i) => (
        <i
          key={i}
          className={`candle ${i === 0 || (places[i - 1] && places[i - 1] !== 'locked') ? 'lit' : ''}`}
          style={{ ...boxStyle(flame), '--flame': `url("${ritualArt('flame')}")`, animationDelay: `${-170 * i}ms` } as CSSProperties}
        />
      ))}
      {sky && (
        <p className="altar-sky" style={boxStyle(layout.carved)}>
          <span>
            <b>
              <SkyName name={sky.name} />
            </b>{' '}
            {sky.short}
          </span>
        </p>
      )}
      {places.map((place, i) => (
        <div key={i} className="altar-place" data-place={i} style={{ ...boxStyle(layout.places[i]), '--item': '100%' } as CSSProperties}>
          {place === 'locked' && <img className="altar-lock" src={ritualArt('lock')} alt="A place that is still locked" />}
          {place && place !== 'locked' && (
            <>
              <button
                aria-label={place.isOld ? `${place.ritual.name}, still in play` : `Take back ${place.ritual.name}`}
                onPointerEnter={(event) => event.pointerType === 'mouse' && explain(place, i)}
                onPointerLeave={(event) => event.pointerType === 'mouse' && setNote(null)}
                onClick={() => {
                  if (!place.isOld) return clear(), actions.takeBack(place.at)
                  askSure(place.ritual.id)
                  if (sure !== place.ritual.id) explain(place, i)
                }}
              >
                <RitualItem ritual={place.ritual} stands>
                  {place.small.map(({ id, art }) => (
                    <img key={id} className="ritual-small" src={ritualArt(art.replace(/^rituals\/|\.png$/g, ''))} alt="" />
                  ))}
                </RitualItem>
              </button>
              {place.isOld && sure === place.ritual.id && <ThrowAway onClick={() => (clear(), actions.throwAway(place.ritual.id))} />}
            </>
          )}
        </div>
      ))}
      <button className="tb blue named altar-begin" style={boxStyle(layout.begin)} onClick={begin}>
        Begin
      </button>

      {note && (
        <div
          className="box altar-note"
          role="status"
          style={{
            maxWidth: u(NOTE[screen.shape]),
            left: u(Math.max(NOTE[screen.shape] / 2 + 1, Math.min(screen.width - NOTE[screen.shape] / 2 - 1, note.x))),
            bottom: u(screen.height - layout.places[0].y + 1),
          }}
        >
          {note.text}
          {note.parts.map(({ id, name, text }) => (
            <span key={id}>
              <b>{name}</b>
              {text}
            </span>
          ))}
        </div>
      )}
      {asking && (
        <Partners
          held={asking}
          onClose={() => setAsking(null)}
          onPick={(partner) => {
            setAsking(null)
            actions.place(asking.ritual.id, partner)
          }}
        />
      )}
    </div>
  )
}

/** Which Ritual it is attached to, wrapped around or finds. A click beside the list calls it off. */
function Partners({ held: { partners, worker }, onPick, onClose }: { held: HeldRitual; onPick: (id: number) => void; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current!.querySelector('button')?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="altar-partners" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={list} className="box panel ritual-panel" role="dialog" aria-label={`${worker.name}: ${worker.wants}`}>
        <AtWorkHead {...worker} />
        <RitualList rituals={partners ?? []} onPick={onPick} />
      </div>
    </div>
  )
}
