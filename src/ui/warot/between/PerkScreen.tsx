import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import type { WarotAction } from '../../../games/warot/rules'
import type { TarotId } from '../../../games/warot/state'
import { Card } from '../../cards/Card'
import { level, STOPPED } from '../../feel/run'
import { sound } from '../../feel/sound'
import type { Screen, Shape } from '../../table/screen'
import { allOf, fitsIn, offerText, offerTitle, perkTitle, type PerkInfo } from '../info'
import { art } from '../pieces/art'
import type { Other } from '../pieces/Doing'
import { UseButton } from '../pieces/Mana'
import { PerkCard } from '../pieces/Perk'
import { TarotCard } from '../pieces/TarotCard'
import type { ArrangeInfo, TablePlayer, UseInfo } from '../tableData'
import { blowUp, burnOthers, comeUp, flyToShelf, turnUp, useSliding, useSparks } from './arrivals'
import { DeckByRank } from './DeckByRank'
import { asChosen, fitsEmpty, isSame, thingAt, type Chosen } from './chosen'
import { Caption, Overlay } from './Overlay'
import { about, inUnits, Mark, OwnTarots } from './OwnTarots'
import { sizesFor, useFit } from './sizes'

/** How wide two perks are that want the same number, in u. */
const VERSUS: Record<Shape, number> = { computer: 21, sideways: 14, upright: 21 }
const TAROT_BACK = { kind: 'back', id: 'back', of: 'tarots' } as const

type WithoutSeat<T> = T extends unknown ? Omit<T, 'seat'> : never
export type ArrangeAction = WithoutSeat<Extract<WarotAction, { type: 'pick' | 'attach' | 'keep' | 'confirm' | 'cancel' | 'deletePerk' | 'deleteTarot' | 'ready' }>>
interface Props {
  title: string
  player: Pick<TablePlayer, 'tarots' | 'spare'>
  screen: Screen
  /** Between rounds, when a card can be taken, and perks can be attached and deleted. */
  arranging?: ArrangeInfo
  /** False if it was not possible right now. */
  onArrange?: (action: ArrangeAction) => boolean
  uses?: UseInfo[]
  onUse?: (tarot: string) => void
  onClose?: () => void
  onMenu?: () => void
  others?: Other[]
}

/**
 * All of a player's Tarots and perks. Between rounds the cards to choose from are above them: take one, or click a perk
 * and then a slot that is lit. That works for the choices, and for the perks that lie beside your Tarots.
 */
export function PerkScreen({ title, player: { tarots, spare }, screen, arranging, onArrange, uses = [], onUse, onClose, onMenu, others }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const { options, attaching, mustDelete, hasRoom, onlyTake = false, left, news } = arranging ?? { options: null, attaching: null, mustDelete: false, hasRoom: false, left: null, news: null, onlyTake: false }
  const things = { tarots, spare, options: options ?? [] }
  const isChoosing = options !== null
  const count = things.options.length

  /** How many of the choices are face up. */
  const [turned, setTurned] = useState(isChoosing ? 0 : Infinity)
  const [isTaking, setTaking] = useState(false)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [pointed, setPointed] = useState<Chosen | null>(null)
  const [isDeleting, setDeleting] = useState(false)
  const isBusy = isChoosing && (turned < count || isTaking)
  /** The little cards of your deck pop in once, when the screen opens. */
  const [isNew, setNew] = useState(() => level() > 0)
  useEffect(() => {
    const timer = setTimeout(() => setNew(false), 900)
    return () => clearTimeout(timer)
  }, [])
  useFit(box, screen, [count, tarots.length, spare.length, !attaching?.ask, !left].join())
  useSparks(box, tarots)
  const remember = useSliding(box, isChoosing)
  const cards = () => [...box.current!.querySelectorAll<HTMLElement>('.option')]

  const arrive = useEffectEvent(async (isOn: () => boolean) => {
    // React must finish drawing first.
    await Promise.resolve()
    if (!isOn() || !level()) return
    const all = cards()
    await comeUp(all)
    for (const [i, card] of all.entries()) {
      if (!isOn()) return
      await turnUp(card, things.options[i], () => flushSync(() => setTurned(i + 1)))
    }
  })
  useEffect(() => {
    if (count === 0) return
    let isOn = true
    void arrive(() => isOn)
      .catch((error: unknown) => {
        if (error !== STOPPED) console.error(error)
      })
      // Cut short, such as by turning the phone: they are simply all face up.
      .finally(() => isOn && setTurned(Infinity))
    return () => void (isOn = false)
  }, [count])

  const thing = thingAt(chosen, things)
  const option = chosen ? things.options.findIndex((offer) => isSame(asChosen(offer), chosen)) : -1
  /** Picked, and not in a slot: it can go into one. */
  const loose = arranging && !onlyTake && chosen && 'perk' in chosen ? (thing?.perk ?? null) : null
  const tarot = thing?.tarot && option < 0 ? thing.tarot : null

  const back = () => {
    setDeleting(false)
    if (attaching) onArrange?.({ type: 'cancel' })
  }
  const choose = (next: Chosen) => {
    if (attaching || isDeleting || isBusy) return
    if (loose && 'slot' in next) {
      if (!fitsIn(loose, next.tarot as TarotId, next.slot)) return sound.drop()
      sound.pick(4)
      if (option >= 0) remember(loose.key)
      if (onArrange?.({ type: 'attach', perk: loose.key, tarot: next.tarot as TarotId, slot: next.slot })) setChosen(null)
      return
    }
    // An empty slot is only a part of its Tarot.
    const at: Chosen = 'slot' in next && !thingAt(next, things) ? { tarot: next.tarot } : next
    sound.pick(isSame(at, chosen) ? 1 : 3)
    setChosen(isSame(at, chosen) ? null : at)
  }
  const take = async () => {
    const offer = things.options[option]
    if (!offer || isBusy) return
    setTaking(true)
    sound.pick(4)
    // The rules make you ready by yourself after a Tarot with nothing left to place or to delete.
    const isLast = onlyTake || (!offer.perk && spare.length === 0 && hasRoom)
    try {
      if (level()) await burnOthers(cards(), option)
      if (level() && isLast) await flyToShelf(cards()[option])
    } catch (error) {
      if (error !== STOPPED) console.error(error)
    }
    if (box.current && !isLast) remember(offer.perk ? offer.perk.key : offer.tarot.id)
    if (onArrange?.({ type: 'pick', option })) {
      // It only takes one more click to place it.
      setChosen(offer.perk && fitsEmpty(offer.perk, tarots) ? { perk: offer.perk.key } : null)
    } else {
      setTaking(false)
      for (const card of box.current ? cards() : []) for (const moving of card.getAnimations()) moving.cancel()
    }
  }
  const remove = () => {
    setDeleting(false)
    setChosen(null)
    if (thing?.perk) onArrange?.({ type: 'deletePerk', perk: thing.perk.key })
    else if (tarot) {
      const card = box.current?.querySelector(`[data-own="${tarot.id}"]`)
      if (card) blowUp(card)
      onArrange?.({ type: 'deleteTarot', tarot: tarot.id })
    }
  }
  const escape = () => {
    if (attaching || isDeleting) back()
    else if (chosen) setChosen(null)
    else onClose?.()
  }

  if (attaching?.ask) {
    const { rank, old, new: added, ifOld, ifNew } = attaching.ask
    return (
      <Overlay label={title} screen={screen} onEscape={escape} onMenu={onMenu}>
        <h2>Which perk keeps the {allOf([rank as PerkInfo['ranks'][number]])}?</h2>
        {left && <DeckByRank left={left} lit={[rank]} isNew={isNew} />}
        <div className="versus" style={{ '--wide': VERSUS[screen.shape] } as CSSProperties}>
          {([['old', old, ifOld], ['new', added, ifNew]] as const).map(([keep, each, then]) => (
            <button
              key={keep}
              className="versus-perk"
              aria-label={`${perkTitle(each)}. ${then}`}
              onClick={() => {
                sound.pick(4)
                onArrange?.({ type: 'keep', perk: keep })
              }}
            >
              <PerkCard perk={each} />
              <span>{then}</span>
            </button>
          ))}
        </div>
        <div className="overlay-buttons">
          <button className="tb named" onClick={back}>
            Cancel
          </button>
        </div>
      </Overlay>
    )
  }

  const over = isBusy ? null : thingAt(pointed, things)
  const said = over ?? thing
  const question = attaching?.destroys
    ? { text: `This destroys ${perkTitle(attaching.destroys)}.`, yes: 'Attach', go: () => onArrange?.({ type: 'confirm' }) }
    : isDeleting && thing
      ? { text: `Delete ${offerTitle(thing)}${tarot?.slots.some((slot) => slot.perk) ? ' and its perks' : ''}?`, yes: 'Delete', go: remove }
      : null
  const use = arranging ? undefined : uses.find(({ id }) => id === tarot?.id)
  const isEmpty = tarots.length + spare.length === 0
  const sizes = sizesFor(screen.shape, tarots.length, count, spare.length)
  return (
    <Overlay
      label={title}
      screen={screen}
      className={`perk-screen ${isChoosing ? 'choosing' : ''} ${left ? 'with-deck' : ''} ${tarots.length > 3 || count > 3 ? 'is-full' : ''}`}
      onMenu={onMenu}
      others={others}
      onEscape={escape}
      onClick={(target) => {
        if (target.closest('button, .caption') || question) return
        if (chosen) setChosen(null)
        else onClose?.()
      }}
    >
      <h2 className={mustDelete ? 'asks' : undefined}>{mustDelete ? 'Delete a Tarot' : title}</h2>
      <div
        ref={box}
        className="camp"
        onPointerOver={(event) => {
          const at = event.pointerType === 'touch' ? undefined : (event.target as Element).closest<HTMLElement>('[data-about]')?.dataset.about
          setPointed(at ? (JSON.parse(at) as Chosen) : null)
        }}
        onPointerLeave={() => setPointed(null)}
      >
        {options && (
          <div className={`options of-${count} ${options.some((offer) => offer.tarot) ? 'has-tarots' : ''}`} style={inUnits(sizes.option)}>
            {options.map((offer, i) => {
              const at = asChosen(offer)
              const isUp = i < turned
              return (
                <button
                  key={i}
                  className={`option ${i === option ? 'on' : ''} ${offer.tarot ? 'is-tarot' : ''}`}
                  aria-label={isUp ? offerTitle(offer) : 'Face-down card'}
                  aria-pressed={i === option}
                  data-moves={offer.perk ? offer.perk.key : offer.tarot.id}
                  {...about(at)}
                  onClick={() => choose(at)}
                  onPointerEnter={(event) => event.pointerType !== 'touch' && !isBusy && sound.riffle(i)}
                >
                  <div>
                    {!isUp ? (
                      offer.perk ? <img className="px perk-back" src={art('perk-back')} alt="" draggable={false} /> : <Card item={TAROT_BACK} game="warot" decorative />
                    ) : offer.perk ? (
                      <PerkCard perk={offer.perk} />
                    ) : (
                      <TarotCard tarot={offer.tarot} showText />
                    )}
                  </div>
                  {!isBusy && offer.perk && fitsEmpty(offer.perk, tarots) && <Mark />}
                </button>
              )
            })}
          </div>
        )}
        {!(isChoosing && isEmpty) && <OwnTarots tarots={tarots} spare={spare} sizes={sizes} chosen={chosen} trying={question || isBusy ? null : loose} hasMarks={!!arranging && !onlyTake && !isBusy} onChoose={choose} />}
      </div>
      {left && <DeckByRank left={left} lit={isTaking ? [] : ((over?.perk ?? thing?.perk)?.ranks ?? [])} isNew={isNew} />}
      <Caption {...(question ? { text: question.text } : said ? { title: offerTitle(said), text: offerText(said) } : { text: news ?? undefined })} />
      <div className="overlay-buttons">
        {question ? (
          <>
            <button className="tb go named" onClick={question.go}>
              {question.yes}
            </button>
            <button className="tb named" onClick={back}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {arranging && !onlyTake && thing && option < 0 && (
              <button className="tb named" onClick={() => setDeleting(true)}>
                Delete
              </button>
            )}
            {use && !use.reason && <UseButton use={use} onUse={() => onUse?.(use.id)} />}
            {isChoosing ? (
              <button className="tb go named" disabled={option < 0 || isBusy} onClick={() => void take()}>
                Take
              </button>
            ) : arranging ? (
              <button
                className="tb go named"
                disabled={mustDelete}
                onClick={() => {
                  sound.pick(3)
                  onArrange?.({ type: 'ready' })
                }}
              >
                Ready
              </button>
            ) : (
              <button className="tb named" onClick={onClose}>
                Close
              </button>
            )}
          </>
        )}
      </div>
    </Overlay>
  )
}
