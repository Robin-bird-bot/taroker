import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Game } from '../../data'
import { nameOf } from '../../engine/people'
import { nameColorOf } from '../../profile/colors'
import { COPIES, isCard, type CardKey } from '../../profile/cards'
import { isEmpty, packOf, singlesOf, type Drawn, type Pack } from '../../profile/packs'
import { copiesOf, gamesIn } from '../../profile/profile'
import shop from '../../data/shop.json'
import { asset } from '../assets'
import { BackButton, Night } from '../door/Night'
import { burst } from '../feel/particles'
import { level, move } from '../feel/run'
import { shopSound } from '../feel/shopSounds'
import { musicOfShop } from '../feel/music'
import { sound } from '../feel/sound'
import { today } from '../profile/day'
import { cardName, cardText } from '../profile/deckCards'
import { askServer, forgetMissed, missedPack, tellServer, useProfile } from '../profile/store'
import { Tickets } from '../profile/Tickets'
import { goBack } from '../router'
import { useMyPeople } from '../table/people'
import { PixelPicture } from '../table/PixelPicture'
import type { Screen } from '../table/screen'
import { Daily } from './Daily'
import { nextPose, standKeeper, type Stand } from './keepers'
import { keeperOf, lineFor, type Keeper, type Occasion } from './lines'
import { Opening } from './Opening'
import { packLook } from './packLooks'
import { Packs, type Shelf } from './Packs'
import { KEEPER, placesIn, type ShopPlaces } from './places'
import { Says, type Words } from './Says'
import { pitchTent, type Bell } from './tent'
import { aboutColor, isForSale, Unlocks } from './Unlocks'
import './shop.css'

/* The shop: a tent at night, somebody behind a counter, and shelves. How it works: docs/SHOP.md. */

const SIGNS = { daily: 'Daily', unlocks: 'Unlocks', cosmetics: 'Cosmetics', packs: 'Packs' }
type Sign = keyof typeof SIGNS
/** Where somebody was the last time. */
let lastSign: Sign = 'daily'

/** A pack that is being opened, and where it was on the shelf. */
interface Opened {
  pack: Pack
  drawn: Drawn[]
  /** So many may be kept, if it has to be chosen. */
  keep: number | null
  from: DOMRect | null
}
const NO_CONNECTION = 'There is no connection right now. Nothing was paid.'
const NOT_TODAY = 'That was yesterday. There are new ones now.'
/** After so many games since the last visit there is another greeting. */
const MANY_GAMES = 5

/** One of the bells on the counter. */
function CounterBell({ bell, onRing }: { bell: Bell; onRing: () => void }) {
  const { left, top, width, height, picture, pitch } = bell
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    canvas.current!.getContext('2d')!.drawImage(picture, 0, 0)
  }, [picture])
  return (
    <button
      className="shop-bell"
      aria-label="Bell"
      style={{ left, top, width, height }}
      onClick={() => {
        shopSound.ring(pitch)
        onRing()
        if (!level()) return
        move(canvas.current!, [0, -11, 9, -7, 5, -3, 0].map((turn) => ({ rotate: `${turn}deg` })), 520, { easing: 'steps(2)' })
        const box = canvas.current!.getBoundingClientRect()
        burst([box.left + box.width / 2, box.top + box.height * 0.2], { n: 7, colors: ['#ffe9a0', '#ffcf4a', '#ffffff'], speed: 1.7, up: 0.9, life: 18 })
      }}
    >
      <canvas ref={canvas} width={picture.width} height={picture.height} />
    </button>
  )
}

/** Nothing in stock: empty shelves, and a sign that swings. */
const Empty = () => (
  <div className="shop-empty">
    <i />
    <i />
    <button
      className="shop-sign"
      onClick={({ currentTarget }) => {
        sound.drop()
        if (level()) move(currentTarget, ['0deg', '-5deg', '4deg', '-2deg', '0deg'].map((rotate) => ({ rotate })), 620, { easing: 'steps(9)' })
      }}
    >
      Out of Stock
    </button>
  </div>
)

function Stall({ game, screen, onBack }: { game: Game; screen: Screen; onBack: () => void }) {
  const profile = useProfile()
  const [you] = useMyPeople()
  const day = today()
  const [sign, setSign] = useState(lastSign)
  const [picked, setPicked] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const [words, setWords] = useState<Words>({ text: '' })
  const [opened, setOpened] = useState<Opened | null>(null)
  const [isBuying, setBuying] = useState(false)
  const [places, setPlaces] = useState<ShopPlaces | null>(null)
  const [bells, setBells] = useState<Bell[]>([])
  const keeper = keeperOf(game, sign)
  const [tent, back, front, body, shelves] = [useRef<HTMLDivElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLDivElement>(null)]
  const stand = useRef<Stand | null>(null)
  const pose = useRef('')
  const isGone = useRef(false)
  const say = (who: Keeper, occasion: Occasion) => setWords({ text: lineFor(who, occasion, nameOf(you)) })
  /** Whether they have played a lot since they were here last. Only Righty says something about it, and only once. */
  const isGrinding = useRef(false)
  const greeting = (who: Keeper) => {
    const occasion = who === 'righty' && isGrinding.current ? 'afterManyGames' : 'enter'
    if (who === 'righty') isGrinding.current = false
    return lineFor(who, occasion, nameOf(you))
  }
  const has = (key: Parameters<typeof copiesOf>[1]) => copiesOf(profile, key)

  // ---------- The tent, and who stands in it ----------
  useLayoutEffect(() => {
    const { clientWidth, clientHeight } = tent.current!
    setPlaces(placesIn(clientWidth, clientHeight, screen.shape, screen.u, window.devicePixelRatio || 1))
  }, [screen])
  useLayoutEffect(() => {
    if (!places) return
    return pitchTent(back.current!, front.current!, game, places, setBells)
  }, [game, places])
  const arrive = useEffectEvent(() => {
    pose.current = nextPose(keeper, pose.current)
    void stand.current!.show(keeper, pose.current)
    if (game === 'warot') {
      const games = gamesIn(profile)
      isGrinding.current = games - profile.looked.shop >= MANY_GAMES
      if (games !== profile.looked.shop) tellServer({ do: 'looked', at: 'shop', day })
    }
    setWords({ text: greeting(keeper) })
  })
  useLayoutEffect(() => {
    isGone.current = false
    stand.current = standKeeper(body.current!, game)
    arrive()
    return () => {
      isGone.current = true
      stand.current!.stop()
    }
  }, [game])
  const glowOf = (id: string | null) => {
    const pack = sign === 'packs' && id ? packOf(id) : undefined
    return pack ? packLook(pack, day).color : null
  }
  const glow = glowOf(pointed ?? picked)
  useEffect(() => stand.current?.glow(glow), [glow])
  const strike = () => {
    if (keeper === 'oracle') return
    pose.current = nextPose(keeper, pose.current)
    void stand.current!.show(keeper, pose.current)
  }

  const turnTo = (to: Sign) => {
    if (to === sign) return
    lastSign = to
    sound.pick(3)
    setSign(to)
    setPicked(null)
    setPointed(null)
    const next = keeperOf(game, to)
    if (next === keeper) return
    pose.current = nextPose(next, pose.current)
    setWords({ text: '' })
    void stand.current!.show(next, pose.current, true).then(() => {
      // Somebody may have gone on to another sign, or left, in the meantime.
      if (isGone.current || lastSign !== to) return
      if (next === 'oracle') shopSound.musicBox()
      // Whoever was quick has chosen something already. That is not talked over.
      const text = greeting(next)
      setWords((now) => (now.text ? now : { text }))
    })
  }

  // ---------- Buying ----------
  const about = (id: string): Words => {
    if (isCard(id)) return { name: cardName(id), text: `${cardText(game, id)} You have ${has(id)} of ${COPIES}.`.trim() }
    const pack = packOf(id)
    if (!pack) return aboutColor(id, profile, game)
    const { name, text } = packLook(pack, day)
    return { name, text }
  }
  /** Nothing left of it that they do not own. */
  const hasAll = (id: string) => (isCard(id) ? has(id) >= COPIES : packOf(id) ? isEmpty(packOf(id)!, has, day) : profile.colors.includes(id))
  const pick = (id: string) => {
    const next = picked === id ? null : id
    sound.pick(3)
    setPicked(next)
    if (!next) setWords({ text: '' })
    else if (hasAll(next)) say(keeper, 'hasItAlready')
    else setWords(about(next))
  }
  const point = (id: string | null) => {
    if (id === pointed) return
    setPointed(id)
    if (id && id !== picked) setWords(about(id))
    else if (!id && picked) setWords(about(picked))
  }
  const wanted = sign === 'unlocks' && picked ? nameColorOf(picked)! : null
  const color = wanted && isForSale(wanted, profile, game) ? wanted : null
  const unlock = async (id: string) => {
    if (isBuying) return
    setBuying(true)
    const answer = await askServer({ do: 'unlock', color: id })
    if (isGone.current) return
    setBuying(false)
    if (!answer) return setWords({ text: NO_CONNECTION })
    setPicked(null)
    if (answer.no) {
      sound.drop()
      return say(keeper, answer.no === 'poor' ? 'tooExpensive' : 'hasItAlready')
    }
    cheer()
    say(keeper, 'boughtSpecial')
  }
  const isLookingAt = (id: string) => pointed === null || pointed === id
  const offered = (sign === 'packs' || sign === 'daily') && picked && isLookingAt(picked) ? packOf(picked) : undefined
  const single = sign === 'daily' && picked && isLookingAt(picked) && !hasAll(picked) ? singlesOf(game, day).find(({ card }) => card === picked) : undefined
  /** Something was bought that is not opened first. */
  const cheer = () => {
    sound.coin()
    strike()
    const box = body.current!.getBoundingClientRect()
    burst([box.left + box.width / 2, box.top + box.height / 2], { n: 22, colors: ['#ffd36a', '#fff6d8', '#ffb02a'], speed: 2.8, up: 1.4, life: 30 })
  }
  const buySingle = async (card: CardKey) => {
    if (isBuying) return
    setBuying(true)
    const answer = await askServer({ do: 'card', card, day })
    if (isGone.current) return
    setBuying(false)
    if (!answer) return setWords({ text: NO_CONNECTION })
    setPicked(null)
    if (answer.drawn) {
      cheer()
      return say(keeper, 'bought')
    }
    sound.drop()
    if (answer.no === 'unknown') setWords({ text: NOT_TODAY })
    else say(keeper, answer.no === 'poor' ? 'tooExpensive' : 'hasItAlready')
  }
  const shelfOfPack = (id: string) => shelves.current?.querySelector(`[data-pack="${id}"] .pack-picture`)?.getBoundingClientRect() ?? null
  const buy = async (pack: Pack) => {
    if (isBuying) return
    setBuying(true)
    const answer = await askServer({ do: 'buy', pack: pack.id, day })
    if (isGone.current) return
    setBuying(false)
    if (!answer) return setWords({ text: NO_CONNECTION })
    if (answer.no === 'waiting') return
    if (!answer.drawn) {
      sound.drop()
      return say(keeper, answer.no === 'poor' ? 'tooExpensive' : 'hasItAlready')
    }
    sound.coin()
    setPicked(null)
    setPointed(null)
    say(keeper, 'bought')
    setOpened({ pack, drawn: answer.drawn, keep: answer.keep ?? null, from: shelfOfPack(pack.id) })
  }
  // A pack that still has to be chosen from waits here, also after a reload. So does one that was paid when the connection broke.
  const waiting = profile.open
  const openWaiting = useEffectEvent(() => {
    // A pack of the day belongs to the page it is sold on, and can be opened on that of all others as well.
    if (opened || isBuying || (sign !== 'packs' && sign !== 'daily')) return
    const missed = missedPack()
    if (waiting) setOpened({ pack: packOf(waiting.pack)!, drawn: waiting.drawn, keep: waiting.keep, from: shelfOfPack(waiting.pack) })
    else if (missed && packOf(missed.pack)) {
      forgetMissed()
      setOpened({ pack: packOf(missed.pack)!, drawn: missed.drawn, keep: null, from: shelfOfPack(missed.pack) })
    }
  })
  useEffect(() => openWaiting(), [waiting, sign, isBuying])

  useEffect(() => musicOfShop(game), [game])

  // ---------- The shelves ----------
  const shelf: Shelf = { picked, onPick: pick, onPoint: point }
  const [isMore, setMore] = useState(false)
  const look = () => {
    const box = shelves.current
    if (box) setMore(box.scrollTop + box.clientHeight < box.scrollHeight - screen.u * 3)
  }
  useLayoutEffect(() => {
    const box = shelves.current!
    const daily = box.querySelector<HTMLElement>('.shop-daily')
    const packs = box.querySelector<HTMLElement>('.shop-packs, .day-pack')
    if (packs && places) {
      // As large as they can be while one row and a good part of the next can be seen, and always in whole pixels.
      const [density, style] = [window.devicePixelRatio || 1, getComputedStyle(box)]
      const wide = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const high = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      packs.style.setProperty('--step', '0px')
      const label = packs.children[0].getBoundingClientRect().height + 0.9 * screen.u
      const isComputer = screen.shape === 'computer'
      const usual = Math.min((high / (screen.shape === 'sideways' ? 1 : 1.5) - label) / 190, (wide / 4 - (isComputer ? 1 : 0.5) * screen.u) / 112)
      // On the Daily page it takes what the cards leave, unless that is too little to see anything. Then there is an arrow to it.
      const free = daily ? (high - [...daily.children].reduce((sum, { clientHeight, className }) => sum + (className === 'day-pack' ? 0 : clientHeight) + 0.6 * screen.u, 0) - (screen.shape === 'upright' ? label : 0)) / 190 : usual
      const most = free < usual * 0.6 ? usual : Math.min(usual, free)
      const whole = Math.floor(most * density + 0.02) / density
      packs.style.setProperty('--step', `${Math.max(0.5, whole < most * 0.8 ? Math.floor(most * density * 2) / density / 2 : whole)}px`)
    }
    look()
  }, [places, sign, game])

  const style = useMemo(() => {
    const picture = (name: string) => `url("${asset(`art/shop/tent/${name}-${game[0]}`)}.png")`
    const signs = (name: string) => `url("${asset(`art/shop/tent/sign-${game[0]}${name}.png`)}")`
    return {
      // Words are a little larger here than in the windows.
      '--f': `${screen.f * (screen.shape === 'computer' ? 1.22 : 1)}px`,
      '--cabinet': picture('cab'), '--plank': picture('plank'), '--sign': signs('0'), '--sign-on': signs('1'), '--sign-packs': signs('p0'), '--sign-packs-on': signs('p1'),
      ...(places && { '--square': `${places.pixel}px`, '--counter': `${places.counter}px`, '--below': `${places.counter + places.deep + 5 * places.pixel}px` }),
    } as CSSProperties
  }, [game, places, screen])

  return (
    <>
      <div ref={tent} inert={opened !== null} className={`shop-tent px at-${sign}`} style={style}>
        <canvas ref={back} className="shop-back" aria-hidden="true" />
        <div className="shop-top">
          <BackButton onBack={onBack} />
          <Tickets count={profile.tickets} isMine />
        </div>
        <nav className="shop-signs" role="tablist" aria-label="Shop">
          {(Object.keys(SIGNS) as Sign[]).map((id) => (
            <button key={id} role="tab" aria-selected={sign === id} className={`of-${id} ${sign === id ? 'on' : ''}`} onClick={() => turnTo(id)}>
              {SIGNS[id]}
            </button>
          ))}
        </nav>
        <button
          className="shop-keeper"
          aria-label="Shopkeeper"
          style={places ? { left: places.keeper - (KEEPER.width * places.pixel) / 2, top: places.counter - KEEPER.edge * places.pixel, width: KEEPER.width * places.pixel, height: KEEPER.height * places.pixel } : undefined}
          onClick={() => {
            sound.pop(2)
            strike()
            setPicked(null)
            say(keeper, 'clicked')
          }}
        >
          <canvas ref={body} />
        </button>
        <canvas ref={front} className="shop-front" aria-hidden="true" />
        {bells.map((bell, i) => (
          <CounterBell
            key={i}
            bell={bell}
            onRing={() => {
              setPicked(null)
              say(keeper, 'enter')
            }}
          />
        ))}
        <Says words={words} isMachine={keeper === 'oracle'} onTalk={(ms) => stand.current?.talk(ms)}>
          {offered && words.name && (
            <button className="shop-buy" disabled={offered.price > profile.tickets || isBuying} onClick={() => void buy(offered)}>
              Buy <Tickets count={offered.price} />
            </button>
          )}
          {single && words.name && (
            <button className="shop-buy" disabled={single.price > profile.tickets || isBuying} onClick={() => void buySingle(single.card)}>
              Buy <Tickets count={single.price} />
            </button>
          )}
          {color && words.name && (
            <button className="shop-buy" disabled={color.price! > profile.tickets || isBuying} onClick={() => void unlock(color.id)}>
              Buy <Tickets count={color.price!} />
            </button>
          )}
        </Says>
        <div className="shop-cabinet">
          <div ref={shelves} className="shop-shelves" role="tabpanel" aria-label={SIGNS[sign]} onScroll={look}>
            {sign === 'packs' ? (
              <Packs game={game} day={day} tickets={profile.tickets} shelf={shelf} />
            ) : sign === 'unlocks' ? (
              <Unlocks game={game} profile={profile} playing={you.color} picked={picked} onPick={pick} />
            ) : sign === 'daily' && shop.open.daily ? (
              <Daily game={game} day={day} profile={profile} shelf={shelf} />
            ) : (
              <Empty />
            )}
          </div>
          {isMore && (
            <button className="shop-more" aria-label="More" tabIndex={-1} onClick={() => shelves.current!.scrollBy({ top: shelves.current!.clientHeight * 0.8, behavior: level() ? 'smooth' : 'auto' })}>
              <PixelPicture name="more" />
            </button>
          )}
        </div>
      </div>
      {opened && <Opening key={opened.pack.id + opened.drawn.length} {...opened} game={game} day={day} screen={screen} onClose={() => setOpened(null)} />}
    </>
  )
}

export function Shop({ game }: { game: Game }) {
  const back = () => goBack({ screen: 'game', game })
  return (
    <Night title="Shop" game={game} hasSky={false} onBack={back}>
      {(screen) => <Stall key={game} game={game} screen={screen} onBack={back} />}
    </Night>
  )
}
