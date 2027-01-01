import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { packText, spellText } from '../../../games/warot/goods'
import type { Packed } from '../../../games/warot/state'
import { burst, ring } from '../../feel/particles'
import { lasting, level, move, nap, STOPPED } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle } from '../../feel/stage'
import type { Screen } from '../../table/screen'
import { plainText } from '../../cards/PixelTarot'
import { wareName } from '../itemLines'
import { TomeCard, WareCard } from '../pieces/Ware'
import { wareText } from '../wareText'
import { foilOf, foilOn, glide, type Foil, type Pack } from './foil'
import { kick } from '../../feel/moves'
import '../../feel/packs.css'

/** After this long a pack opens by itself, and cards that are all yours go on, in milliseconds. */
const [BY_ITSELF, READ] = [5200, 2600]
const Face = ({ one }: { one: Packed }) => ('card' in one ? <WareCard ware={{ cards: [one.card] }} /> : 'spell' in one ? <TomeCard spell={one.spell} /> : <WareCard ware={one} showText />)
/** Cards speak for themselves. */
const wordsOf = (one: Packed | undefined) => (!one || 'card' in one ? null : 'spell' in one ? { name: spellText(one.spell).name, text: spellText(one.spell).text } : { name: wareName(one), text: wareText(one) })
const isRare = (one: Packed) => !('card' in one) || !('rank' in one.card) || Number.isNaN(Number(one.card.rank))

interface Props {
  pack: Pack
  options: Packed[]
  /** Where you sit. What you keep flies there. */
  seat: number
  screen: Screen
  onKeep: (keep: number[]) => void
}
/**
 * Your own pack, in the middle of the screen. Drag along its top to tear it open, or click it. If you keep only some of what
 * comes out, you pick them. From design/feel/warot-pack-opening.js.
 */
export function OpenPack({ pack, options, seat, screen, onKeep }: Props) {
  const { shape, u } = screen
  const [isComputer, isSideways, isUpright] = [shape === 'computer', shape === 'sideways', shape === 'upright']
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const foil = useRef<Foil | null>(null)
  const held = useRef<{ x: number; isMoved: boolean; last: number } | null>(null)
  const [isOpen, setOpen] = useState(() => !level())
  const [isOut, setOut] = useState(() => !level())
  const [picked, setPicked] = useState<number[]>([])
  const [pointed, setPointed] = useState<number | null>(null)
  const isLeaving = useRef(false)
  const isOpening = useRef(false)
  const hasChoice = options.length > pack.count
  const colors = foilOf(pack.pack)

  const wide = (isComputer ? 26 : isSideways ? 19 : 27) * u
  const [x, y] = [window.innerWidth / 2, window.innerHeight * (isSideways ? 0.62 : 0.6)]
  const top = { x: x - wide / 2, y: y - wide * 0.7 + wide * 1.4 * 0.12 }

  // ---------- The cards, in one row or two ----------
  const count = options.length
  const perRow = isUpright && count > 3 ? Math.ceil(count / 2) : count
  const rows = Math.ceil(count / perRow)
  const isTall = options.some((one) => 'tarot' in one)
  const card = Math.min((isComputer ? 20 : isSideways ? 14.5 : isUpright && rows > 1 ? 15 : 16) * (isTall ? 0.86 : 1) * u, (window.innerWidth * 0.94) / (perRow * 1.12))
  const middleY = window.innerHeight * (isComputer ? 0.4 : isSideways ? 0.44 : 0.42)
  const placeOf = (i: number) => {
    const row = Math.floor(i / perRow)
    const inRow = row === rows - 1 ? count - row * perRow : perRow
    // Small text on a tilted card is hard to read, and some browsers lose it altogether.
    const turn = rows > 1 || isTall ? 0 : (i - (count - 1) / 2) * (hasChoice ? 1.4 : 4)
    return { x: ((i % perRow) - (inRow - 1) / 2) * card * (isUpright ? 1.04 : 1.12), y: (row - (rows - 1) / 2) * card * 1.62 + Math.abs(turn) * 0.5, turn }
  }

  const caught = (error: unknown) => {
    if (error !== STOPPED) console.error(error)
  }
  const bits = (along: number, n: number) => burst([top.x + wide * along, top.y], { n, colors, speed: 2.2, up: 1.3, g: 0.16, life: 30, size: 3 })
  const open = useEffectEvent(async () => {
    if (isOpening.current) return
    isOpening.current = true
    try {
      const own = foil.current
      if (own && level()) {
        const from = own.torn()
        let last = from
        sound.riffle(0)
        await glide(Math.max(90, (1 - from) * 380), (k) => {
          own.tear(from + (1 - from) * k)
          if (own.torn() - last < 0.09) return
          last = own.torn()
          bits(last, 5)
        })
        if (!box.current) return
        sound.magic()
        sound.star(3, 5)
        ring([x, top.y], colors[1], 70, 4)
        burst([x, top.y], { n: 46, colors, speed: 3.6, up: 1.5, g: 0.14, life: 40, spread: wide * 0.7 })
        void glide(240, own.lift)
      }
      flushSync(() => setOpen(true))
      const cards = [...box.current!.querySelectorAll<HTMLElement>('.pack-card')]
      const body = box.current!.querySelector('.pack-whole')
      if (level()) {
        if (body) move(body, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(3%)', opacity: 1, offset: 0.5 }, { transform: 'translateY(46%) scale(.94)', opacity: 0 }], 900, { fill: 'forwards', easing: 'steps(14)' })
        for (const [i, one] of cards.entries()) {
          const at = placeOf(i)
          const [whole, shut] = ['inset(-9% -9% -9% -9%)', 'inset(0 0 100% 0)']
          const from = top.y - middleY
          move(one, [
            { transform: `translate(0, ${from + card * 0.55}px) scale(.62)`, clipPath: shut },
            { transform: `translate(0, ${from - card * 0.25}px) scale(.7)`, clipPath: 'inset(0 0 0 0)', offset: 0.42 },
            { transform: `translate(${at.x * 1.04}px, ${at.y - card * 0.12}px) rotate(${at.turn * 1.6}deg) scale(1.08)`, clipPath: whole, offset: 0.82 },
            { transform: `translate(${at.x}px, ${at.y}px) rotate(${at.turn}deg)`, clipPath: whole },
          ], 560, { delay: i * 110, fill: 'backwards', easing: 'steps(16)' })
          setTimeout(() => box.current && (sound.pick(3 + i), sound.riffle(i)), lasting(i * 110))
        }
        await nap(560 + count * 110)
        cards.forEach((one, i) => {
          if (!isRare(options[i])) return
          const at = middle(one)
          ring(at, '#ffd36a', 50, 3)
          burst(at, { n: 16, colors: ['#ffd36a', '#fff6d8'], speed: 2.4, up: 0.9, life: 28, spread: card * 0.6 })
        })
      }
    } catch (error) {
      // Cut short, such as by turning the phone: the cards simply lie there.
      caught(error)
      flushSync(() => setOpen(true))
    }
    setOut(true)
  })

  useEffect(() => {
    if (isOpen) return
    foil.current = foilOn(canvas.current!, pack)
    const body = box.current!.querySelector('.pack-whole')!
    sound.whoosh()
    move(box.current!.querySelector('.pack-dark')!, [{ opacity: 0 }, { opacity: 1 }], 260, { easing: 'steps(6)' })
    move(body, [{ transform: `translate(0, ${-0.15 * window.innerHeight}px) scale(.35)` }, { transform: 'translate(0, -3%) scale(1.06)', offset: 0.8 }, { transform: 'none' }], 420, { easing: 'steps(14)' })
    const lands = setTimeout(() => sound.land(1), lasting(400))
    const byItself = setTimeout(() => void open(), lasting(420 + BY_ITSELF))
    return () => {
      clearTimeout(lands)
      clearTimeout(byItself)
    }
    // Only as it comes.
  }, [])

  const keep = useEffectEvent(async (which: number[]) => {
    if (isLeaving.current) return
    isLeaving.current = true
    const cards = [...(box.current?.querySelectorAll<HTMLElement>('.pack-card') ?? [])]
    try {
      if (level()) {
        if (which.length < cards.length) {
          sound.poof()
          cards.forEach((one, i) => which.includes(i) || move(one, [{ opacity: 1, filter: 'none' }, { opacity: 0, filter: 'grayscale(1) brightness(.4)', translate: '0 12%' }], 260, { easing: 'steps(7)', fill: 'forwards' }))
          await nap(240)
        }
        const home = document.querySelector(`.auc-screen [data-seat="${seat}"]`)
        const to = home ? middle(home) : ([x, 0] as const)
        move(box.current!.querySelector('.pack-dark')!, [{ opacity: 1 }, { opacity: 0 }], 260, { easing: 'steps(6)', fill: 'forwards' })
        which.forEach((i, n) => {
          const from = middle(cards[i])
          move(cards[i], [{ translate: '0 0', scale: 1 }, { translate: `${to[0] - from[0]}px ${to[1] - from[1]}px`, scale: 0.14 }], 300, { delay: n * 80, fill: 'both', easing: 'steps(11)' })
        })
        await nap(260 + which.length * 80)
        sound.land(0.7)
        kick(home, 1.2, 190)
      }
    } catch (error) {
      caught(error)
    }
    onKeep(which)
  })
  // All of it is yours: a look at it, and a click or a moment is enough.
  useEffect(() => {
    if (!isOut || hasChoice) return
    const timer = setTimeout(() => void keep(options.map((_, i) => i)), lasting(READ))
    return () => clearTimeout(timer)
  }, [isOut, hasChoice, options])

  const words = wordsOf(options[pointed ?? picked.at(-1) ?? -1])
  const pick = (i: number) => {
    if (isLeaving.current) return
    const has = picked.includes(i)
    if (!has && picked.length >= pack.count && pack.count > 1) return sound.drop()
    const next = has ? picked.filter((one) => one !== i) : pack.count === 1 ? [i] : [...picked, i]
    sound.pick(1 + next.length * 2)
    setPicked(next)
  }
  const pull = (event: PointerEvent) => {
    const own = held.current
    if (!own || !foil.current || isOpening.current) return
    const moved = Math.abs(event.clientX - own.x) / wide
    if (moved > 0.04) own.isMoved = true
    if (!own.isMoved) return
    const to = Math.min(1, moved * 1.25)
    if (to > own.last + 0.05) {
      own.last = to
      sound.pick(1 + Math.floor(to * 5))
      bits(to, 4)
    }
    foil.current.tear(to)
    if (to >= 0.92) void open()
  }
  return (
    <div
      ref={box}
      className="pack-open"
      role="dialog"
      aria-modal="true"
      aria-label={`${packText(pack.pack).name} Pack`}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        if (isOut && !hasChoice) void keep(options.map((_, i) => i))
      }}
    >
      <div className="pack-dark" />
      {(!isOpen || !isOut) && (
        <button
          className={`pack-whole ${isOpen ? '' : 'is-waiting'}`}
          aria-label={`Open the ${packText(pack.pack).name} Pack`}
          autoFocus
          disabled={isOpen}
          style={{ left: x - wide / 2, top: y - wide * 0.7, width: wide, height: wide * 1.4 }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            held.current = { x: event.clientX, isMoved: false, last: 0 }
          }}
          onPointerMove={pull}
          onPointerUp={() => {
            if (held.current) void open()
            held.current = null
          }}
          onPointerCancel={() => void (held.current = null)}
          onClick={(event) => event.detail === 0 && void open()}
        >
          <canvas ref={canvas} className="pack-foil" />
        </button>
      )}
      {isOpen &&
        options.map((one, i) => {
          const at = placeOf(i)
          const point = { onPointerEnter: (event: PointerEvent) => event.pointerType === 'mouse' && setPointed(i), onPointerLeave: () => setPointed(null) }
          const style = { left: x - card / 2, top: middleY - card * 0.7, width: card, transform: `translate(${at.x}px, ${at.y}px) rotate(${at.turn}deg)` }
          return hasChoice ? (
            <button key={i} className={`pack-card can-pick ${picked.includes(i) ? 'is-on' : ''}`} style={style} aria-pressed={picked.includes(i)} disabled={!isOut} onClick={() => pick(i)} {...point}>
              <Face one={one} />
            </button>
          ) : (
            <div key={i} className="pack-card" style={style} {...point}>
              <Face one={one} />
            </div>
          )
        })}
      {isOut && words && (
        <div className="auc-words pack-words" aria-live="polite" style={{ top: middleY + card * (0.8 * rows + (isTall ? 0.5 : 0.1)) }}>
          <b>{words.name}</b>
          <span>{plainText(words.text)}</span>
        </div>
      )}
      {isOut && hasChoice && (
        <button className="auc-pass is-blue pack-keep" disabled={picked.length !== pack.count} onClick={() => (sound.ready(2), void keep(picked.toSorted((a, b) => a - b)))}>
          Keep {pack.count}
        </button>
      )}
    </div>
  )
}
