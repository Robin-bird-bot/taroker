import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { Card } from '../../cards/Card'
import { burst, ring, WHITE } from '../../feel/particles'
import { frames, level, move, nap, soft, STOPPED } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { Screen, Shape } from '../../table/screen'
import { offerText, offerTitle, type OfferInfo } from '../info'
import { art, SUIT_GLOWS } from '../pieces/art'
import { PerkCard } from '../pieces/Perk'
import { TarotCard } from '../pieces/TarotCard'
import type { TablePlayer } from '../tableData'
import { Caption, Overlay } from './Overlay'
import { chosenPerk, chosenTarot, OwnTarots, type Chosen } from './OwnTarots'

/** How wide a card is, in u, with three to pick from and with more. */
const WIDE: Record<Shape, [three: number, more: number]> = { computer: [24, 21], sideways: [14.6, 14], upright: [15.4, 15] }
const TAROT_BACK = { kind: 'back', id: 'back', of: 'tarots' } as const

interface Props {
  title: string
  options: OfferInfo[]
  player: TablePlayer
  screen: Screen
  onTake: (option: number) => void
  onMenu: () => void
}

/** Pick one card out of a few. They turn up one by one. A click raises one, and Take keeps it. */
export function PickScreen({ title, options, player, screen, onTake, onMenu }: Props) {
  const box = useRef<HTMLDivElement>(null)
  /** How many are face up. */
  const [turned, setTurned] = useState(0)
  const [raised, setRaised] = useState<number | null>(null)
  const [pointed, setPointed] = useState<number | null>(null)
  const [isTaking, setTaking] = useState(false)
  /** Your own Tarots are shown instead. */
  const [isMine, setMine] = useState(false)
  const [about, setAbout] = useState<Chosen | null>(null)
  const isReady = turned === options.length && !isTaking
  const cards = () => [...box.current!.querySelectorAll<HTMLElement>('.option')]

  const arrive = useEffectEvent(async (isOn: () => boolean) => {
    // React must finish drawing first.
    await Promise.resolve()
    if (!isOn()) return
    const all = cards()
    if (level()) {
      all.forEach((card, i) => {
        const lean = (i - (all.length - 1) / 2) * 9
        move(card, [{ transform: `translateY(${60 * stage.u}px) rotate(${lean}deg)`, opacity: 0 }, { transform: 'translateY(-4%)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], 380, {
          delay: i * 85, fill: 'backwards', easing: 'ease-out',
        })
      })
      for (let i = 0; i < all.length; i++) {
        sound.draw(i)
        await nap(85)
      }
      await nap(330)
    }
    for (const [i, card] of all.entries()) {
      if (!isOn()) return
      const inner = card.firstElementChild as HTMLElement
      if (level()) {
        move(inner, [{ scale: '1 1' }, { scale: '0 1.05' }], 90, { fill: 'forwards' })
        await nap(92)
        if (!isOn()) return
      }
      flushSync(() => setTurned(i + 1))
      if (!level()) continue
      sound.flick(0.9)
      move(inner, [{ scale: '0 1.05' }, { scale: '1 1' }], 120, { fill: 'forwards' })
      welcome(options[i], card)
      await nap(95)
    }
  })
  useEffect(() => {
    let isOn = true
    void arrive(() => isOn)
      .catch((error: unknown) => {
        if (error !== STOPPED) console.error(error)
      })
      // Cut short, such as by turning the phone: they are simply all face up.
      .finally(() => isOn && setTurned(options.length))
    return () => void (isOn = false)
  }, [options.length])

  const raise = (i: number) => {
    if (!isReady) return
    sound.pick(raised === i ? 1 : 3)
    setRaised(raised === i ? null : i)
  }
  const take = async () => {
    if (raised === null || !isReady) return
    setTaking(true)
    sound.pick(4)
    try {
      if (level() && !isMine) await keep(cards(), raised)
    } catch (error) {
      if (error !== STOPPED) console.error(error)
    }
    onTake(raised)
  }

  const shown = pointed ?? raised
  const trying = raised === null ? null : (options[raised].perk ?? null)
  const [three, more] = WIDE[screen.shape]
  const ownPerk = chosenPerk(about, player.tarots, player.spare)
  const ownTarot = chosenTarot(about, player.tarots)
  const own = ownPerk ? { perk: ownPerk } : ownTarot ? { tarot: ownTarot } : null
  const said = isMine ? own : shown !== null && shown < turned ? options[shown] : null

  return (
    <Overlay label={title} screen={screen} className="pick-screen" onMenu={onMenu}>
      <h2>{isMine ? 'Your Tarots' : title}</h2>
      <div className={`two-sides ${isMine ? 'is-mine' : ''}`}>
        <div ref={box} className={`options of-${options.length} ${options.some(({ tarot }) => tarot) ? 'has-tarots' : ''}`} style={{ '--wide': options.length > 3 ? more : three } as CSSProperties} inert={isMine}>
          {options.map((offer, i) => (
            <button
              key={i}
              className={`option ${raised === i ? 'on' : ''}`}
              aria-label={i < turned ? offerTitle(offer) : 'Face-down card'}
              aria-pressed={raised === i}
              onClick={() => raise(i)}
              onPointerEnter={(event) => {
                if (event.pointerType === 'touch' || !isReady) return
                sound.riffle(i)
                setPointed(i)
              }}
              onPointerLeave={() => setPointed(null)}
            >
              <div>
                {i >= turned ? (
                  offer.perk ? <img className="px perk-back" src={art('perk-back')} alt="" draggable={false} /> : <Card item={TAROT_BACK} game="warot" decorative />
                ) : offer.perk ? (
                  <PerkCard perk={offer.perk} />
                ) : (
                  <TarotCard tarot={offer.tarot} showText />
                )}
              </div>
            </button>
          ))}
        </div>
        {player.tarots.length > 0 && (
          <div className="mine" inert={!isMine}>
            <OwnTarots tarots={player.tarots} spare={player.spare} shape={screen.shape} chosen={about} trying={trying} freeOnly onChoose={setAbout} />
          </div>
        )}
      </div>
      <Caption {...(said && { title: offerTitle(said), text: offerText(said) })} />
      <div className="overlay-buttons">
        {player.tarots.length > 0 && (
          <button
            className="tb named switch-side"
            onClick={() => {
              sound.riffle(isMine ? 0 : 3)
              setMine(!isMine)
              setAbout(null)
            }}
          >
            {isMine ? 'Choices' : 'Your Tarots'}
          </button>
        )}
        {!isMine && (
          <button className="tb go named" disabled={raised === null || !isReady} onClick={() => void take()}>
            Take
          </button>
        )}
      </div>
    </Overlay>
  )
}
/** A Tarot, or a perk for more than one number, is welcomed with sparks. */
function welcome({ tarot, perk }: OfferInfo, card: HTMLElement) {
  const at = middle(card)
  const { width } = card.getBoundingClientRect()
  if (tarot) {
    sound.magic()
    ring(at, '#f2b632', 50, 3)
    burst(at, { n: 30, colors: ['#f2b632', '#fff6d8'], speed: 3, up: 1, life: 34, spread: width * 0.7 })
  } else if (perk.ranks.length > 1) {
    sound.crownlet(perk.ranks.length)
    burst(at, { n: 12 * perk.ranks.length, colors: [SUIT_GLOWS[perk.suit], WHITE], speed: 2.4, up: 1, life: 30, spread: width * 0.7 })
  }
}
/** The others crumble, and the one you took flies to your Tarots. */
async function keep(cards: HTMLElement[], taken: number) {
  cards.forEach((card, i) => {
    if (i === taken) return
    burst(middle(card), { n: 14, colors: ['#5d5666', WHITE], speed: 1.8, up: 0.8, life: 24, spread: card.offsetWidth * 0.7 })
    move(card, [{ opacity: 1, filter: 'none' }, { opacity: 0, filter: 'brightness(.2)', transform: 'scale(.92)' }], 220, { fill: 'forwards', easing: 'steps(6)' })
  })
  sound.scorch(1)
  await nap(200)
  const card = cards[taken]
  const [x, y] = middle(card)
  const place = find('.shelf.you .shelf-empty') ?? find('.shelf.you')
  const to: Spot = place ? middle(place) : [window.innerWidth / 2, window.innerHeight]
  sound.whoosh()
  card.style.zIndex = '5'
  move(
    card,
    frames((k) => {
      const m = soft(k)
      return { transform: `translate(${(to[0] - x) * m}px,${(to[1] - y) * m - Math.sin(Math.PI * k) * 8 * stage.u}px) scale(${1 - 0.72 * m})`, opacity: k > 0.9 ? 0 : 1 }
    }),
    420,
    { fill: 'forwards' },
  )
  await nap(430)
}
