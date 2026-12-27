import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { WarotAction } from '../../../games/warot/rules'
import type { TarotId } from '../../../games/warot/state'
import { kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { level } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle } from '../../feel/stage'
import type { Screen, Shape } from '../../table/screen'
import { allOf, fitsIn, offerText, offerTitle, perkTitle, type PerkInfo, type TarotInfo } from '../info'
import { SUIT_GLOWS } from '../pieces/art'
import { UseButton } from '../pieces/Mana'
import { PerkCard } from '../pieces/Perk'
import type { StepInfo, TablePlayer, UseInfo } from '../tableData'
import { Caption, Overlay } from './Overlay'
import { chosenPerk, chosenTarot, OwnTarots, type Chosen } from './OwnTarots'

/** How wide two perks are that want the same number, in u. */
const VERSUS: Record<Shape, number> = { computer: 21, sideways: 14, upright: 21 }

type WithoutSeat<T> = T extends unknown ? Omit<T, 'seat'> : never
export type ArrangeAction = WithoutSeat<Extract<WarotAction, { type: 'attach' | 'keep' | 'confirm' | 'cancel' | 'deletePerk' | 'deleteTarot' | 'ready' }>>
interface Props {
  title: string
  player: TablePlayer
  screen: Screen
  /** Between rounds, when perks can be attached and deleted. */
  arranging?: Extract<StepInfo, { type: 'arrange' }>
  onArrange?: (action: ArrangeAction) => void
  uses?: UseInfo[]
  onUse?: (tarot: string) => void
  onClose?: () => void
  onMenu?: () => void
}

/** All of a player's Tarots and perks. Between rounds you attach perks here: choose one, then a slot that is lit. */
export function TarotsScreen({ title, player, screen, arranging, onArrange, uses = [], onUse, onClose, onMenu }: Props) {
  const { tarots, spare } = player
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [isDeleting, setDeleting] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useSparks(box, tarots)

  const { attaching, mustDelete } = arranging ?? { attaching: null, mustDelete: false }
  const perk = chosenPerk(chosen, tarots, spare)
  const tarot = perk ? null : chosenTarot(chosen, tarots)
  const loose = chosen && 'perk' in chosen ? perk : null

  const back = () => {
    setDeleting(false)
    if (attaching) onArrange?.({ type: 'cancel' })
  }
  const choose = (next: Chosen) => {
    if (attaching || isDeleting) return
    if (loose && arranging && 'slot' in next) {
      const slot = tarots.find(({ id }) => id === next.tarot)!.slots[next.slot]
      if (!fitsIn(loose, slot.takes)) return sound.drop()
      sound.pick(4)
      setChosen(null)
      return onArrange?.({ type: 'attach', perk: loose.key, tarot: next.tarot as TarotId, slot: next.slot })
    }
    // An empty slot is only a part of its Tarot.
    const isEmpty = 'slot' in next && !tarots.find(({ id }) => id === next.tarot)?.slots[next.slot].perk
    const at: Chosen = isEmpty ? { tarot: (next as { tarot: string }).tarot } : next
    sound.pick(3)
    setChosen(JSON.stringify(at) === JSON.stringify(chosen) ? null : at)
  }
  const remove = () => {
    setDeleting(false)
    setChosen(null)
    if (perk) onArrange?.({ type: 'deletePerk', perk: perk.key })
    else if (tarot) {
      const card = box.current?.querySelector(`[data-own="${tarot.id}"]`)
      if (card && level()) {
        sound.boom(0)
        burst(middle(card), { n: 70, colors: [WHITE, '#f2b632', '#5d5666'], speed: 4, up: 1, life: 40, size: 4, spread: card.getBoundingClientRect().width * 0.7 })
      }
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
      <Overlay label="Tarots and perks" screen={screen} onEscape={escape} onMenu={onMenu}>
        <h2>Which perk keeps the {allOf([rank as PerkInfo['ranks'][number]])}?</h2>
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

  const about = perk ? { perk } : tarot ? { tarot } : null
  const question = attaching?.destroys
    ? { text: `This destroys ${perkTitle(attaching.destroys)}.`, yes: 'Attach', go: () => onArrange?.({ type: 'confirm' }) }
    : isDeleting && about
      ? { text: `Delete ${offerTitle(about)}${tarot?.slots.some((slot) => slot.perk) ? ' and its perks' : ''}?`, yes: 'Delete', go: remove }
      : null
  const use = arranging ? undefined : uses.find(({ id }) => id === tarot?.id)
  return (
    <Overlay
      label={title}
      screen={screen}
      className="tarots-screen"
      onMenu={onMenu}
      onEscape={escape}
      onClick={(target) => {
        if (target.closest('button, .caption') || question) return
        if (chosen) setChosen(null)
        else onClose?.()
      }}
    >
      <h2 className={mustDelete ? 'asks' : undefined}>{mustDelete ? 'Delete a Tarot' : title}</h2>
      <div ref={box} className="all-tarots">
        <OwnTarots tarots={tarots} spare={spare} shape={screen.shape} chosen={chosen} trying={question ? null : arranging ? loose : null} onChoose={choose} />
      </div>
      <Caption {...(question ? { text: question.text } : about && { title: offerTitle(about), text: offerText(about) })} />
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
            {arranging && about && (
              <button className="tb named" onClick={() => setDeleting(true)}>
                Delete
              </button>
            )}
            {use && !use.reason && <UseButton use={use} onUse={() => onUse?.(use.id)} />}
            {arranging ? (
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

/** A perk that lands in a slot flashes there, and one that is destroyed breaks to pieces. */
function useSparks(box: React.RefObject<HTMLDivElement | null>, tarots: TarotInfo[]) {
  const last = useRef(tarots)
  useLayoutEffect(() => {
    const before = last.current
    last.current = tarots
    if (before === tarots) return
    for (const { id, slots } of tarots) {
      const old = before.find((tarot) => tarot.id === id)
      slots.forEach(({ perk }, i) => {
        const gone = old?.slots[i].perk
        if (!old || gone?.key === perk?.key) return
        const slot = box.current?.querySelector(`[data-own="${id}"] [data-slot="${i}"]`)
        if (!slot || !level()) return sound.pick(4)
        const at = middle(slot)
        if (gone) {
          sound.crack(1)
          burst(at, { n: 30, colors: [SUIT_GLOWS[gone.suit], '#0a0810', WHITE], speed: 3.2, up: 0.8, life: 30, size: 3 })
        }
        if (perk) {
          sound.clash(0.25)
          sound.magic()
          ring(at, SUIT_GLOWS[perk.suit], 34, 3)
          burst(at, { n: 26, colors: [SUIT_GLOWS[perk.suit], WHITE], speed: 2.6, up: 0.8, life: 30 })
          kick(slot, 1.5, 300)
        }
      })
    }
  }, [box, tarots])
}
