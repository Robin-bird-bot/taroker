import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Game } from '../../data'
import type { Suit } from '../../engine/cards'
import { COPIES, idIn, kindIn } from '../../profile/cards'
import type { Drawn, Pack } from '../../profile/packs'
import { copiesOf } from '../../profile/profile'
import { burst, ring } from '../feel/particles'
import { lasting, level, move, speed } from '../feel/run'
import { shopSound } from '../feel/shopSounds'
import { sound } from '../feel/sound'
import { cardName, cardText } from '../profile/deckCards'
import { askServer, useProfile } from '../profile/store'
import type { Screen } from '../table/screen'
import { Back, Face, TALL } from './faces'
import { burstSound, openingKind, openSky, type Sky } from './openingSky'
import { BURDEN_COLORS, burdenColor, packLook } from './packLooks'
import { PackPicture } from './PackPicture'
import './opening.css'

/*
 * A pack is opened: it flies in from the shelf, shakes, tears open, and its cards come out face down and are turned over one by
 * one. A press opens it, another one skips the rest. Nothing here decides anything: what is inside was drawn long before.
 * From design/feel/shop-pack-opening.js.
 */

interface Props {
  pack: Pack
  drawn: Drawn[]
  /** So many may be kept, if there is a choice. */
  keep: number | null
  /** Where it was on the shelf. */
  from: DOMRect | null
  game: Game
  day: number
  screen: Screen
  onClose: () => void
}
const GOLD = '#ffc62e'
const middleOf = (element: Element): [number, number] => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return [left + width / 2, top + height / 2]
}

/** How wide the cards can be, and how many go in a row, so that all of them fit. */
function fit(drawn: readonly Drawn[], isChoice: boolean, { shape, u }: Screen) {
  const [wide, high] = [innerWidth * 0.94, innerHeight * (isChoice ? (shape === 'sideways' ? 0.69 : 0.74) : 0.86)]
  const tall = Math.max(...drawn.map(({ card }) => TALL[kindIn(card)]))
  const [gap, words] = [1.8 * u, (shape === 'sideways' ? 7.6 : 7.4) * u]
  let best = { width: 0, columns: 1 }
  for (let columns = 1; columns <= drawn.length; columns++) {
    const rows = Math.ceil(drawn.length / columns)
    const width = Math.min((wide - gap * (columns - 1)) / columns, ((high - gap * (rows - 1)) / rows - words) / tall)
    if (width > best.width) best = { width, columns }
  }
  return { ...best, width: Math.min(best.width, (shape === 'computer' ? 24 : 30) * u) }
}

export function Opening({ pack, drawn, keep, from, game, day, screen, onClose }: Props) {
  const look = packLook(pack, day)
  const kind = openingKind(look.wrapper)
  const isGolden = drawn.some(({ golden }) => golden)
  const count = drawn.length
  const profile = useProfile()
  const [state, setState] = useState<'shut' | 'busy' | 'out' | 'open' | 'done'>(() => (level() ? 'shut' : 'open'))
  const [turned, setTurned] = useState<ReadonlySet<number>>(() => new Set(level() ? [] : drawn.keys()))
  const [chosen, setChosen] = useState<readonly number[]>([])
  const [about, setAbout] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [isAsking, setAsking] = useState(false)
  const { width, columns } = useMemo(() => fit(drawn, keep !== null, screen), [drawn, keep, screen])
  const density = window.devicePixelRatio || 1
  const step = Math.max(1, Math.floor(Math.min((innerHeight * 0.6) / 190, (innerWidth * 0.56) / 112) * density) / density)
  const [box, canvas, packet, body, top, cut] = [useRef<HTMLDivElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLElement>(null)]
  const sky = useRef<Sky | null>(null)
  const isFloating = useRef(false)
  /** The show that runs right now. */
  const show = useRef({ isFast: false, isGone: false, go: () => {} })
  const pictures = () => [...box.current!.querySelectorAll<HTMLElement>('.opening-picture')]

  const wait = (ms: number) => (show.current.isFast ? Promise.resolve() : new Promise<void>((done) => {
    show.current.go = done
    setTimeout(done, lasting(ms))
  }))
  /** A sound or a light a little later, unless somebody has gone on by then. */
  const after = (ms: number, act: () => void) => void setTimeout(() => !show.current.isGone && !show.current.isFast && act(), lasting(ms))

  // ---------- It flies in ----------
  useLayoutEffect(() => {
    show.current = { isFast: false, isGone: false, go: () => {} }
    box.current!.focus({ preventScroll: true })
    const own = (sky.current = openSky(canvas.current!, kind, look.color, 86 * step, 50 * step))
    // An Alternate Pack does not tell which Burden is in it.
    const turning = pack.id === 'burden' && level() ? setInterval(() => void (own.isOpen || (own.color = BURDEN_COLORS[Math.floor(performance.now() / 312) % BURDEN_COLORS.length])), 100) : undefined
    if (!level()) Object.assign(own, { strength: 0.5, color: isGolden ? GOLD : own.color })
    else {
      sound.whoosh()
      const [x, y] = middleOf(packet.current!)
      const [left, down, small] = from ? [from.left + from.width / 2 - x, from.top + from.height / 2 - y, from.width / (112 * step)] : [0, innerHeight * 0.5, 0.4]
      const larger = (share: number) => small + (1 - small) * share
      move(packet.current!, [
        { translate: `${left}px ${down}px`, scale: `${small} ${small}`, filter: 'brightness(1)' },
        { scale: `0 ${larger(0.4)}`, filter: 'brightness(1)', offset: 0.28 },
        { scale: `${-larger(0.55)} ${larger(0.55)}`, filter: 'brightness(0.3)', offset: 0.42 },
        { scale: `0 ${larger(0.85)}`, filter: 'brightness(0.3)', offset: 0.56 },
        { translate: '0 0', scale: '1.12 1.12', filter: 'brightness(1.3)', offset: 0.82 },
        { translate: '0 0', scale: '1 1', filter: 'brightness(1)' },
      ], 620, { easing: 'steps(5)' }).onfinish = () => {
        if (!isFloating.current) packet.current?.classList.add('floats')
      }
      after(520, () => {
        if (isFloating.current) return
        sound.slam(1)
        ring([x, y], look.color, 70, 4)
        burst([x, y + 80 * step], { n: 26, colors: [look.color, '#cfc0e0', '#fff6d8'], speed: 2.8, up: 0.6, life: 26, spread: 110 * step })
      })
    }
    return () => {
      show.current.isGone = true
      isFloating.current = false
      clearInterval(turning)
      own.stop()
    }
  }, [])

  // ---------- It opens ----------
  const turnOver = (i: number, picture: HTMLElement) => {
    const { golden } = drawn[i]
    const turn = () => {
      setTurned((before) => new Set(before).add(i))
      if (show.current.isGone) return
      if (golden) {
        ring(middleOf(picture), '#ffd24a', 110, 5)
        burst(middleOf(picture), { n: show.current.isFast ? 24 : 64, colors: ['#fff6c8', '#ffd24a', '#f0a01c', '#ffffff'], speed: 4.4, up: 1.7, g: 0.12, life: 52, spread: 60 })
        if (!show.current.isFast) {
          sound.win(5)
          sound.coin()
        }
      } else if (!show.current.isFast) burst(middleOf(picture), { n: 12, colors: [look.color, '#fff6d8', '#ffffff'], speed: 2.6, up: 0.9, life: 22, spread: width * 0.5 })
    }
    if (show.current.isFast) return turn()
    sound.turn(i)
    sound.star(i, count)
    move(picture, [{ scale: '1 1' }, { scale: '0 1.06' }], 90, { easing: 'steps(4)' }).onfinish = () => {
      turn()
      move(picture, [{ scale: '0 1.06' }, { scale: '1.12 1.12', offset: 0.7 }, { scale: '1 1' }], 170, { easing: 'steps(7)' })
    }
  }
  /** Something special is under this one. */
  const tremble = async (picture: HTMLElement, isGold: boolean) => {
    picture.style.setProperty('--light', isGold ? '#ffd24a' : look.color)
    picture.classList.add('hums')
    if (!show.current.isFast) shopSound.tremble(0.62 / speed())
    move(picture, Array.from({ length: 22 }, (_, i) => ({ translate: `${(i % 2 ? 1 : -1) * (1 + i * 0.28)}px ${((i % 3) - 1) * i * 0.16}px`, scale: 1 + i * 0.006 })), 640)
    await wait(640)
    picture.classList.remove('hums')
  }
  const tear = async () => {
    const [own, mine] = [sky.current!, show.current]
    isFloating.current = true
    setState('busy')
    packet.current!.classList.remove('floats')
    // It shakes, harder and harder, and the light turns golden when there is a reason.
    Object.assign(own, { strength: 1, isPulling: true })
    const long = isGolden ? 1250 : 850
    move(packet.current!, Array.from({ length: 30 }, (_, i) => ({ translate: `${(i % 2 ? 1 : -1) * i * 0.26 * step}px ${(((i * 7) % 3) - 1) * i * 0.11 * step}px`, rotate: `${(i % 2 ? 1 : -1) * i * 0.12}deg`, scale: 1 + i * 0.0035 })), long, { fill: 'forwards' })
    for (let i = 0; i < long / 95; i++) after(i * 95, () => shopSound.strain(i, isGolden && i > 6))
    const shine = () => {
      own.color = GOLD
      packet.current?.classList.add('golden')
    }
    if (isGolden) after(620, shine)
    await wait(long)
    if (mine.isGone) return
    // It tears along the top.
    if (!mine.isFast) {
      shopSound.rip()
      sound.riffle(6)
      move(cut.current!, [{ width: '0%', opacity: 1 }, { width: '108%', opacity: 1 }], 210, { easing: 'steps(9)', fill: 'forwards' })
    }
    await wait(210)
    if (mine.isGone) return
    const theme = pack.id === 'burden' ? idIn(drawn[0].card).split('-')[0] : null
    Object.assign(own, { isPulling: false, isOpen: true, strength: 0.72, color: isGolden ? GOLD : theme ? burdenColor(theme) : look.color })
    if (/suit$/.test(pack.id)) own.suit = idIn(drawn[0].card).split('-')[0] as Suit
    own.burst()
    if (!mine.isFast) burstSound(kind)
    setState('out')
    cut.current!.style.visibility = 'hidden'
    const [x, y] = middleOf(packet.current!)
    ring([x, y - 80 * step], look.color, 100, 5)
    burst([x, y - 84 * step], { n: 60, colors: [look.color, isGolden ? '#ffd24a' : '#fff6d8', '#ffffff'], speed: 4.6, up: 1.9, g: 0.14, life: 46, spread: 100 * step })
    move(top.current!, [{ translate: '0 0', rotate: '0deg', opacity: 1 }, { translate: `${34 * step}px ${-46 * step}px`, rotate: '38deg', opacity: 1, offset: 0.45 }, { translate: `${78 * step}px ${30 * step}px`, rotate: '120deg', opacity: 0 }], 620, { easing: 'steps(14)', fill: 'forwards' })
    move(body.current!, [{ scale: '1 1' }, { scale: '1.16 0.9', offset: 0.3 }, { scale: '0.95 1.05', offset: 0.65 }, { scale: '1 1' }], 300, { easing: 'steps(9)' })
    if (kind === 'item' || kind === 'corrupted' || kind === 'fiery') move(box.current!, Array.from({ length: 12 }, (_, i) => ({ translate: `${(i % 2 ? 1 : -1) * (12 - i) * 0.7}px ${((i % 3) - 1) * (12 - i) * 0.5}px` })), 340)
    await wait(170)
    if (mine.isGone) return
    // Out of the opening, up, and down to their places.
    const all = pictures()
    const apart = count > 7 ? 60 : 95
    all.forEach((picture, i) => {
      picture.style.visibility = 'visible'
      if (mine.isFast) return
      const [a, b] = middleOf(picture)
      const [left, down, small] = [x - a, y - b, Math.min(0.9, (92 * step) / width)]
      const spin = kind === 'spell' || kind === 'hexed' ? 360 : kind === 'cards' ? (i - (count - 1) / 2) * 16 : 0
      move(picture, [
        { translate: `${left}px ${down}px`, scale: small * 0.8, rotate: '0deg' },
        { translate: `${left * 0.94}px ${down - 118 * step}px`, scale: small, rotate: `${spin * 0.5}deg`, offset: 0.42, easing: 'steps(7)' },
        { translate: '0 0', scale: 1, rotate: spin === 360 ? '360deg' : '0deg' },
      ], 560, { delay: i * apart, fill: 'backwards', easing: 'steps(6)' })
      after(i * apart, () => sound.draw(i))
      after(i * apart + 520, () => sound.land(0.5))
    })
    await wait(count * apart + 300)
    if (mine.isGone) return
    own.isOpen = false
    move(packet.current!, [{ translate: '0 0', rotate: '0deg' }, { translate: `0 ${-8 * step}px`, offset: 0.2 }, { translate: `0 ${innerHeight}px`, rotate: '14deg' }], mine.isFast ? 1 : 440, { easing: 'steps(13)', fill: 'forwards' })
    await wait(360)
    // And now one after the other is turned over.
    for (const [i, picture] of all.entries()) {
      if (mine.isGone) return
      const isGold = drawn[i].golden === true
      if (!mine.isFast && (isGold || count === 1)) await tremble(picture, isGold)
      if (mine.isGone) return
      turnOver(i, picture)
      await wait(isGold ? 620 : count > 7 ? 120 : 190)
    }
    if (mine.isGone) return
    own.strength = 0.5
    if (!mine.isFast) sound.built()
    setState('open')
  }
  const skip = () => {
    show.current.isFast = true
    show.current.go()
    for (const animation of box.current!.getAnimations({ subtree: true })) if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish()
  }

  // ---------- Keeping some of them ----------
  const isChoosing = keep !== null && state === 'open'
  const choose = (i: number) => {
    setAbout(i)
    setNote('')
    if (chosen.includes(i)) {
      sound.drop()
      setChosen(chosen.filter((each) => each !== i))
    } else if (chosen.length < keep!) {
      sound.pick((chosen.length + 1) * 2)
      setChosen([...chosen, i])
    } else sound.drop()
  }
  const take = async () => {
    if (isAsking) return
    setAsking(true)
    const answer = await askServer({ do: 'choose', keep: [...chosen] })
    if (show.current.isGone) return
    setAsking(false)
    if (!answer) return setNote('There is no connection right now. The pack waits for you.')
    sound.win(2)
    setState('done')
    if (!level()) return
    pictures().forEach((picture, i) => {
      if (!chosen.includes(i)) return
      burst(middleOf(picture), { n: 16, colors: ['#ffd24a', '#fff6c8', look.color], speed: 3, up: 1.2, life: 28, spread: width * 0.6 })
    })
  }

  // ---------- A press anywhere ----------
  const press = () => {
    if (state === 'shut') void tear()
    else if (state === 'busy' || state === 'out') skip()
    else if (!isChoosing) {
      sound.drop()
      onClose()
    }
  }
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!['Escape', 'Enter', ' '].includes(event.key)) return
    // Nobody leaves the shop from here, and a button that is pressed does its own work.
    event.stopPropagation()
    if (event.key !== 'Escape' && event.target instanceof Element && event.target.closest('button')) return
    event.preventDefault()
    press()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])

  const isOut = state === 'open' || state === 'done'
  const shownAbout = about === null ? null : drawn[about]
  return (
    <div ref={box} className={`opening is-${state} ${keep === null ? '' : 'with-choice'} ${chosen.length > 0 ? 'has-chosen' : ''}`} role="dialog" aria-modal="true" aria-label={look.name} tabIndex={-1} style={{ '--step': `${step}px`, '--tone': look.color, '--wide': `${width.toFixed(1)}px` } as CSSProperties} onClick={press}>
      <canvas ref={canvas} className="px" aria-hidden="true" />
      {!isOut && (
        <div ref={packet} className="opening-pack">
          <div ref={body}>
            <PackPicture wrapper={look.wrapper} picture={pack.id === 'chest' && state === 'out' ? 1 : undefined} />
          </div>
          <div ref={top}>
            <PackPicture wrapper={look.wrapper} picture={pack.id === 'chest' ? 0 : undefined} />
          </div>
          <i ref={cut} />
        </div>
      )}
      <div className="opening-cards" style={{ gridTemplateColumns: `repeat(${Math.min(columns, count)}, ${width.toFixed(1)}px)` }}>
        {drawn.map((each, i) => {
          const { card, golden } = each
          const isUp = turned.has(i)
          const has = copiesOf(profile, card)
          const isKept = state !== 'done' || keep === null || chosen.includes(i)
          const Tag = keep === null ? 'div' : 'button'
          return (
            <Tag
              key={i}
              className={`opening-card of-${kindIn(card)} ${isUp ? 'up' : ''} ${golden ? 'is-golden' : ''} ${chosen.includes(i) ? 'chosen' : ''} ${isKept ? '' : 'left'}`}
              {...(keep !== null && {
                'aria-pressed': chosen.includes(i),
                // Not disabled before that: a press on it still has to open the pack.
                tabIndex: isChoosing ? 0 : -1,
                onClick: (event: React.MouseEvent) => {
                  if (!isChoosing) return
                  event.stopPropagation()
                  choose(i)
                },
                onPointerEnter: (event: React.PointerEvent) => isChoosing && event.pointerType === 'mouse' && setAbout(i),
              })}
            >
              <span className="opening-picture" style={isOut ? { visibility: 'visible' } : undefined}>
                {isUp ? <Face game={game} of={each} /> : <Back game={game} of={card} color={look.color} />}
              </span>
              <b>{isUp ? cardName(card) : '\u00a0'}</b>
              <em>{!isUp ? '\u00a0' : golden ? 'Golden' : keep !== null && state !== 'done' ? `You have ${has}` : `${has} of ${COPIES}`}</em>
            </Tag>
          )
        })}
      </div>
      {keep !== null && state !== 'done' && (
        <div className="opening-choice" onClick={(event) => event.stopPropagation()}>
          <p role="status">
            {note || (shownAbout ? <><b>{cardName(shownAbout.card)}</b> {cardText(game, shownAbout.card)}{shownAbout.golden ? ' In gold.' : ''}</> : `Keep ${keep}`)}
          </p>
          <button disabled={chosen.length !== keep || isAsking || !isChoosing} onClick={() => void take()}>
            Keep <b>{chosen.length} of {keep}</b>
          </button>
        </div>
      )}
    </div>
  )
}
