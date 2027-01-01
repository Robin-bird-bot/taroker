import { useEffect, useRef, useState } from 'react'
import { keyOf } from '../../games/taroker/cards'
import type { HandId } from '../../games/taroker/hands'
import { canPlayMore, discardAction, playAction, type TarokerAction } from '../../games/taroker/rules'
import { tarotOf } from '../../games/taroker/state'
import { comesTo, pointing } from './choices'
import { TAROTS } from '../../games/taroker/tarots'
import { THEMES } from '../../games/taroker/themes'
import { kick } from '../feel/moves'
import { secret, sound } from '../feel/sound'
import { find } from '../feel/stage'
import type { PowerUse } from '../../games/taroker/rituals/effect'
import { canHide, isSky, isTarot, NOTHING, pickedCards, pickNext, planFor, possibleHands, powersFor, powerTargets, toBurn, type PowerId, type Selection } from './picks'
import { tierOf } from './scoring'
import { keepThemes, lastThemes } from './themeChoice'
import type { TarokerSource } from './source'
import { viewOf } from './sight'
import { tableData, type TableActions, type TableData, type TarokerScene } from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  scene: TarokerScene,
  busy: boolean,
  { order, closed, act, arrange, runOut, turnOver }: Pick<TarokerSource, 'order' | 'closed' | 'act' | 'arrange' | 'runOut' | 'turnOver'>,
  { closeAll, ...others }: Pick<TableActions, 'next' | 'leave' | 'openPanel' | 'openHand'> & { closeAll: () => void },
): { data: TableData; actions: TableActions } {
  const view = viewOf(scene)
  const [selection, setSelection] = useState(NOTHING)
  const [themes] = useState(lastThemes)
  // Several cards can be put back in one go, before the screen is redrawn. So the newest selection is also kept here.
  const newest = useRef(selection)
  const select = (next: Selection) => {
    newest.current = next
    setSelection(next)
  }

  // Cards picked at the end of a round must not still be picked if they turn up in the next one.
  useEffect(() => select(NOTHING), [view.round, view.tiebreak])

  const move = (action: TarokerAction) => {
    if (!busy && act(action)) select(NOTHING)
  }
  const pick = (id: string) => {
    if (busy || view.phase !== 'playing') return
    const now = newest.current
    if (!isTarot(id) && !scene.hand.some((card) => keyOf(card) === id)) return
    const picked = pickNext(view, now, id)
    if (!picked) return sound.drop()
    // Changing the cards goes back to the best hand they make. Adding a Tarot does not change the cards.
    const next: Selection = { ...NOTHING, picked, chosen: isTarot(id) ? now.chosen : null, faceDown: now.faceDown }
    select(next)
    if (picked.includes(id)) sound.pick(secret(picked.length, 3))
    else sound.drop()
    // A small cheer when the cards turn into something good.
    const [before, after] = [now, next].map((each) => possibleHands(view, each).playing?.hand)
    if (after && after !== before && tierOf(after) > 0) {
      if (secret(true, false)) sound.ready(tierOf(after))
      requestAnimationFrame(() => kick(find('.choices > :is(span, [aria-pressed="true"])'), 1.12, 220))
    }
  }
  const pickedHand = () => {
    const { along } = planFor(view, selection)
    const isFaceDown = selection.faceDown === true && canHide(view) && along.length === 0
    return playAction(view.you, pickedCards(view, selection), possibleHands(view, selection).playing?.hand, along, isFaceDown)
  }
  const play = () => {
    const { alone } = planFor(view, selection)
    move(alone ? { type: 'tarot', seat: view.you, tarot: alone } : pickedHand())
  }
  const use = (by: PowerId, how: PowerUse) => move({ type: 'power', seat: view.you, ...(typeof by === 'number' ? { ritual: by } : isSky(by) ? { sky: by } : { tarot: by }), ...how })
  const power = (by: PowerId | null) => {
    const now = newest.current
    if (busy || (by ?? now.power ?? null) === null) return
    if (by === null || by === now.power) {
      sound.drop()
      return select({ ...now, power: null, on: null })
    }
    const uses = powersFor(view, now).find((each) => each.by === by)?.uses
    if (!uses) return
    sound.pick(4)
    // There is nothing to point at, or only one thing that needs no card from your hand.
    if (!uses[0].on || (uses.length === 1 && uses[0].cards.length === 0)) use(by, uses[0])
    else select({ ...now, power: by, on: null })
  }
  const aim = (target: string, dragged?: string) => {
    if (busy) return
    const answers = pointing(view)
    if (answers) {
      const answer = answers.get(target)
      if (answer && act({ type: 'choose', seat: view.you, picks: [answer] })) sound.pick(3)
      else sound.drop()
      return
    }
    const powered = dragged ? null : powerTargets(view, newest.current)
    if (powered) {
      const uses = powered.uses.get(target)
      if (!uses) return sound.drop()
      sound.pick(3)
      // Taking a card also needs a hand to put it in.
      if (uses.length > 1) select({ ...newest.current, on: target })
      else use(powered.by, uses[0])
      return
    }
    const tarot = dragged ?? planFor(view, newest.current).aimed?.tarot
    if (!tarot || !isTarot(tarot)) return
    const [seat, hand] = target.replace('seat-', '').split('-').map(Number)
    const cards = toBurn(view, tarot, newest.current)
    const picked = newest.current.picked.filter((id) => id !== tarot && !cards.includes(id))
    const done = act({
      type: 'tarot',
      seat: view.you,
      tarot,
      ...(TAROTS[tarotOf(tarot)].play === 'player' ? { at: seat } : { on: { seat, hand } }),
      ...(cards.length > 0 && { cards }),
    })
    // Anything else you had picked is still yours to play.
    if (done) select({ ...NOTHING, picked })
    else sound.drop()
  }
  const data = tableData(scene, selection, order, busy, closed, themes)
  return {
    data,
    actions: {
      ...others,
      pick,
      take: ({ hand, cards }) => {
        if (busy || view.phase !== 'playing' || view.pending) return
        closeAll()
        select({ ...NOTHING, picked: cards.map(({ card }) => keyOf(card)), chosen: hand })
        sound.ready(3)
      },
      choose: (id) => {
        sound.pick(2)
        select({ ...newest.current, chosen: id as HandId })
      },
      play,
      // Whatever is open closes, and what you have picked is played if Play could be pressed for a hand.
      timeUp: () => {
        closeAll()
        runOut(data.canPlay && planFor(view, selection).alone === null ? pickedHand() : null)
        select(NOTHING)
      },
      discard: () => move(canPlayMore(view) ? { type: 'done', seat: view.you } : discardAction(view.you, pickedCards(view, selection))),
      turnDown: () => {
        sound.tap()
        select({ ...newest.current, faceDown: !newest.current.faceDown })
      },
      power,
      aim,
      hold: (id) => {
        const held = id && isTarot(id) ? id : null
        if (held !== (newest.current.held ?? null)) select({ ...newest.current, held })
      },
      answer: (keys) => {
        const { pending } = view
        if (pending?.type === 'cards') act({ type: 'choose', seat: view.you, cards: keys })
        else if (pending?.type === 'pick') act({ type: 'choose', seat: view.you, picks: keys })
        else if (pending) {
          const card = view.hand.find((held) => 'rank' in held && keys[0] === keyOf(held))
          if (card && 'rank' in card) act({ type: 'choose', seat: view.you, rank: card.rank })
        }
      },
      comesTo: (picks) => comesTo(view, picks),
      chooseThemes: (chosen) => {
        const themes = THEMES.filter((theme) => chosen.includes(theme))
        if (busy || !act({ type: 'themes', seat: view.you, themes })) return
        sound.pick(5)
        keepThemes(themes)
      },
      place: (ritual, partner) => {
        if (busy) return
        if (act({ type: 'place', seat: view.you, ritual, ...(partner !== undefined && { partner }) })) sound.flick()
        else sound.drop()
      },
      takeBack: (place) => {
        if (!busy && act({ type: 'takeBack', seat: view.you, place })) sound.drop()
      },
      throwAway: (ritual) => {
        if (!busy) act({ type: 'throwAway', seat: view.you, ritual })
      },
      begin: () => {
        if (!busy && act({ type: 'begin', seat: view.you })) sound.pick(5)
      },
      turnOver,
      arrange,
    },
  }
}
